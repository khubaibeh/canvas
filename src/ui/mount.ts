import "../app.css"
import type { App, Settings, View } from "../api.ts"
import { mountBulk } from "./bulk.ts"
import { mountChrome } from "./chrome.ts"
import { el, isTyping, watchSize } from "./dom.ts"
import { mountFull } from "./full.ts"
import { mountHud } from "./hud.ts"
import { attachInput, zoomStep } from "./input.ts"
import { mountInspector } from "./inspector.ts"
import { mountFrameList } from "./list.ts"
import { toggledMotion } from "./motion.ts"
import { mountNotices } from "./notices.ts"
import { type Link, loadSaved, readLink, type Runtime, store, writeLink } from "./persist.ts"
import { type Pick, UiState } from "./state.ts"
import { mountTips } from "./tip.ts"

const narrowWidth = 760
const listWidth = 240
const inspectorWidth = 288
const inspectorRoom = 640
const frameZoom = 2
const sectionZoom = 1.2
const interactWidth = 640
const settingKeys: ReadonlyArray<keyof Settings> = ["render", "capture", "load", "motion", "still", "reload"]

const collectRuntime = (app: App): Runtime => {
  const runtime: Record<string, Partial<Settings>> = {}
  for (const view of app.frames()) {
    const patch: Record<string, unknown> = {}
    for (const key of settingKeys) if (view.sources[key] === "runtime") patch[key] = view.settings[key]
    if (Object.keys(patch).length > 0) runtime[view.id] = patch
  }
  return runtime
}

const restoreRuntime = (app: App, runtime: Runtime): void => {
  const groups = new Map<string, { readonly patch: Partial<Settings>; readonly ids: string[] }>()
  for (const [id, patch] of Object.entries(runtime)) {
    if (app.frame(id) === null || Object.keys(patch).length === 0) continue
    const key = JSON.stringify(patch)
    const group = groups.get(key) ?? { patch, ids: [] }
    group.ids.push(id)
    groups.set(key, group)
  }
  for (const { patch, ids } of groups.values()) app.set(ids, patch)
}

