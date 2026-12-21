import type { App } from "../api.ts"
import { actionOf, button, el } from "./dom.ts"
import { nameControl, setHint, setHintSide } from "./hint.ts"
import { icons } from "./icons.ts"
import { zoomStep } from "./input.ts"
import { anyControllable, commonMotion, makeMotionSwitch } from "./motion.ts"
import type { UiState } from "./state.ts"

export interface HudActions {
  toggleTheme(): void
}

const segment = (label: string, value: string): HTMLElement => {
  const node = el("span", "")
  const strong = el("b", "")
  strong.textContent = value
  node.append(`${label} `, strong)
  return node
}

export interface Hud {
  readonly frames: HTMLButtonElement
}

export const mountHud = (ui: HTMLElement, app: App, state: UiState, actions: HudActions): Hud => {
  const left = el("div", "fb-float fb-hl fb-panel")
  const motion = makeMotionSwitch((mode) => app.setMotion("all", mode))
  const frames = button("fb-ib", icons.side, { label: "Frames", keys: ["["] }, "frames")
  left.append(frames, el("i", "fb-sep"), el("span", "fb-lab", "All frames"), motion.el)

  setHintSide(left, "above")

  const right = el("div", "fb-float fb-hr fb-panel")
  setHintSide(right, "above")
  const stats = el("span", "fb-stats")
  stats.setAttribute("aria-live", "off")
  const level = el("span", "fb-zv")
  const theme = button("fb-ib", icons.moon, { label: "Dark theme", keys: ["T"] }, "theme")
  const inspect = button("fb-ib", icons.inspect, { label: "Open inspector", keys: ["I"] }, "inspect")
  right.append(
    stats,
    el("i", "fb-sep"),
    button("fb-ib", icons.minus, { label: "Zoom out", keys: ["−"] }, "out"),
    level,
    button("fb-ib", icons.plus, { label: "Zoom in", keys: ["+"] }, "in"),
    button("fb-ib", icons.fit, { label: "Fit all", keys: ["Shift", "1"] }, "fit"),
    el("i", "fb-sep"),
    theme,
    inspect
  )
  const bars = el("div", "fb-bars")
  bars.append(left, right)
  ui.append(bars)

  const center = (): { readonly x: number; readonly y: number } => ({ x: app.host.clientWidth / 2, y: app.host.clientHeight / 2 })

  right.addEventListener("click", (event) => {
    const { x, y } = center()
    switch (actionOf(event)) {
      case "inspect":
        return state.setInspector(!state.inspector)
      case "theme":
        return actions.toggleTheme()
      case "fit":
        return app.fit({ animate: true })
      case "out":
        return app.zoomAt(x, y, 1 / zoomStep)
      case "in":
        return app.zoomAt(x, y, zoomStep)
    }
  })

  const paintMotion = (): void => {
    const views = app.frames()
    motion.show({ mode: commonMotion(views), usable: anyControllable(views), keyed: false })
  }

  let shownZoom = ""
  const paintZoom = (): void => {
    const text = `${Math.round(app.view().zoom * 100)}%`
    if (text === shownZoom) return
    shownZoom = text
    level.textContent = text
  }

  let shownStats = ""
  const paintStats = (): void => {
    const s = app.stats()
    const key = `${s.live}/${s.liveMax}/${s.queued}/${s.capture}/${Math.round(s.tileMB)}`
    if (key === shownStats) return
    shownStats = key
    const parts = [segment("Live", `${s.live}/${s.liveMax}`)]
    if (s.queued > 0) parts.push(segment("Waiting", String(s.queued)))
    stats.replaceChildren(...parts)
    setHint(stats, {
      facts: [
        ["Live pages", `${s.live} of ${s.liveMax}`],
        ...(s.queued > 0 ? [["Waiting", String(s.queued)] as const] : []),
        ["Image tiles", `${Math.round(s.tileMB)} of ${Math.round(s.tileMBMax)} MB`],
        ["Capture", s.capture]
      ]
    })
  }

  const paintTheme = (): void => {
    const dark = app.theme() === "dark"
    theme.innerHTML = dark ? icons.sun : icons.moon
    nameControl(theme, { label: dark ? "Light theme" : "Dark theme", keys: ["T"] })
  }

  const paintPanels = (): void => {
    inspect.classList.toggle("fb-on", state.inspector)
    nameControl(inspect, { label: state.inspector ? "Close inspector" : "Open inspector", keys: ["I"] })
  }

  app.on("frames", paintMotion)
  app.on("view", paintZoom)
  app.on("stats", paintStats)
  app.on("theme", paintTheme)
  state.on("panels", paintPanels)
  paintMotion()
  paintZoom()
  paintStats()
  paintTheme()
  paintPanels()
  return { frames }
}
