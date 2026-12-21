import type { App, Motion, Viewer } from "../api.ts"
import { actionOf, button, el, watchSize } from "./dom.ts"
import { nameControl, setCutHint, setHint, setHintSide } from "./hint.ts"
import { icons } from "./icons.ts"
import { zoomFactor, zoomStep } from "./input.ts"
import { frameLabel } from "./label.ts"
import { type FrameList, mountFrameList } from "./list.ts"
import { makeMotionSwitch, nextMotion } from "./motion.ts"
import { type Device, devices, type Dims, type FullPrefs, sideMax, sideMin, zoomMax } from "./persist.ts"
import type { UiState } from "./state.ts"

export interface FullActions {
  back(id: string): void
  open(id: string, list: ReadonlyArray<string>): void
  save(prefs: FullPrefs): void
}

export interface FullView {
  readonly list: FrameList
  step(delta: number): void
  zoom(factor: number | "fit" | "actual"): void
  escape(): void
  toggleMotion(): void
  reload(): void
}

type Edge = "e" | "se"

const deviceLabels: { readonly [K in Device]: string } = { custom: "Custom", set: "As set", tablet: "Tablet", mobile: "Mobile" }
const edges: ReadonlyArray<Edge> = ["e", "se"]
const deviceSize: { readonly [K in Exclude<Device, "custom" | "set">]: Dims } = { tablet: [834, 1194], mobile: [390, 844] }
const gutterX = 48
const gutterY = 40
const typeMs = 250
const notchMin = 40
const notchPx = 100
const notchStep = 10
const stepPx = notchPx / notchStep

const sizeText = ([width, height]: Dims): string => `${width}\u202f×\u202f${height}`

const clampSide = (value: number): number => Math.min(sideMax, Math.max(sideMin, value))

const sideOf = (text: string, last: number, done: boolean): number => {
  if (!/^\d+$/.test(text.trim())) return last
  const value = Number(text)
  return done || value === clampSide(value) ? clampSide(value) : last
}

const sideInput = (label: string): HTMLInputElement => {
  const node = el("input", "")
  node.type = "text"
  node.inputMode = "numeric"
  node.maxLength = 5
  node.autocomplete = "off"
  node.setAttribute("aria-label", label)
  setHint(node, { label, keys: ["↑", "↓"] })
  return node
}

