import type { App, FrameView, Render, Settings } from "../api.ts"
import { button, el } from "./dom.ts"
import { icons } from "./icons.ts"
import { frameLabel } from "./label.ts"
import { anyControllable, commonMotion, makeMotionSwitch } from "./motion.ts"
import type { UiState } from "./state.ts"

export interface InspectorActions {
  selected(): ReadonlyArray<string>
}

const renders: ReadonlyArray<Render> = ["auto", "tiles", "live", "image"]
const keys: ReadonlyArray<keyof Settings> = ["render", "capture", "load", "motion", "still", "reload"]

const pair = (list: HTMLElement, term: string, value: string, tag: string | null): void => {
  const dt = el("dt", "")
  dt.textContent = term
  const dd = el("dd", tag === null ? "fb-wide" : "")
  dd.textContent = value
  dd.title = value
  list.append(dt, dd)
  if (tag === null) return
  const badge = el("span", `fb-src-tag fb-${tag}`)
  badge.textContent = tag
  list.append(badge)
}

const heading = (text: string): HTMLElement => {
  const node = el("h3", "")
  node.textContent = text
  return node
}

export const mountInspector = (ui: HTMLElement, app: App, state: UiState, actions: InspectorActions): void => {
  const panel = el("aside", "fb-insp fb-panel")
  panel.setAttribute("aria-label", "Inspector")
  panel.hidden = true
  const header = el("header", "")
  const title = el("h2", "", "Inspector")
  header.append(title, button("fb-ib", icons.x, "Close inspector (I)", "close"))
  const body = el("div", "fb-body")
  panel.append(header, body)
  ui.append(panel)

  const motion = makeMotionSwitch((mode) => app.setMotion(actions.selected(), mode))
  const render = el("span", "fb-ms fb-text")
  const renderButtons = renders.map((mode) => {
    const node = el("button", "")
    node.type = "button"
    node.textContent = mode.charAt(0).toUpperCase() + mode.slice(1)
    node.setAttribute("aria-pressed", "false")
    node.addEventListener("click", () => app.set(actions.selected(), { render: mode }))
    render.append(node)
    return node
  })
  const reset = el("button", "fb-btn", "Undo runtime changes")
  reset.type = "button"
  reset.addEventListener("click", () => app.reset(actions.selected()))

  const control = (label: string, node: HTMLElement): HTMLElement => {
    const row = el("div", "fb-ctl")
    const text = el("span", "")
    text.textContent = label
    row.append(text, node)
    return row
  }

  const paint = (): void => {
    if (panel.hidden) return
    const views: ReadonlyArray<FrameView> = actions.selected().flatMap((id) => app.frame(id) ?? [])
    const first = views[0]
    if (first === undefined) {
      title.textContent = "Inspector"
      body.replaceChildren(el("p", "fb-msg", "Select a frame to see its settings and where each value comes from."))
      return
    }
    title.textContent = views.length > 1 ? `${views.length} frames` : frameLabel(first)
    const info = el("dl", "")
    pair(info, "ID", first.id, null)
    pair(info, "Size", `${first.width}\u202f×\u202f${first.height}`, null)
    pair(info, "Status", first.status, null)
    pair(info, "Source", first.source, null)
    if (first.url !== null) pair(info, "URL", first.url, null)
    if (first.moves !== null) pair(info, "Moves", first.moves ? "Yes" : "No", null)
    const runtime = el("div", "")
    motion.show({ mode: commonMotion(views), usable: anyControllable(views) })
    const shared = views.every((view) => view.settings.render === first.settings.render) ? first.settings.render : null
    renders.forEach((mode, index) => renderButtons[index]?.setAttribute("aria-pressed", String(mode === shared)))
    reset.disabled = !views.some((view) => keys.some((key) => view.sources[key] === "runtime"))
    runtime.append(heading("Runtime"), control("Motion", motion.el), control("Render", render), reset)
    const settings = el("dl", "")
    for (const key of keys) pair(settings, key.charAt(0).toUpperCase() + key.slice(1), String(first.settings[key]), first.sources[key])
    const frameBox = el("div", "")
    frameBox.append(heading(views.length > 1 ? `Showing ${frameLabel(first)}` : "Frame"), info)
    if (first.error !== null) {
      const error = el("p", "fb-errtext")
      error.textContent = first.error
      frameBox.append(error)
    }
    const settingsBox = el("div", "")
    settingsBox.append(heading("Settings"), settings)
    body.replaceChildren(frameBox, runtime, settingsBox)
  }

  header.addEventListener("click", (event) => {
    const target = event.target
    if (target instanceof Element && target.closest("[data-a='close']") !== null) state.setInspector(false)
  })

  state.on("panels", () => {
    panel.hidden = !state.inspector
    paint()
  })
  state.on("selection", paint)
  app.on("frames", paint)
  app.on("status", paint)
}