export const mountUi = (host: HTMLElement, app: App): (() => void) => {
  const life = new AbortController()
  const { signal } = life
  const ui = el("div", "fb-ui")
  host.append(ui)
  const saved = loadSaved()
  const state = new UiState(saved.collapsed)
  state.on("folds", () => store({ collapsed: [...state.folded] }))
  if (saved.theme !== null) app.setTheme(saved.theme)
  const toggleTheme = (): void => {
    const next = app.theme() === "dark" ? "light" : "dark"
    app.setTheme(next)
    store({ theme: next })
  }

  const allIds = (): ReadonlyArray<string> => app.frames().map((view) => view.id)
  const selected = (): ReadonlyArray<string> => app.frames().flatMap((view) => (state.selection.has(view.id) ? [view.id] : []))
  const focus = (ids: ReadonlyArray<string>): void => {
    if (ids.length > 0) app.focus(ids, { animate: true, maxZoom: frameZoom })
  }
  const openFull = (id: string, list: ReadonlyArray<string>): void => {
    app.interact(null)
    state.setFull({ id, list: list.length > 1 && list.includes(id) ? list : allIds() })
  }
  const openFrame = (id: string): void => openFull(id, selected())
  const interact = (id: string): void => {
    const view = app.frame(id)
    if (view === null) return
    state.select([id], "replace")
    if (view.width * app.view().zoom < interactWidth) app.focus([id], { animate: true, maxZoom: 1 })
    app.interact(id)
  }
  const focusSection = (id: string, pick: Pick): void => {
    const section = app.sections().find((item) => item.id === id)
    if (section === undefined) return
    state.select(section.frames, pick)
    app.focus(section.frames, { animate: true, maxZoom: sectionZoom })
  }

  const chrome = mountChrome(ui, app, state, { openFull: openFrame, interact }, signal)
  mountBulk(ui, app, state, { selected, focus, openFull })
  const hud = mountHud(ui, app, state, { toggleTheme })
  let narrow = host.clientWidth < narrowWidth
  let covered = host.clientWidth < inspectorRoom
  const list = mountFrameList(ui, app, state, hud.frames, {
    kind: "board",
    chosen: () => state.selection,
    pick(id, how) {
      state.select([id], how)
      if (how === "toggle") return
      focus([id])
      if (narrow) list.close()
    },
    filter: (matches) => state.search(matches),
    changed(mode) {
      layoutPanels()
      if (!narrow) store({ side: mode === "pinned" })
    }
  }, signal)
  mountInspector(ui, app, state, { selected })
  mountNotices(ui, app)
  const full = mountFull(ui, app, state, saved.full, {
    save(prefs) {
      store({ full: prefs })
    },
    open: openFull,
    back(id) {
      state.select([id], "replace")
      app.focus([id], { animate: true, maxZoom: frameZoom })
    }
  }, signal)
  attachInput(app, state, chrome, { interact, focusSection }, signal)
  mountTips(ui, signal)

  const layoutPanels = (): void => {
    const left = list.mode === "pinned" && !narrow ? listWidth : 0
    const right = state.inspector && !covered ? inspectorWidth : 0
    ui.style.setProperty("--fb-ir", `${right}px`)
    app.setInsets({ top: 0, right, bottom: 0, left })
  }
  watchSize(host, signal, () => {
    const wasNarrow = narrow
    const wasCovered = covered
    narrow = host.clientWidth < narrowWidth
    covered = host.clientWidth < inspectorRoom
    if (narrow === wasNarrow && covered === wasCovered) return
    if (narrow && !wasNarrow) list.close()
    layoutPanels()
  })
  state.on("panels", layoutPanels)
  if (!narrow && (saved.side ?? true)) list.pin()
  layoutPanels()

  const linkNow = (): Link | null => {
    if (state.full !== null) return { kind: "full", id: state.full.id }
    const [only, ...rest] = state.selection
    return only !== undefined && rest.length === 0 ? { kind: "frame", id: only } : null
  }
  const syncLink = (): void => {
    const link = linkNow()
    writeLink(link)
    app.setFocus(link?.id ?? null)
  }
  state.on("selection", syncLink)
  state.on("full", syncLink)

  const applyLink = (link: Link | null, animate: "animate" | "jump"): boolean => {
    if (link === null || app.frame(link.id) === null) return false
    if (link.kind === "full") openFull(link.id, allIds())
    else {
      state.select([link.id], "replace")
      app.focus([link.id], { animate: animate === "animate", maxZoom: frameZoom })
    }
    return true
  }
  window.addEventListener("hashchange", () => {
    const link = readLink()
    if (link?.kind === "frame" && state.full !== null) state.setFull(null)
    applyLink(link, "animate")
  }, { signal })

  let runtimeTimer = 0
  const saveRuntime = (): void => {
    window.clearTimeout(runtimeTimer)
    runtimeTimer = window.setTimeout(() => store({ runtime: collectRuntime(app) }), 300)
  }
  let restored = false
  let fitted: { readonly view: View; readonly size: string } | null = null
  const boardSize = (): string => app.sections().map(({ rect }) => `${rect.width}x${rect.height}`).join()
  const fitBoard = (): void => {
    app.fit({ animate: false })
    fitted = { view: app.view(), size: boardSize() }
  }
  const restore = (): void => {
    if (restored || app.frames().length === 0) return
    restored = true
    restoreRuntime(app, saved.runtime)
    if (applyLink(readLink(), "jump")) return
    if (saved.view !== null) app.setView(saved.view)
    else fitBoard()
  }
  app.on("frames", () => {
    restore()
    if (fitted?.view === app.view() && fitted.size !== boardSize()) fitBoard()
    saveRuntime()
  })
  let viewTimer = 0
  app.on("view", () => {
    if (!restored || viewTimer !== 0) return
    viewTimer = window.setTimeout(() => {
      viewTimer = 0
      store({ view: app.view() })
    }, 400)
  })
  restore()

  const center = (): { readonly x: number; readonly y: number } => ({ x: host.clientWidth / 2, y: host.clientHeight / 2 })

  window.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || isTyping(event.target)) return
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
    const mod = event.metaKey || event.ctrlKey
    if (state.full !== null) {
      if (mod || event.altKey) return
      if (key === "Escape") full.escape()
      else if (key === "[") full.list.toggle()
      else if (key === "/") full.list.search()
      else if (key === "ArrowLeft") full.step(-1)
      else if (key === "ArrowRight") full.step(1)
      else if (key === "k") full.toggleMotion()
      else if (key === "r") full.reload()
      else if (event.shiftKey && event.code === "Digit1") full.zoom("fit")
      else if (event.shiftKey && event.code === "Digit0") full.zoom("actual")
      else if (key === "=" || key === "+") full.zoom(zoomStep)
      else if (key === "-") full.zoom(1 / zoomStep)
      else return
      event.preventDefault()
      return
    }
    if (mod && key === "a") {
      event.preventDefault()
      const matches = state.matches
      state.setSelection(new Set(allIds().filter((id) => matches === null || matches.has(id))))
      return
    }
    if (mod || event.altKey) return
    if (key === "Escape" && app.interacting() !== null) {
      event.preventDefault()
      app.interact(null)
      return
    }
    const ids = selected()
    const first = ids[0]
    if (event.shiftKey && event.code === "Digit1") app.fit({ animate: true })
    else if (event.shiftKey && event.code === "Digit2") focus(ids)
    else if (event.shiftKey && event.code === "Digit0") app.zoomAt(center().x, center().y, 1 / app.view().zoom)
    else if (key === "/") list.search()
    else if (key === "[") list.toggle()
    else if (key === "i") state.setInspector(!state.inspector)
    else if (key === "Escape") state.clear()
    else if (key === "f" && first !== undefined) openFull(first, ids)
    else if (key === "Enter" && first !== undefined && ids.length === 1 && !(event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement)) interact(first)
    else if (key === "k" && ids.length > 0) app.setMotion(ids, toggledMotion(ids.flatMap((id) => app.frame(id) ?? [])))
    else if (key === "r" && ids.length > 0) app.reload(ids)
    else if (key === "t") toggleTheme()
    else if (key === "=" || key === "+") app.zoomAt(center().x, center().y, zoomStep)
    else if (key === "-") app.zoomAt(center().x, center().y, 1 / zoomStep)
    else return
    event.preventDefault()
  }, { signal })

  return () => {
    life.abort()
    window.clearTimeout(runtimeTimer)
    window.clearTimeout(viewTimer)
    ui.remove()
  }
}
