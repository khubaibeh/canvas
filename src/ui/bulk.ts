import type { App } from "../api.ts"
import { actionOf, button, el } from "./dom.ts"
import { setHintSide } from "./hint.ts"
import { icons } from "./icons.ts"
import { anyControllable, commonMotion, makeMotionSwitch } from "./motion.ts"
import type { UiState } from "./state.ts"

export interface BulkActions {
  selected(): ReadonlyArray<string>
  focus(ids: ReadonlyArray<string>): void
  openFull(id: string, list: ReadonlyArray<string>): void
}

export const mountBulk = (ui: HTMLElement, app: App, state: UiState, actions: BulkActions): void => {
  const bar = el("div", "fb-float fb-bulk fb-panel")
  bar.setAttribute("role", "toolbar")
  bar.setAttribute("aria-label", "Selection")
  setHintSide(bar, "below")
  const count = el("b", "")
  const motion = makeMotionSwitch((mode) => app.setMotion(actions.selected(), mode))
  bar.append(
    count,
    motion.el,
    el("i", "fb-sep"),
    button("fb-ib", icons.reload, { label: "Reload", keys: ["R"] }, "reload"),
    button("fb-ib", icons.fit, { label: "Zoom to selection", keys: ["Shift", "2"] }, "fit"),
    button("fb-ib", icons.full, { label: "Step through in full screen", keys: ["F"] }, "full"),
    el("i", "fb-sep"),
    button("fb-ib", icons.x, { label: "Clear selection", keys: ["Esc"] }, "clear")
  )
  ui.append(bar)

  const paint = (): void => {
    const ids = actions.selected()
    const on = ids.length > 1
    bar.classList.toggle("fb-on", on)
    bar.inert = !on
    if (!on) return
    count.textContent = `${ids.length} selected`
    const views = ids.flatMap((id) => app.frame(id) ?? [])
    motion.show({ mode: commonMotion(views), usable: anyControllable(views), keyed: true })
  }

  bar.addEventListener("click", (event) => {
    const ids = actions.selected()
    const first = ids[0]
    switch (actionOf(event)) {
      case "reload":
        return app.reload(ids)
      case "fit":
        return actions.focus(ids)
      case "full":
        if (first !== undefined) actions.openFull(first, ids)
        return
      case "clear":
        return state.clear()
    }
  })

  state.on("selection", paint)
  app.on("frames", paint)
  app.on("status", paint)
  paint()
}
