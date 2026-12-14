import type { App } from "../api.ts"
import { actionOf, button, el } from "./dom.ts"
import { icons } from "./icons.ts"
import { anyControllable, commonMotion, makeMotionSwitch } from "./motion.ts"
import type { UiState } from "./state.ts"

const zoomStep = 1.25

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

export const mountHud = (ui: HTMLElement, app: App, state: UiState, actions: HudActions): void => {
  const left = el("div", "fb-float fb-hl fb-panel")
  const motion = makeMotionSwitch((mode) => app.setMotion("all", mode))
  const side = button("fb-ib", icons.side, "Sidebar ([)", "side")
  side.addEventListener("click", () => state.setSide(!state.side))
  left.append(side, el("i", "fb-sep"), el("span", "fb-lab", "All frames"), motion.el)

  const right = el("div", "fb-float fb-hr fb-panel")
  const stats = el("span", "fb-stats")
  stats.setAttribute("aria-live", "off")
  const level = el("span", "fb-zv")
  const theme = button("fb-ib", icons.moon, "Theme (T)", "theme")
  const inspect = button("fb-ib", icons.inspect, "Inspector (I)", "inspect")
  right.append(
    stats,
    el("i", "fb-sep"),
    button("fb-ib", icons.minus, "Zoom out (-)", "out"),
    level,
    button("fb-ib", icons.plus, "Zoom in (+)", "in"),
    button("fb-ib", icons.fit, "Fit all (Shift+1)", "fit"),
    el("i", "fb-sep"),
    theme,
    inspect
  )
  ui.append(left, right)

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
    motion.show({ mode: commonMotion(views), usable: anyControllable(views) })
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
    stats.title = `Capture: ${s.capture}. Tiles: ${Math.round(s.tileMB)} of ${Math.round(s.tileMBMax)} MB.`
  }

  const paintTheme = (): void => {
    const dark = app.theme() === "dark"
    theme.innerHTML = dark ? icons.sun : icons.moon
    const label = dark ? "Light theme (T)" : "Dark theme (T)"
    theme.title = label
    theme.setAttribute("aria-label", label)
  }

  const paintPanels = (): void => {
    inspect.classList.toggle("fb-on", state.inspector)
    inspect.setAttribute("aria-pressed", String(state.inspector))
    side.classList.toggle("fb-on", state.side)
    side.setAttribute("aria-pressed", String(state.side))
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
}
