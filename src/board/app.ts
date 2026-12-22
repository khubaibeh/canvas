import type {
  App,
  AppEvent,
  BoardConfig,
  FrameView,
  Insets,
  Issue,
  Motion,
  Rect,
  SectionView,
  Settings,
  Stats,
  Status,
  View,
  Viewer
} from "../api.ts"
import { Camera, fitRect, panBy, toScreen, toWorld, zoomAt } from "../camera/camera.ts"
import type { Capturer, Probe } from "../capture/capture.ts"
import { makeChromiumCapturer } from "../capture/chromium.ts"
import { drawableSupported, makeDrawableCapturer } from "../capture/drawable.ts"
import { ProbeIndex } from "../capture/probe.ts"
import { type DesignIndex, fetchDesigns } from "../config/designs.ts"
import { placeSections, titleRoom } from "../config/layout.ts"
import { type FrameSpec, type Resolved, resolveConfig } from "../config/resolve.ts"
import { baseSettings, cascade, parseSettings, type Sources } from "../config/settings.ts"
import { Channel } from "../runtime/channel.ts"
import type { Report } from "../runtime/frameScript.ts"
import { LiveLayer, type LiveWant } from "../stage/liveLayer.ts"
import { RasterStage } from "../stage/raster.ts"
import { ViewerFrame } from "../stage/viewer.ts"
import { type Board, type CaptureKind, type Frame, type FrameId, isControllable, type Origin, type Tiling } from "./frame.ts"

const defaultLiveMax = 3
const defaultMinWidth = 240
const defaultMemoryMB = 96
const autoHeightFallback = 900
const fitPad = 40
const focusMaxZoom = 2

interface FrameState {
  bump: string
  overrides: Partial<Settings>
  hash: string
  pendingHash: string | null
  changed: boolean
  height: number | null
  moves: boolean | null
  liveError: string | null
  loadError: string | null
}

interface Entry {
  readonly spec: FrameSpec
  readonly frame: Frame
  readonly settings: Settings
  readonly sources: Sources
}

export interface Server {
  readonly base: string
  readonly fullBase: string
  readonly index: DesignIndex
}

const noInsets: Insets = { top: 0, right: 0, bottom: 0, left: 0 }

const asId = (id: string): FrameId => id as FrameId

const unionOf = (rects: ReadonlyArray<Rect>): Rect | null => {
  if (rects.length === 0) return null
  const x0 = Math.min(...rects.map((rect) => rect.x))
  const y0 = Math.min(...rects.map((rect) => rect.y))
  const x1 = Math.max(...rects.map((rect) => rect.x + rect.width))
  const y1 = Math.max(...rects.map((rect) => rect.y + rect.height))
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }
}

const rectOf = (frame: Frame): Rect => ({ x: frame.x, y: frame.y, width: frame.width, height: frame.height })

const hashOf = (spec: FrameSpec, index: DesignIndex | null): string =>
  spec.origin.kind === "design" ? (index?.designs.get(spec.origin.file)?.hash ?? "0") : "0"

const findFullBase = async (base: string): Promise<string> => {
  const { protocol, hostname, port } = new URL(base, location.href)
  if (hostname !== "localhost" && hostname !== "127.0.0.1") return base
  const own = `${protocol}//designs.localhost${port === "" ? "" : `:${port}`}`
  return fetch(`${own}/_designs/ready`, { mode: "no-cors", cache: "no-store" }).then(() => own, () => base)
}

export const findServer = async (option: BoardConfig["server"]): Promise<Server | null> => {
  if (option === false) return null
  const base = option === "auto" || option === undefined ? "" : option.replace(/\/+$/, "")
  const [index, fullBase] = await Promise.all([
    fetchDesigns(base).catch((error: unknown) => (base === "" ? null : Promise.reject(error))),
    findFullBase(base)
  ])
  return index === null ? null : { base, fullBase, index }
}