export const mountFull = (ui: HTMLElement, app: App, state: UiState, prefs: FullPrefs, actions: FullActions, signal: AbortSignal): FullView => {
  const root = el("section", "fb-fs fb-panel")
  root.setAttribute("aria-label", "Full screen frame")
  root.inert = true
  root.tabIndex = -1
  const bar = el("div", "fb-fsbar")
  setHintSide(bar, "below")
  const frames = button("fb-ib", icons.side, { label: "Frames", keys: ["["] }, "frames")
  const back = el("button", "fb-back", `${icons.left}<span>Board</span>`)
  back.type = "button"
  nameControl(back, { label: "Back to board", keys: ["Esc"] })
  back.dataset["a"] = "close"
  const title = el("span", "fb-fst")
  setCutHint(title)
  const meta = el("span", "fb-fsm")
  const sides = el("span", "fb-wh")
  const widthInput = sideInput("Width")
  const heightInput = sideInput("Height")
  sides.append(widthInput, el("span", "", "×"), heightInput)
  sides.hidden = true
  const device = el("span", "fb-ms fb-text fb-dev")
  device.setAttribute("role", "group")
  device.setAttribute("aria-label", "Device")
  const deviceButtons = devices.map((value) => {
    const node = el("button", "")
    node.type = "button"
    node.textContent = deviceLabels[value]
    node.dataset["device"] = value
    setHint(node, () => ({ label: value === "custom" ? "Set your own size" : sizeText(sizeOf(value)) }))
    device.append(node)
    return [value, node] as const
  })
  const motion = makeMotionSwitch((mode) => setMotion(mode))
  const open = el("a", "fb-ib", icons.external)
  open.target = "_blank"
  open.rel = "noopener"
  nameControl(open, { label: "Open in new tab" })
  const count = el("span", "fb-cnt")
  const level = el("span", "fb-zv")
  bar.append(
    frames,
    back,
    title,
    meta,
    el("span", "fb-grow"),
    sides,
    device,
    el("i", "fb-sep"),
    button("fb-ib", icons.minus, { label: "Zoom out", keys: ["−"] }, "out"),
    level,
    button("fb-ib", icons.plus, { label: "Zoom in", keys: ["+"] }, "in"),
    button("fb-ib", icons.fit, { label: "Fit", keys: ["Shift", "1"] }, "fit"),
    el("i", "fb-sep"),
    motion.el,
    button("fb-ib", icons.restart, { label: "Restart animations" }, "restart"),
    button("fb-ib", icons.reload, { label: "Reload", keys: ["R"] }, "reload"),
    open,
    el("i", "fb-sep"),
    button("fb-ib", icons.left, { label: "Previous", keys: ["←"] }, "prev"),
    count,
    button("fb-ib", icons.right, { label: "Next", keys: ["→"] }, "next")
  )
  const stage = el("div", "fb-fsb")
  const box = el("div", "fb-fsx")
  const frame = el("div", "fb-fsf")
  const grips = edges.map((edge) => {
    const grip = el("span", `fb-grip fb-grip-${edge}`)
    setHint(grip, { label: "Drag to resize" })
    setHintSide(grip, "right")
    grip.hidden = true
    box.append(grip)
    return [edge, grip] as const
  })
  const tip = el("span", "fb-gripdim")
  tip.hidden = true
  box.prepend(frame)
  stage.append(box)
  root.append(bar, stage, tip)
  ui.append(root)

  let viewer: Viewer | null = null
  let current: string | null = null
  let size: Device = prefs.device
  let custom: Dims | null = prefs.custom
  let typeTimer = 0
  let chosen: Motion | null = prefs.motion
  let mode: Motion = "auto"
  let zoom: number | null = prefs.zoom
  let held: number | null = null

  const list = mountFrameList(
    root,
    app,
    state,
    frames,
    {
      kind: "full",
      chosen: () => new Set(state.full === null ? [] : [state.full.id]),
      pick(id) {
        if (state.full !== null) actions.open(id, state.full.list)
      },
      filter: () => undefined,
      changed(dock) {
        if (dock === "closed" && state.full !== null && !root.contains(document.activeElement)) root.focus({ preventScroll: true })
      }
    },
    signal
  )

  const remember = (): void => actions.save({ device: size, custom, zoom, motion: chosen })

  const sizeOf = (device: Device): Dims => {
    if (device === "custom" && custom !== null) return custom
    if (device === "tablet" || device === "mobile") return deviceSize[device]
    const view = current === null ? null : app.frame(current)
    return view === null ? [1, 1] : [view.width, view.height]
  }

  const dims = (): Dims => sizeOf(size)

  const fitScale = (width: number, height: number): number =>
    Math.min(1, (stage.clientWidth - gutterX) / width, (stage.clientHeight - gutterY) / height)

  const layout = (): void => {
    if (viewer === null) return
    const [width, height] = dims()
    const scale = held ?? zoom ?? fitScale(width, height)
    frame.style.width = `${Math.round(width * scale)}px`
    frame.style.height = `${Math.round(height * scale)}px`
    viewer.resize(width, height)
    meta.textContent = sizeText([width, height])
    meta.hidden = size === "custom"
    sides.hidden = size !== "custom"
    if (document.activeElement !== widthInput) widthInput.value = String(width)
    if (document.activeElement !== heightInput) heightInput.value = String(height)
    level.textContent = `${Math.round(scale * 100)}%`
    for (const [value, node] of deviceButtons) node.setAttribute("aria-pressed", String(value === size))
    for (const [, grip] of grips) grip.hidden = size !== "custom"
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
    remember()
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

  const readSides = (done: boolean): void => {
    window.clearTimeout(typeTimer)
    if (size !== "custom") return
    const [width, height] = dims()
    custom = [sideOf(widthInput.value, width, done), sideOf(heightInput.value, height, done)]
    remember()
    layout()
  }

  const pickDevice = (next: Device): void => {
    if (next === "custom") custom ??= dims()
    size = next
    zoom = null
    remember()
    layout()
    if (next === "custom") widthInput.focus()
  }

  const wheelUnit = (event: WheelEvent): number => (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1)

  const wireSide = (node: HTMLInputElement, at: 0 | 1): void => {
    let before: Dims | null = null
    let rest = 0
    const put = (value: number): void => {
      node.value = String(value)
      readSides(true)
    }
    const nudge = (by: number): void => put(clampSide(sideOf(node.value, dims()[at], true) + by))
    const wheelSteps = (turn: number): number => {
      if (Math.abs(turn) >= notchMin) {
        rest = 0
        return Math.sign(turn) * Math.max(1, Math.round(Math.abs(turn) / notchPx)) * notchStep
      }
      rest = (rest * turn < 0 ? 0 : rest) + turn
      const steps = Math.trunc(rest / stepPx)
      rest -= steps * stepPx
      return steps
    }
    node.addEventListener("focus", () => {
      before = custom
      node.setSelectionRange(node.value.length, node.value.length)
    })
    node.addEventListener("input", () => {
      window.clearTimeout(typeTimer)
      typeTimer = window.setTimeout(() => readSides(false), typeMs)
    })
    node.addEventListener("blur", () => readSides(true))
    node.addEventListener("keydown", (event) => {
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        nudge((event.shiftKey ? 10 : 1) * (event.key === "ArrowUp" ? 1 : -1))
      } else if (event.key === "Enter") root.focus({ preventScroll: true })
      else if (event.key === "Escape") {
        if (before !== null) put(before[at])
        root.focus({ preventScroll: true })
      } else return
      event.preventDefault()
    })
    node.addEventListener(
      "wheel",
      (event) => {
        if (event.ctrlKey || event.metaKey) return
        event.preventDefault()
        const delta = event.shiftKey && event.deltaY === 0 ? event.deltaX : event.deltaY
        const steps = wheelSteps(-delta * wheelUnit(event))
        if (steps !== 0) nudge(steps * (event.shiftKey ? 10 : 1))
      },
      { passive: false }
    )
  }
  wireSide(widthInput, 0)
  wireSide(heightInput, 1)

  const showTip = (grip: HTMLElement): void => {
    tip.textContent = sizeText(dims())
    tip.hidden = false
    const area = root.getBoundingClientRect()
    const seen = stage.getBoundingClientRect()
    const handle = grip.getBoundingClientRect()
    const middle = (Math.max(handle.top, seen.top) + Math.min(handle.bottom, seen.bottom)) / 2 - area.top
    const after = handle.right - area.left + 6
    const left = after + tip.offsetWidth > area.width - 8 ? handle.left - area.left - 6 - tip.offsetWidth : after
    const keptLeft = Math.max(8, Math.min(left, area.width - 8 - tip.offsetWidth))
    const keptTop = Math.max(seen.top - area.top + 8, Math.min(middle - tip.offsetHeight / 2, seen.bottom - area.top - 8 - tip.offsetHeight))
    tip.style.transform = `translate(${Math.round(keptLeft)}px, ${Math.round(keptTop)}px)`
  }

  const wireGrip = (edge: Edge, grip: HTMLElement): void => {
    grip.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || size !== "custom" || viewer === null) return
      event.preventDefault()
      if (sides.contains(document.activeElement)) root.focus({ preventScroll: true })
      const [startWidth, startHeight] = dims()
      const scale = zoom ?? fitScale(startWidth, startHeight)
      const across = stage.scrollWidth <= stage.clientWidth ? 2 : 1
      const down = stage.scrollHeight <= stage.clientHeight ? 2 : 1
      const startX = event.clientX
      const startY = event.clientY
      const drag = new AbortController()
      held = scale
      grip.setPointerCapture(event.pointerId)
      root.classList.add("fb-sizing")
      showTip(grip)
      grip.addEventListener(
        "pointermove",
        (move) => {
          const width = clampSide(Math.round(startWidth + (across * (move.clientX - startX)) / scale))
          const height = edge === "e" ? startHeight : clampSide(Math.round(startHeight + (down * (move.clientY - startY)) / scale))
          custom = [width, height]
          layout()
          showTip(grip)
        },
        { signal: drag.signal }
      )
      const end = (): void => {
        drag.abort()
        held = null
        tip.hidden = true
        root.classList.remove("fb-sizing")
        remember()
        layout()
      }
      grip.addEventListener("pointerup", end, { signal: drag.signal })
      grip.addEventListener("pointercancel", end, { signal: drag.signal })
    }, { signal })
  }
  for (const [edge, grip] of grips) wireGrip(edge, grip)
  signal.addEventListener("abort", () => window.clearTimeout(typeTimer), { once: true })

  const setMotion = (next: Motion): void => {
    chosen = next
    remember()
    mode = next
    viewer?.setMotion(next)
    const view = current === null ? null : app.frame(current)
    motion.show({ mode, usable: view?.controllable ?? false, keyed: true })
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
      list.close()
      return
    }
    const view = app.frame(full.id)
    if (view === null) return state.setFull(null)
    if (current !== full.id) {
      viewer?.close()
      frame.replaceChildren()
      current = full.id
      viewer = app.open(full.id, frame)
      if (chosen !== null && view.settings.motion !== chosen) viewer.setMotion(chosen)
      mode = chosen ?? view.settings.motion
    }
    root.classList.add("fb-on")
    root.inert = false
    title.textContent = frameLabel(view)
    if (view.url === null) open.removeAttribute("href")
    else open.href = view.url
    open.setAttribute("aria-disabled", String(view.url === null))
    const at = full.list.indexOf(full.id)
    count.textContent = `${at + 1} of ${full.list.length}`
    motion.show({ mode: view.controllable ? mode : null, usable: view.controllable, keyed: true })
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
    const match = devices.find((value) => value === picked)
    if (match !== undefined) return pickDevice(match)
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
      const unit = wheelUnit(event)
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
    list,
    step,
    escape() {
      if (list.mode === "closed") close()
      else list.close()
    },
    zoom(factor) {
      if (factor === "fit") zoomTo(null)
      else if (factor === "actual") zoomTo(1)
      else zoomBy(factor)
    },
    toggleMotion() {
      if (current !== null && app.frame(current)?.controllable === true) setMotion(nextMotion(mode))
    },
    reload() {
      viewer?.reload()
    }
  }
}
