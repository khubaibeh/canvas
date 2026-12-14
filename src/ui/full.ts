import type { App, Motion, Viewer } from "../api.ts"
import { actionOf, button, el, watchSize } from "./dom.ts"
import { icons } from "./icons.ts"
import { zoomFactor } from "./input.ts"
import { frameLabel } from "./label.ts"
import { makeMotionSwitch } from "./motion.ts"
import type { UiState } from "./state.ts"

export interface FullActions {
  back(id: string): void
}

export interface FullView {
  step(delta: number): void
  zoom(factor: number | "fit" | "actual"): void
  close(): void
  toggleMotion(): void
  reload(): void
}

type Device = "set" | "tablet" | "mobile"

const devices: ReadonlyArray<readonly [Device, string]> = [
  ["set", "As set"],
  ["tablet", "Tablet"],
  ["mobile", "Mobile"]
]
const deviceSize: { readonly [K in Exclude<Device, "set">]: readonly [number, number] } = { tablet: [834, 1194], mobile: [390, 844] }
const gutterX = 48
const gutterY = 40
const zoomStep = 1.25
const zoomMax = 4

export const mountFull = (ui: HTMLElement, app: App, state: UiState, actions: FullActions, signal: AbortSignal): FullView => {
  const root = el("section", "fb-fs fb-panel")
  root.setAttribute("aria-label", "Full screen frame")
  root.inert = true
  root.tabIndex = -1
  const bar = el("div", "fb-fsbar")
  const back = el("button", "fb-back", `${icons.left}Board`)
  back.type = "button"
  back.title = "Back to board (Esc)"
  back.dataset["a"] = "close"
  const title = el("span", "fb-fst")
  const meta = el("span", "fb-fsm")
  const device = el("span", "fb-ms fb-text fb-dev")
  device.setAttribute("role", "group")
  device.setAttribute("aria-label", "Device")
  const deviceButtons = devices.map(([value, label]) => {
    const node = el("button", "")
    node.type = "button"
    node.textContent = label
    node.dataset["device"] = value
    device.append(node)
    return [value, node] as const
  })
  const motion = makeMotionSwitch((mode) => setMotion(mode))
  const open = el("a", "fb-ib", icons.external)
  open.target = "_blank"
  open.rel = "noopener"
  open.title = "Open in new tab"
  open.setAttribute("aria-label", "Open in new tab")
  const count = el("span", "fb-cnt")
  const level = el("span", "fb-zv")
  bar.append(
    back,
    title,
    meta,
    el("span", "fb-grow"),
    device,
    el("i", "fb-sep"),
    button("fb-ib", icons.minus, "Zoom out (-)", "out"),
    level,
    button("fb-ib", icons.plus, "Zoom in (+)", "in"),
    button("fb-ib", icons.fit, "Fit (Shift+1)", "fit"),
    el("i", "fb-sep"),
    motion.el,
    button("fb-ib", icons.restart, "Restart", "restart"),
    button("fb-ib", icons.reload, "Reload (R)", "reload"),
    open,
    el("i", "fb-sep"),
    button("fb-ib", icons.left, "Previous (←)", "prev"),
    count,
    button("fb-ib", icons.right, "Next (→)", "next")
  )
  const stage = el("div", "fb-fsb")
  const frame = el("div", "fb-fsf")
  stage.append(frame)
  root.append(bar, stage)
  ui.append(root)

  let viewer: Viewer | null = null
  let current: string | null = null
  let size: Device = "set"
  let mode: Motion = "auto"
  let zoom: number | null = null

  const dims = (): readonly [number, number] => {
    if (size !== "set") return deviceSize[size]
    const view = current === null ? null : app.frame(current)
    return view === null ? [1, 1] : [view.width, view.height]
  }

  const fitScale = (width: number, height: number): number =>
    Math.min(1, (stage.clientWidth - gutterX) / width, (stage.clientHeight - gutterY) / height)

  const layout = (): void => {
    if (viewer === null) return
    const [width, height] = dims()
    const scale = zoom ?? fitScale(width, height)
    frame.style.width = `${Math.round(width * scale)}px`
    frame.style.height = `${Math.round(height * scale)}px`
    viewer.resize(width, height)
    meta.textContent = `${width}\u202f×\u202f${height}`
    level.textContent = `${Math.round(scale * 100)}%`
    for (const [value, node] of deviceButtons) node.setAttribute("aria-pressed", String(value === size))
  }

  const zoomTo = (next: number | null, x?: number, y?: number): void => {
    if (viewer === null) return
    const [width, height] = dims()
    const fit = fitScale(width, height)
    const before = zoom ?? fit
    const target = next === null ? fit : Math.min(zoomMax, next)
    const box = stage.getBoundingClientRect()
    const px = x ?? box.left + box.width / 2
    const py = y ?? box.top + box.height / 2
    const old = frame.getBoundingClientRect()
    const u = (px - old.left) / before
    const v = (py - old.top) / before
    zoom = target <= fit ? null : target
    layout()
    const scale = zoom ?? fit
    const now = frame.getBoundingClientRect()
    stage.scrollLeft += now.left - (px - u * scale)
    stage.scrollTop += now.top - (py - v * scale)
  }

  const zoomBy = (factor: number, x?: number, y?: number): void => {
    const [width, height] = dims()
    zoomTo((zoom ?? fitScale(width, height)) * factor, x, y)
  }

  const setMotion = (next: Motion): void => {
    mode = next
    viewer?.setMotion(next)
    const view = current === null ? null : app.frame(current)
    motion.show({ mode, usable: view?.controllable ?? false })
  }

  const show = (): void => {
    const full = state.full
    if (full === null) {
      viewer?.close()
      viewer = null
      current = null
      frame.replaceChildren()
      root.classList.remove("fb-on")
      root.inert = true
      return
    }
    const view = app.frame(full.id)
    if (view === null) return state.setFull(null)
    if (current !== full.id) {
      viewer?.close()
      frame.replaceChildren()
      current = full.id
      zoom = null
      viewer = app.open(full.id, frame)
      mode = view.settings.motion
    }
    root.classList.add("fb-on")
    root.inert = false
    title.textContent = frameLabel(view)
    if (view.url === null) open.removeAttribute("href")
    else open.href = view.url
    open.setAttribute("aria-disabled", String(view.url === null))
    const at = full.list.indexOf(full.id)
    count.textContent = `${at + 1} of ${full.list.length}`
    motion.show({ mode: view.controllable ? mode : null, usable: view.controllable })
    layout()
    if (!root.contains(document.activeElement)) root.focus({ preventScroll: true })
  }

  const step = (delta: number): void => {
    const full = state.full
    if (full === null || full.list.length < 2) return
    const at = full.list.indexOf(full.id)
    const next = full.list[(at + delta + full.list.length) % full.list.length]
    if (next !== undefined) state.setFull({ id: next, list: full.list })
  }

  const close = (): void => {
    const id = current
    state.setFull(null)
    if (id !== null) actions.back(id)
  }

  bar.addEventListener("click", (event) => {
    const target = event.target
    const picked = target instanceof Element ? target.closest<HTMLElement>("[data-device]")?.dataset["device"] : undefined
    const match = devices.find(([value]) => value === picked)
    if (match !== undefined) {
      size = match[0]
      zoom = null
      return layout()
    }
    switch (actionOf(event)) {
      case "close":
        return close()
      case "out":
        return zoomBy(1 / zoomStep)
      case "in":
        return zoomBy(zoomStep)
      case "fit":
        return zoomTo(null)
      case "restart":
        return viewer?.restart()
      case "reload":
        return viewer?.reload()
      case "prev":
        return step(-1)
      case "next":
        return step(1)
    }
  })

  root.addEventListener(
    "wheel",
    (event) => {
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault()
        return zoomBy(zoomFactor(event.deltaY * unit), event.clientX, event.clientY)
      }
      if (event.isTrusted) return
      const sideways = event.shiftKey && event.deltaX === 0
      stage.scrollBy(sideways ? event.deltaY * unit : event.deltaX * unit, sideways ? 0 : event.deltaY * unit)
    },
    { passive: false }
  )

  watchSize(stage, signal, layout)
  state.on("full", show)
  app.on("frames", () => {
    if (state.full !== null) show()
  })

  return {
    step,
    close,
    zoom(factor) {
      if (factor === "fit") zoomTo(null)
      else if (factor === "actual") zoomTo(1)
      else zoomBy(factor)
    },
    toggleMotion() {
      if (current !== null && app.frame(current)?.controllable === true) setMotion(mode === "pause" ? "play" : "pause")
    },
    reload() {
      viewer?.reload()
    }
  }
}
