import type { App, FrameView, Status } from "../api.ts"
import { pixelGrid } from "../camera/camera.ts"
import { actionOf, button, el, watchSize } from "./dom.ts"
import { nameControl, setCutHint, setHint, setHintSide } from "./hint.ts"
import { icons } from "./icons.ts"
import { changedHint, frameLabel, statusHint } from "./label.ts"
import { makeMotionSwitch } from "./motion.ts"
import type { UiState } from "./state.ts"

interface Slot {
  readonly el: HTMLDivElement
  readonly tag: HTMLElement
  readonly title: HTMLElement
  readonly err: HTMLElement
  index: number
  x: number
  y: number
  z: number
  seen: number
  status: string | null
  mini: boolean
}

export interface Chrome {
  readonly marquee: HTMLElement
  toggleShell(id: string): void
  hideShell(): void
}

export interface ChromeActions {
  openFull(id: string): void
  interact(id: string): void
}

const tagText: { readonly [K in Status]: string } = {
  idle: "",
  queued: "",
  loading: "",
  tiles: "",
  live: "",
  changed: "Changed",
  error: "Error"
}

const paintTag = (tag: HTMLElement, view: FrameView, interacting: boolean): string => {
  const kind = interacting ? "act" : tagText[view.status] === "" ? "" : view.status
  if (tag.dataset["kind"] === kind) return kind
  tag.dataset["kind"] = kind
  tag.hidden = kind === ""
  tag.className = `fb-tag fb-${kind}`
  tag.textContent = interacting ? "Esc to exit" : tagText[view.status]
  return kind
}

const viewMargin = 48
const miniWidth = 48
const tinyWidth = 210
const hideDelay = 140
const labelLift = 64
const labelMin = 56
const labelGap = 8