export interface BoardApp extends App {
  designsChanged(): Promise<void>
}

export const makeApp = (host: HTMLElement, config: BoardConfig, server: Server | null): BoardApp => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  const base = baseSettings(reducedMotion)
  const liveMax = Math.max(0, Math.floor(config.live?.max ?? defaultLiveMax))
  const minWidth = config.live?.minWidth ?? defaultMinWidth
  const memoryMB = config.tiles?.memoryMB ?? defaultMemoryMB
  const serverBase = server === null ? null : server.base
  const fullBase = server === null ? null : server.fullBase
  let index = server === null ? null : server.index
  let resolved: Resolved = resolveConfig(config, index)
  let entries = new Map<FrameId, Entry>()
  let order: Array<FrameId> = []
  let board: Board = { frames: [], byId: new Map() }
  let sectionRects = new Map<string, Rect>()
  let issues: ReadonlyArray<Issue> = []
  let insets: Insets = noInsets
  let focusId: FrameId | null = null
  let interactId: FrameId | null = null
  let queued = new Set<FrameId>()
  let viewsMemo: ReadonlyArray<FrameView> | null = null
  let lastSignature = ""
  let lastIssues = ""
  const states = new Map<string, FrameState>()
  const viewers = new Set<ViewerFrame>()
  const listeners = new Map<AppEvent, Set<() => void>>()
  const pending = new Set<AppEvent>()
  let flushQueued = false
  let probesQueued = false
  let heightsChanged = false
  let statsFrame = 0
  let closed = false

  const emit = (event: AppEvent): void => {
    for (const listener of listeners.get(event) ?? []) listener()
  }

  const flush = (): void => {
    flushQueued = false
    viewsMemo = null
    const signature = frameViews()
      .map((view) => `${view.id}:${view.status}:${view.error ?? ""}:${String(view.moves)}`)
      .join("|")
    if (signature !== lastSignature) {
      lastSignature = signature
      pending.add("status")
    }
    const events = [...pending]
    pending.clear()
    for (const event of events) emit(event)
  }

  const notify = (event: AppEvent | null): void => {
    if (event !== null) pending.add(event)
    viewsMemo = null
    if (flushQueued) return
    flushQueued = true
    queueMicrotask(flush)
  }

  const notifyStats = (): void => {
    if (statsFrame !== 0) return
    statsFrame = requestAnimationFrame(() => {
      statsFrame = 0
      emit("stats")
    })
  }

  const stateOf = (spec: FrameSpec): FrameState => {
    const found = states.get(spec.id)
    if (found !== undefined) return found
    const fresh: FrameState = {
      bump: "0",
      overrides: {},
      hash: hashOf(spec, index),
      pendingHash: null,
      changed: false,
      height: null,
      moves: null,
      liveError: null,
      loadError: null
    }
    states.set(spec.id, fresh)
    return fresh
  }

  const captureOf = (setting: Settings["capture"], origin: Origin): CaptureKind => {
    const chromiumOk = serverBase !== null && origin.kind !== "inline"
    const drawableOk = drawableSupported && origin.kind !== "external"
    switch (setting) {
      case "auto":
        return chromiumOk ? "chromium" : drawableOk ? "drawable" : "none"
      case "chromium":
        return chromiumOk ? "chromium" : "none"
      case "drawable":
        return drawableOk ? "drawable" : "none"
    }
  }

  const tilingOf = (render: Settings["render"], capture: CaptureKind): Tiling =>
    capture === "none" ? "none" : render === "image" ? "image" : "tiles"

  const chromium = serverBase === null ? null : makeChromiumCapturer(serverBase)
  let drawable: Capturer | null = null
  const capturerOf = (frame: Frame): Capturer | null => {
    switch (frame.capture) {
      case "chromium":
        return chromium
      case "drawable":
        drawable ??= makeDrawableCapturer(serverBase)
        return drawable
      case "none":
        return null
    }
  }

  const camera = new Camera({ x: 0, y: 0, zoom: 1 })
  const canvas = document.createElement("canvas")
  canvas.className = "fb-canvas"
  host.classList.add("fb-host")
  const liveRoot = document.createElement("div")
  liveRoot.className = "fb-live"
  host.append(canvas, liveRoot)
  const channel = new Channel()

  const probeArrived = (frame: Frame, probe: Probe): void => {
    const entry = entries.get(frame.id)
    if (closed || entry === undefined || entry.frame.rev !== frame.rev || entry.frame.capture !== frame.capture) return
    if (probe.kind === "ok" && frame.autoHeight && stateOf(entry.spec).height !== probe.height) {
      stateOf(entry.spec).height = probe.height
      heightsChanged = true
    }
    if (probesQueued) return
    probesQueued = true
    queueMicrotask(applyProbes)
  }

  const applyProbes = (): void => {
    const moved = heightsChanged
    probesQueued = false
    heightsChanged = false
    if (closed) return
    if (moved) return rebuild()
    raster.invalidate()
    refreshLive()
  }

  const probes = new ProbeIndex(capturerOf, probeArrived)

  const probeOf = (frame: Frame): Probe | undefined => probes.result(frame)

  const canTile = (frame: Frame): boolean => probeOf(frame)?.kind === "ok"

  const raster = new RasterStage(canvas, camera, probes, board, {
    memoryMB,
    capturerOf,
    canTile,
    changed: notifyStats
  })

  const liveReport = (id: FrameId, report: Report): void => {
    const entry = entries.get(id)
    if (entry === undefined) return
    const state = stateOf(entry.spec)
    switch (report.kind) {
      case "hello":
        return
      case "press":
        window.dispatchEvent(new PointerEvent("pointerdown"))
        return
      case "ready":
        if (entry.frame.autoHeight && entry.frame.capture === "none" && state.height !== report.height) {
          state.height = report.height
          rebuild()
        }
        return
      case "motion":
        if (state.moves !== report.moves) {
          state.moves = report.moves
          notify(null)
        }
        return
      case "error":
        state.liveError = `script error: ${report.message}`
        notify(null)
        return
      case "key":
        window.dispatchEvent(new KeyboardEvent("keydown", { key: report.key, bubbles: true, cancelable: true }))
        return
      case "wheel": {
        if (id !== interactId) return
        const view = camera.view
        const box = host.getBoundingClientRect()
        host.dispatchEvent(
          new WheelEvent("wheel", {
            deltaX: report.dx,
            deltaY: report.dy,
            deltaMode: report.mode,
            clientX: box.left + (entry.frame.x + report.x - view.x) * view.zoom,
            clientY: box.top + (entry.frame.y + report.y - view.y) * view.zoom,
            ctrlKey: report.ctrl,
            metaKey: report.meta,
            shiftKey: report.shift,
            bubbles: true,
            cancelable: true
          })
        )
        return
      }
    }
  }

  const loadFailed = (id: FrameId, error: string): void => {
    const entry = entries.get(id)
    if (entry === undefined) return
    stateOf(entry.spec).loadError = error
    refreshLive()
    notify(null)
  }

  const layer = new LiveLayer(liveRoot, camera, channel, serverBase, {
    report: liveReport,
    failed: loadFailed,
    changed: () => {
      notify(null)
      notifyStats()
    },
    idle: () => refreshLive()
  })

  const failureOf = (entry: Entry, probe: Probe | undefined): string | null =>
    probe?.kind === "failed" ? probe.error : stateOf(entry.spec).loadError

  const movesOf = (entry: Entry, probe: Probe | undefined): boolean | null => {
    if (!isControllable(entry.frame.origin)) return null
    return probe?.kind === "ok" ? probe.moves : stateOf(entry.spec).moves
  }

  const statusOf = (entry: Entry, probe: Probe | undefined, error: string | null): Status => {
    if (error !== null) return "error"
    if (stateOf(entry.spec).changed) return "changed"
    const live = layer.status(entry.frame.id)
    if (live !== null) return live
    if (queued.has(entry.frame.id)) return "queued"
    if (entry.frame.capture === "none") return "idle"
    if (probe !== undefined) return "tiles"
    return probes.pending(entry.frame) ? "loading" : "idle"
  }

  const rebuild = (): void => {
    const next = new Map<FrameId, Entry>()
    const capIssues: Array<Issue> = []
    const seenIssue = new Set<string>()
    const sized = new Map<string, { readonly width: number; readonly height: number; readonly autoHeight: boolean }>()
    for (const spec of resolved.frames) {
      const state = stateOf(spec)
      const autoHeight = spec.height === "auto"
      sized.set(spec.id, { width: spec.width, height: spec.height === "auto" ? (state.height ?? autoHeightFallback) : spec.height, autoHeight })
    }
    const placement = placeSections(
      resolved.sections.map((section) => ({
        id: section.id,
        layout: section.layout,
        frames: section.frames.map((id) => ({ id, width: sized.get(id)?.width ?? 1, height: sized.get(id)?.height ?? 1 }))
      }))
    )
    for (const spec of resolved.frames) {
      const state = stateOf(spec)
      const { settings, sources } = cascade(base, spec.layers, state.overrides)
      const capture = captureOf(settings.capture, spec.origin)
      if (settings.capture !== "auto" && capture === "none") {
        const path = sources.capture === "board" ? "defaults.capture" : `${spec.path}.capture`
        if (!seenIssue.has(path)) {
          seenIssue.add(path)
          capIssues.push({ path, message: settings.capture === "chromium" ? "chromium capture needs the server" : "this browser cannot capture with drawable" })
        }
      }
      const size = sized.get(spec.id)
      const rect = placement.frames.get(spec.id)
      if (size === undefined || rect === undefined) continue
      const id = asId(spec.id)
      const frame: Frame = {
        id,
        origin: spec.origin,
        state: spec.state,
        still: settings.still,
        rev: `${state.hash}-${state.bump}-${settings.still}`,
        stale: state.changed,
        capture,
        tiling: tilingOf(settings.render, capture),
        autoHeight: size.autoHeight,
        x: rect.x,
        y: rect.y,
        width: size.width,
        height: size.height
      }
      next.set(id, { spec, frame, settings, sources })
    }
    entries = next
    order = [...next.keys()]
    sectionRects = new Map(placement.sections)
    board = { frames: order.flatMap((id) => next.get(id)?.frame ?? []), byId: new Map(order.flatMap((id) => { const frame = next.get(id)?.frame; return frame === undefined ? [] : [[id, frame] as const] })) }
    issues = [...resolved.issues, ...capIssues]
    const issueText = JSON.stringify(issues)
    if (issueText !== lastIssues) {
      lastIssues = issueText
      notify("issues")
    }
    raster.setBoard(board)
    probes.want([...next.values()].filter((entry) => entry.settings.load === "eager").map((entry) => entry.frame))
    for (const viewer of viewers) {
      const entry = next.get(asId(viewer.id))
      if (entry !== undefined) viewer.update(entry.frame, entry.settings.motion === "pause")
    }
    refreshLive()
    notify("frames")
  }

  const visibleArea = (frame: Frame, view: View): number => {
    const left = insets.left
    const top = insets.top
    const right = host.clientWidth - insets.right
    const bottom = host.clientHeight - insets.bottom
    const x0 = Math.max(left, (frame.x - view.x) * view.zoom)
    const y0 = Math.max(top, (frame.y - view.y) * view.zoom)
    const x1 = Math.min(right, (frame.x + frame.width - view.x) * view.zoom)
    const y1 = Math.min(bottom, (frame.y + frame.height - view.y) * view.zoom)
    return x1 > x0 && y1 > y0 ? (x1 - x0) * (y1 - y0) : 0
  }

  const roomArea = (): number =>
    Math.max(0, host.clientWidth - insets.left - insets.right) * Math.max(0, host.clientHeight - insets.top - insets.bottom)

  const refreshLive = (): void => {
    const view = camera.view
    const open = new Set([...viewers].map((viewer) => viewer.id))
    const candidates: Array<LiveWant & { readonly rank: number; readonly area: number; readonly held: boolean }> = []
    let interactAlive = false
    for (const id of order) {
      const entry = entries.get(id)
      if (entry === undefined || open.has(id)) continue
      const { frame, settings } = entry
      const interacting = id === interactId
      if (!interacting && (settings.render === "tiles" || settings.render === "image")) continue
      const probe = probeOf(frame)
      if (probe?.kind === "failed" || (probe?.kind === "ok" && !probe.embed) || stateOf(entry.spec).loadError !== null) continue
      const focused = id === focusId
      const shown = layer.status(id) !== null
      const wide = shown || frame.width * view.zoom >= minWidth
      const moves = movesOf(entry, probe) === true
      const paused = settings.motion === "pause"
      const wants =
        interacting ||
        settings.render === "live" ||
        settings.motion === "play" ||
        (frame.capture === "none" && focused) ||
        (settings.motion === "auto" && moves && wide) ||
        (paused && moves && shown)
      if (!wants && !shown) continue
      const area = visibleArea(frame, view)
      if (area <= 0) continue
      if (interacting) {
        interactAlive = true
        candidates.push({ frame, paused: false, area, rank: -1, held: true })
        continue
      }
      const held = shown && area * 2 >= Math.min(roomArea(), frame.width * frame.height * view.zoom * view.zoom)
      if (!wants && !held) continue
      candidates.push({ frame, paused, area, rank: paused ? 2 : focused ? 0 : 1, held })
    }
    if (interactId !== null && !interactAlive) {
      interactId = null
      layer.setInteractive(null)
      emit("interact")
    }
    candidates.sort((a, b) => a.rank - b.rank || Number(b.held) - Number(a.held) || b.area - a.area)
    const chosen = candidates.slice(0, liveMax)
    queued = new Set(candidates.slice(liveMax).filter((candidate) => !candidate.paused).map((candidate) => candidate.frame.id))
    layer.show(chosen)
    notify(null)
  }

  const frameViews = (): ReadonlyArray<FrameView> => {
    if (viewsMemo !== null) return viewsMemo
    viewsMemo = order.flatMap((id) => {
      const entry = entries.get(id)
      return entry === undefined ? [] : [viewOf(entry)]
    })
    return viewsMemo
  }

  const viewOf = (entry: Entry): FrameView => {
    const { spec, frame } = entry
    const probe = probeOf(frame)
    const failure = failureOf(entry, probe)
    const error = failure ?? probe?.error ?? stateOf(spec).liveError
    return {
      id: spec.id,
      source: spec.source,
      variant: spec.variant,
      title: spec.title,
      section: spec.section,
      url: spec.origin.kind === "inline" ? null : spec.origin.url,
      width: frame.width,
      height: frame.height,
      rect: rectOf(frame),
      status: statusOf(entry, probe, error),
      error,
      failed: failure !== null,
      moves: movesOf(entry, probe),
      controllable: isControllable(frame.origin),
      settings: entry.settings,
      sources: entry.sources
    }
  }

  const idsOf = (ids: ReadonlyArray<string> | "all"): Array<FrameId> =>
    ids === "all" ? [...order] : ids.flatMap((id) => (entries.has(asId(id)) ? [asId(id)] : []))

  const override = (ids: ReadonlyArray<FrameId>, patch: Partial<Settings>): void => {
    const valid = parseSettings(patch, "", [])
    for (const id of ids) {
      const entry = entries.get(id)
      if (entry === undefined) continue
      const state = stateOf(entry.spec)
      state.overrides = { ...state.overrides, ...valid }
    }
    rebuild()
  }

  const fitTo = (rect: Rect | null, animate: boolean, most: number): void => {
    if (rect === null) return
    camera.fly(fitRect(rect, host.clientWidth, host.clientHeight, insets, fitPad, titleRoom, most), animate)
  }

  const reload = (ids: ReadonlyArray<FrameId>): void => {
    for (const id of ids) {
      const entry = entries.get(id)
      if (entry === undefined) continue
      const state = stateOf(entry.spec)
      state.bump = Date.now().toString(36)
      if (state.pendingHash !== null) state.hash = state.pendingHash
      state.pendingHash = null
      state.changed = false
      state.liveError = null
      state.loadError = null
      state.moves = null
    }
    rebuild()
    probes.want(ids.flatMap((id) => entries.get(id)?.frame ?? []))
    notify(null)
  }

  const isShown = (id: FrameId): boolean => {
    const entry = entries.get(id)
    return entry !== undefined && (probeOf(entry.frame) !== undefined || layer.status(id) !== null)
  }

  const designsChanged = async (): Promise<void> => {
    if (serverBase === null) return
    const fresh = await fetchDesigns(serverBase)
    if (closed) return
    index = fresh
    resolved = resolveConfig(config, fresh)
    const touched: Array<FrameId> = []
    for (const spec of resolved.frames) {
      const state = stateOf(spec)
      const hash = hashOf(spec, fresh)
      if (hash === state.hash) {
        state.pendingHash = null
        state.changed = false
        continue
      }
      if (hash === state.pendingHash) continue
      const { settings } = cascade(base, spec.layers, state.overrides)
      if (settings.reload === "manual" && isShown(asId(spec.id))) {
        state.pendingHash = hash
        state.changed = true
      } else {
        state.hash = hash
        state.liveError = null
        state.moves = null
        touched.push(asId(spec.id))
      }
    }
    rebuild()
    probes.want(touched.flatMap((id) => entries.get(id)?.frame ?? []))
  }

  const resize = (): void => {
    camera.resize(host.clientWidth, host.clientHeight)
    raster.resize(host.clientWidth, host.clientHeight, window.devicePixelRatio)
    refreshLive()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  const dark = window.matchMedia("(prefers-color-scheme: dark)")
  let themeChoice = resolved.theme
  let themeNow: "light" | "dark" = "dark"
  const applyTheme = (): void => {
    const next = themeChoice === "system" ? (dark.matches ? "dark" : "light") : themeChoice
    const changed = next !== themeNow || host.dataset["fbTheme"] !== next
    themeNow = next
    host.dataset["fbTheme"] = next
    if (!changed) return
    raster.restyle()
    emit("theme")
  }
  const systemTheme = (): void => {
    if (themeChoice === "system") applyTheme()
  }
  dark.addEventListener("change", systemTheme)
  applyTheme()
  const unwatch = camera.watch(() => emit("view"))

  rebuild()
  resize()
  fitTo(unionOf(board.frames.map(rectOf)), false, 1)

  const app: BoardApp = {
    host,
    designsChanged,
    frames: frameViews,
    frame: (id) => {
      const entry = entries.get(asId(id))
      return entry === undefined ? null : viewOf(entry)
    },
    sections: (): ReadonlyArray<SectionView> =>
      resolved.sections.map((section) => ({
        id: section.id,
        title: section.title,
        frames: section.frames,
        rect: sectionRects.get(section.id) ?? { x: 0, y: 0, width: 0, height: 0 }
      })),
    issues: () => issues,
    stats: (): Stats => ({
      capture: captureOf({ ...base, ...resolved.defaults }.capture, { kind: "same", url: "" }),
      live: layer.count,
      liveMax,
      queued: queued.size,
      tiles: raster.tiles,
      tileMB: raster.bytes / 1048576,
      tileMBMax: memoryMB
    }),
    view: () => camera.view,
    setView: (view) => camera.set(view),
    setInsets: (next) => {
      insets = next
      refreshLive()
    },
    panBy: (dx, dy) => camera.set(panBy(camera.view, dx, dy)),
    zoomAt: (sx, sy, factor) => camera.set(zoomAt(camera.view, camera.view.zoom * factor, sx, sy)),
    focus: (ids, options) =>
      fitTo(unionOf(idsOf(ids).flatMap((id) => { const frame = entries.get(id)?.frame; return frame === undefined ? [] : [rectOf(frame)] })), options?.animate ?? true, options?.maxZoom ?? focusMaxZoom),
    fit: (options) => fitTo(unionOf(board.frames.map(rectOf)), options?.animate ?? true, 1),
    toScreen: (x, y) => toScreen(camera.view, x, y),
    toWorld: (sx, sy) => toWorld(camera.view, sx, sy),
    frameAt: (sx, sy) => {
      const point = toWorld(camera.view, sx, sy)
      for (let i = board.frames.length - 1; i >= 0; i--) {
        const frame = board.frames[i]
        if (frame !== undefined && point.x >= frame.x && point.y >= frame.y && point.x < frame.x + frame.width && point.y < frame.y + frame.height) return frame.id
      }
      return null
    },
    setMotion: (ids, mode: Motion) => override(idsOf(ids), { motion: mode }),
    restart: (ids) => {
      for (const id of idsOf(ids)) {
        layer.send(id, { kind: "restart" })
        for (const viewer of viewers) if (viewer.id === id) viewer.send({ kind: "restart" })
      }
    },
    reload: (ids) => reload(idsOf(ids)),
    set: (ids, patch) => override(idsOf(ids), patch),
    reset: (ids) => {
      for (const id of ids === undefined ? order : idsOf(ids)) {
        const entry = entries.get(id)
        if (entry !== undefined) stateOf(entry.spec).overrides = {}
      }
      rebuild()
    },
    interact: (id) => {
      const next = id === null ? null : asId(id)
      if (next === interactId || (next !== null && !entries.has(next))) return
      interactId = next
      layer.setInteractive(next)
      refreshLive()
      emit("interact")
    },
    interacting: () => interactId,
    theme: () => themeNow,
    setTheme: (next) => {
      themeChoice = next
      applyTheme()
    },
    setFocus: (id) => {
      focusId = id === null ? null : asId(id)
      refreshLive()
    },
    open: (id, container): Viewer => {
      const frameId = asId(id)
      const entry = entries.get(frameId)
      if (entry === undefined) throw new Error(`no frame "${id}"`)
      const viewer = new ViewerFrame(container, entry.frame, entry.settings.motion === "pause", channel, fullBase, {
        report: (report) => liveReport(frameId, report),
        failed: (error) => loadFailed(frameId, error)
      })
      viewers.add(viewer)
      refreshLive()
      let left = false
      return {
        resize: (width, height) => viewer.resize(width, height),
        setMotion: (mode) => app.setMotion([id], mode),
        restart: () => viewer.send({ kind: "restart" }),
        reload: () => reload([frameId]),
        close: () => {
          if (left) return
          left = true
          viewer.close()
          viewers.delete(viewer)
          refreshLive()
        }
      }
    },
    on: (event, listener) => {
      const set = listeners.get(event) ?? new Set()
      set.add(listener)
      listeners.set(event, set)
      return () => set.delete(listener)
    },
    destroy: () => {
      closed = true
      unwatch()
      observer.disconnect()
      dark.removeEventListener("change", systemTheme)
      for (const viewer of viewers) viewer.close()
      viewers.clear()
      layer.destroy()
      probes.close()
      raster.destroy()
      drawable?.close()
      channel.destroy()
      canvas.remove()
      liveRoot.remove()
      host.classList.remove("fb-host")
      delete host.dataset["fbTheme"]
      listeners.clear()
      if (statsFrame !== 0) cancelAnimationFrame(statsFrame)
    }
  }
  return app
}