export const mountChrome = (ui: HTMLElement, app: App, state: UiState, actions: ChromeActions, signal: AbortSignal): Chrome => {
  const layer = el("div", "fb-chrome")
  const world = el("div", "fb-world")
  const peek = el("div", "fb-peek")
  const marquee = el("div", "fb-marquee")
  peek.hidden = true
  marquee.hidden = true
  layer.append(world, marquee)
  ui.append(layer)

  const shell = el("div", "fb-shell")
  const ring = el("div", "fb-ring")
  const head = el("div", "fb-head")
  setHintSide(head, "above")
  const shellTag = el("span", "fb-tag")
  shellTag.hidden = true
  const shellTitle = el("span", "fb-title")
  setCutHint(shellTitle)
  const ctrls = el("span", "fb-ctrls")
  const useButton = button("fb-ib fb-mode", icons.pointer, { label: "Use page" }, "interact")
  const reloadButton = button("fb-ib fb-rl", icons.reload, { label: "Reload" }, "reload")
  const fullButton = button("fb-ib", icons.full, { label: "Full screen" }, "full")
  useButton.setAttribute("aria-pressed", "false")
  const shellMotion = makeMotionSwitch((mode) => {
    if (active !== null) app.setMotion([active], mode)
  })
  ctrls.append(
    shellMotion.el,
    el("i", "fb-sep"),
    useButton,
    reloadButton,
    fullButton
  )
  head.append(shellTitle, shellTag, ctrls)
  shell.append(ring, head)
  world.append(peek, shell)

  let views: ReadonlyArray<FrameView> = []
  let index = new Map<string, number>()
  let rx = new Float64Array(0)
  let ry = new Float64Array(0)
  let rw = new Float64Array(0)
  let rh = new Float64Array(0)
  let slotOf: Array<Slot | null> = []
  let labels: Array<{ readonly el: HTMLElement; readonly x: number; readonly y: number; readonly room: number }> = []
  const pool: Slot[] = []
  const live: Slot[] = []
  let epoch = 0
  let zoom = Number.NaN
  let worldX = Number.NaN
  let worldY = Number.NaN
  let width = app.host.clientWidth
  let height = app.host.clientHeight
  let queued = false
  let active: string | null = null
  let hideTimer = 0
  let dpr = window.devicePixelRatio
  let grid = pixelGrid(app.view(), dpr)

  const makeSlot = (): Slot => {
    const node = el("div", "fb-fc")
    const strip = el("div", "fb-strip")
    const tag = el("span", "fb-tag")
    tag.hidden = true
    const title = el("span", "fb-title")
    const err = el("div", "fb-err")
    err.hidden = true
    strip.append(title, tag)
    node.append(strip, err)
    world.append(node)
    return { el: node, tag, title, err, index: -1, x: Number.NaN, y: Number.NaN, z: Number.NaN, seen: 0, status: null, mini: false }
  }

  const paintStatus = (slot: Slot, view: FrameView): void => {
    const key = `${view.status}:${app.interacting() === view.id}`
    if (slot.status === key) return
    slot.status = key
    paintTag(slot.tag, view, app.interacting() === view.id)
    const failed = view.status === "error"
    slot.err.hidden = !failed
    slot.err.textContent = failed ? (view.error ?? "Failed to load") : ""
  }

  const paintMarks = (slot: Slot, id: string): void => {
    slot.el.classList.toggle("fb-sel", state.selection.has(id))
    const matches = state.matches
    slot.el.classList.toggle("fb-dim", matches !== null && !matches.has(id))
  }

  const markUnder = (slot: Slot): void => {
    slot.el.classList.toggle("fb-under", active !== null && views[slot.index]?.id === active)
  }

  const bind = (i: number): Slot => {
    const slot = pool.pop() ?? makeSlot()
    const view = views[i]
    slot.index = i
    slot.x = Number.NaN
    slot.y = Number.NaN
    slot.z = Number.NaN
    slot.status = null
    slot.mini = false
    slot.el.classList.remove("fb-mini")
    markUnder(slot)
    if (view !== undefined) {
      slot.el.dataset["frame"] = view.id
      slot.title.textContent = frameLabel(view)
      paintStatus(slot, view)
      paintMarks(slot, view.id)
    }
    slot.el.hidden = false
    slotOf[i] = slot
    live.push(slot)
    return slot
  }

  const release = (slot: Slot): void => {
    slotOf[slot.index] = null
    slot.index = -1
    slot.el.hidden = true
    pool.push(slot)
  }

  const releaseAll = (): void => {
    for (const slot of live) release(slot)
    live.length = 0
  }

  const placeBox = (node: HTMLElement, id: string): void => {
    const i = index.get(id)
    if (i === undefined) return
    const left = grid.at(rx[i] ?? 0)
    const top = grid.at(ry[i] ?? 0)
    node.style.transform = `translate(${left / dpr}px,${top / dpr}px)`
    node.style.width = `${(grid.at((rx[i] ?? 0) + (rw[i] ?? 0)) - left) / dpr}px`
    node.style.height = `${(grid.at((ry[i] ?? 0) + (rh[i] ?? 0)) - top) / dpr}px`
  }

  const paintShell = (): void => {
    if (active === null) return
    const view = app.frame(active)
    if (view === null) return hideShell()
    const using = app.interacting() === view.id
    const keyed = state.selection.size === 1 && state.selection.has(view.id)
    paintTag(shellTag, view, using)
    setHint(shellTag, using ? null : view.status === "changed" ? changedHint : statusHint(view))
    useButton.classList.toggle("fb-on", using)
    useButton.setAttribute("aria-pressed", String(using))
    nameControl(useButton, using ? { label: "Stop using page", keys: ["Esc"] } : { label: "Use page", keys: keyed ? ["Enter"] : [] })
    nameControl(reloadButton, { label: "Reload", keys: keyed ? ["R"] : [] })
    nameControl(fullButton, { label: "Full screen", keys: keyed ? ["F"] : [] })
    shellTitle.textContent = frameLabel(view)
    shellMotion.show({ mode: view.controllable ? view.settings.motion : null, usable: view.controllable, keyed })
    shell.classList.toggle("fb-sel", state.selection.has(active))
    shell.classList.toggle("fb-tiny", view.rect.width * zoom < tinyWidth)
  }

  const showShell = (id: string): void => {
    window.clearTimeout(hideTimer)
    if (active === id) return
    active = id
    shell.dataset["frame"] = id
    placeBox(shell, id)
    paintShell()
    shell.classList.add("fb-on")
    for (const slot of live) markUnder(slot)
  }

  const hideShell = (): void => {
    window.clearTimeout(hideTimer)
    if (active === null) return
    active = null
    delete shell.dataset["frame"]
    shell.classList.remove("fb-on")
    for (const slot of live) markUnder(slot)
  }

  const scheduleHide = (): void => {
    window.clearTimeout(hideTimer)
    hideTimer = window.setTimeout(() => {
      if (!shell.contains(document.activeElement)) hideShell()
    }, hideDelay)
  }

  const placePeek = (): void => {
    const id = state.peek
    if (id === null || !index.has(id)) {
      peek.hidden = true
      return
    }
    peek.hidden = false
    placeBox(peek, id)
  }

  const update = (): void => {
    queued = false
    const z = app.view().zoom
    const origin = app.toScreen(0, 0)
    const scaled = dpr !== window.devicePixelRatio
    dpr = window.devicePixelRatio
    grid = pixelGrid(app.view(), dpr)
    const ox = grid.ox / dpr
    const oy = grid.oy / dpr
    if (ox !== worldX || oy !== worldY) {
      worldX = ox
      worldY = oy
      world.style.transform = `translate(${ox}px,${oy}px)`
    }
    const zoomed = scaled || z !== zoom
    if (zoomed) {
      zoom = z
      for (const label of labels) {
        const room = label.room * z
        const fits = room >= labelMin
        if (label.el.hidden === fits) label.el.hidden = !fits
        if (fits) label.el.style.transform = `translate(${grid.at(label.x) / dpr}px,${grid.at(label.y) / dpr - Math.round(Math.min(labelLift, room))}px)`
      }
      if (active !== null) {
        placeBox(shell, active)
        paintShell()
      }
      placePeek()
    }
    const x0 = (-viewMargin - origin.x) / z
    const x1 = (width + viewMargin - origin.x) / z
    const y0 = (-viewMargin - origin.y) / z
    const y1 = (height + viewMargin - origin.y) / z
    const mark = ++epoch
    const count = views.length
    for (let i = 0; i < count; i++) {
      const left = rx[i] ?? 0
      const top = ry[i] ?? 0
      if (left > x1 || top > y1 || left + (rw[i] ?? 0) < x0 || top + (rh[i] ?? 0) < y0) continue
      const slot = slotOf[i] ?? bind(i)
      slot.seen = mark
      const sx = grid.at(left)
      const sy = grid.at(top)
      if (scaled || sx !== slot.x || sy !== slot.y) {
        slot.x = sx
        slot.y = sy
        slot.el.style.transform = `translate(${sx / dpr}px,${sy / dpr}px)`
      }
      if (zoomed || slot.z !== z) {
        slot.z = z
        slot.el.style.width = `${(grid.at(left + (rw[i] ?? 0)) - sx) / dpr}px`
        slot.el.style.setProperty("--fb-sh", `${(grid.at(top + (rh[i] ?? 0)) - sy) / dpr}px`)
      }
      const mini = (rw[i] ?? 0) * z < miniWidth
      if (mini !== slot.mini) {
        slot.mini = mini
        slot.el.classList.toggle("fb-mini", mini)
      }
    }
    for (let k = live.length - 1; k >= 0; k--) {
      const slot = live[k]
      if (slot === undefined || slot.seen === mark) continue
      release(slot)
      const last = live.pop()
      if (last !== undefined && k < live.length) live[k] = last
    }
  }

  const schedule = (): void => {
    if (queued) return
    queued = true
    queueMicrotask(update)
  }

  const load = (): void => {
    views = app.frames()
    const count = views.length
    index = new Map(views.map((view, i) => [view.id, i]))
    rx = new Float64Array(count)
    ry = new Float64Array(count)
    rw = new Float64Array(count)
    rh = new Float64Array(count)
    views.forEach((view, i) => {
      rx[i] = view.rect.x
      ry[i] = view.rect.y
      rw[i] = view.rect.width
      rh[i] = view.rect.height
    })
    releaseAll()
    slotOf = Array.from({ length: count }, () => null)
    for (const label of labels) label.el.remove()
    const sections = app.sections()
    labels = sections.map((section) => {
      const above = sections.filter((other) => other.id !== section.id && other.rect.y < section.rect.y && other.rect.x < section.rect.x + section.rect.width && other.rect.x + other.rect.width > section.rect.x)
      const floor = Math.max(Number.NEGATIVE_INFINITY, ...above.map((other) => other.rect.y + other.rect.height))
      const node = el("div", "fb-lbl")
      node.dataset["section"] = section.id
      node.textContent = section.title
      node.append(el("i", "", String(section.frames.length)))
      setHint(node, { label: `Select ${section.frames.length} ${section.frames.length === 1 ? "frame" : "frames"}` })
      world.append(node)
      return { el: node, x: section.rect.x, y: section.rect.y, room: section.rect.y - floor - labelGap }
    })
    zoom = Number.NaN
    if (active !== null && !index.has(active)) hideShell()
    schedule()
  }

  const refreshStatus = (): void => {
    const next = app.frames()
    if (next.length !== views.length || next.some((view, i) => views[i]?.id !== view.id)) return load()
    views = next
    for (const slot of live) {
      const view = views[slot.index]
      if (view !== undefined) paintStatus(slot, view)
    }
    paintShell()
  }

  const refreshMarks = (): void => {
    for (const slot of live) {
      const view = views[slot.index]
      if (view !== undefined) paintMarks(slot, view.id)
    }
    paintShell()
  }

  const zoneOf = (target: EventTarget | null): string | null => {
    if (!(target instanceof Element)) return null
    if (target.closest(".fb-head") !== null) return active
    const strip = target.closest(".fb-strip")
    if (strip === null) return null
    return strip.closest<HTMLElement>(".fb-fc")?.dataset["frame"] ?? null
  }

  app.host.addEventListener("pointerover", (event) => {
    if (event.pointerType === "touch" || app.host.classList.contains("fb-panning")) return
    const id = zoneOf(event.target)
    if (id !== null) showShell(id)
    else if (active !== null) scheduleHide()
  }, { signal })
  app.host.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "touch" && active !== null) scheduleHide()
  }, { signal })
  shell.addEventListener("focusin", () => window.clearTimeout(hideTimer))
  shell.addEventListener("focusout", scheduleHide)
  ctrls.addEventListener("click", (event) => {
    if (active === null) return
    const action = actionOf(event)
    if (action === "reload") app.reload([active])
    else if (action === "full") actions.openFull(active)
    else if (action === "interact") {
      if (app.interacting() === active) app.interact(null)
      else actions.interact(active)
    }
  })

  watchSize(app.host, signal, () => {
    width = app.host.clientWidth
    height = app.host.clientHeight
    schedule()
  })

  app.on("frames", load)
  app.on("view", schedule)
  app.on("status", refreshStatus)
  app.on("interact", refreshStatus)
  state.on("selection", refreshMarks)
  state.on("search", refreshMarks)
  state.on("peek", placePeek)
  load()

  return {
    marquee,
    toggleShell(id) {
      if (active === id) hideShell()
      else showShell(id)
    },
    hideShell
  }
}
