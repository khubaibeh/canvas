import type { App } from "../api.ts"
import type { Chrome } from "./chrome.ts"
import { isTyping, watchSize } from "./dom.ts"
import type { Pick, UiState } from "./state.ts"

export interface InputActions {
  interact(id: string): void
  focusSection(id: string, pick: Pick): void
}

type Drag =
  | { readonly kind: "press"; readonly x: number; readonly y: number; readonly target: Element | null; readonly pick: Pick; readonly touch: boolean; readonly box: boolean }
  | { readonly kind: "pan"; x: number; y: number }
  | { readonly kind: "box"; readonly x: number; readonly y: number; readonly base: ReadonlySet<string> }
  | { readonly kind: "pinch"; x: number; y: number; distance: number }

const dragSlop = 4
const blocked = "button, a, input, textarea, select, label, .fb-panel"

export const zoomStep = Math.SQRT2

export const zoomFactor = (dy: number): number => Math.pow(2, -dy / (Math.abs(dy) >= 50 ? 400 : 100))

const pickOf = (event: MouseEvent): Pick => (event.shiftKey || event.metaKey || event.ctrlKey ? "toggle" : "replace")

const elementOf = (target: EventTarget | null): Element | null => (target instanceof Element ? target : null)

export const attachInput = (app: App, state: UiState, chrome: Chrome, actions: InputActions, signal: AbortSignal): void => {
  const host = app.host
  const points = new Map<number, { x: number; y: number }>()
  let box = host.getBoundingClientRect()
  let drag: Drag | null = null
  let space = false
  const touchAction = host.style.touchAction
  host.style.touchAction = "none"
  signal.addEventListener(
    "abort",
    () => {
      host.style.touchAction = touchAction
      host.classList.remove("fb-panning")
    },
    { once: true }
  )

  const readBox = (): void => {
    box = host.getBoundingClientRect()
  }
  watchSize(host, signal, readBox)
  window.addEventListener("resize", readBox, { signal })

  const local = (event: MouseEvent): { readonly x: number; readonly y: number } => ({ x: event.clientX - box.left, y: event.clientY - box.top })

  const frameOf = (target: Element | null, x: number, y: number): string | null => {
    const tagged = target?.closest<HTMLElement>("[data-frame]")?.dataset["frame"]
    return tagged ?? app.frameAt(x, y)
  }

  const pinchOf = (): { readonly x: number; readonly y: number; readonly distance: number } => {
    const [a, b] = [...points.values()]
    if (a === undefined || b === undefined) return { x: 0, y: 0, distance: 1 }
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }
  }

  const startPan = (x: number, y: number): void => {
    drag = { kind: "pan", x, y }
    chrome.hideShell()
    host.classList.add("fb-panning")
  }

  const placeMarquee = (x0: number, y0: number, x1: number, y1: number): void => {
    const left = Math.min(x0, x1)
    const top = Math.min(y0, y1)
    const node = chrome.marquee
    node.hidden = false
    node.style.transform = `translate(${left}px,${top}px)`
    node.style.width = `${Math.abs(x1 - x0)}px`
    node.style.height = `${Math.abs(y1 - y0)}px`
    const a = app.toWorld(left, top)
    const b = app.toWorld(left + Math.abs(x1 - x0), top + Math.abs(y1 - y0))
    const hits = app
      .frames()
      .filter(({ rect }) => rect.x < b.x && rect.x + rect.width > a.x && rect.y < b.y && rect.y + rect.height > a.y)
      .map((frame) => frame.id)
    if (drag?.kind === "box") state.setSelection(new Set([...drag.base, ...hits]))
  }

  const tap = (press: Extract<Drag, { kind: "press" }>, x: number, y: number): void => {
    const section = press.target?.closest<HTMLElement>("[data-section]")?.dataset["section"]
    if (section !== undefined) return actions.focusSection(section, press.pick === "toggle" ? "add" : "replace")
    const id = frameOf(press.target, x, y)
    if (id === null) {
      if (press.pick === "replace") state.clear()
      return
    }
    if (press.touch && press.target?.closest(".fb-strip, .fb-head") != null) chrome.toggleShell(id)
    state.select([id], press.pick)
  }

  const finish = (): void => {
    if (drag?.kind === "box") chrome.marquee.hidden = true
    drag = null
    host.classList.remove("fb-panning")
  }

  host.addEventListener("pointerdown", (event) => {
    const target = elementOf(event.target)
    if (target?.closest(".fb-head, .fb-strip") == null && target?.closest(".fb-panel") == null) app.interact(null)
    if (target?.closest(blocked) != null || state.full !== null) return
    if (event.button !== 0 && event.button !== 1) return
    const { x, y } = local(event)
    points.set(event.pointerId, { x, y })
    if (points.size === 2) {
      const pinch = pinchOf()
      drag = { kind: "pinch", ...pinch }
      chrome.hideShell()
      return
    }
    if (points.size > 2) return
    if (event.button === 1 || space) {
      event.preventDefault()
      host.setPointerCapture(event.pointerId)
      return startPan(x, y)
    }
    const empty = target?.closest("[data-frame], [data-section]") == null && app.frameAt(x, y) === null
    drag = { kind: "press", x, y, target, pick: pickOf(event), touch: event.pointerType === "touch", box: event.shiftKey && empty }
  }, { signal })

  host.addEventListener("pointermove", (event) => {
    if (drag === null) return
    const { x, y } = local(event)
    if (points.has(event.pointerId)) points.set(event.pointerId, { x, y })
    if (drag.kind === "pinch") {
      const next = pinchOf()
      app.zoomAt(drag.x, drag.y, next.distance / drag.distance)
      app.panBy(next.x - drag.x, next.y - drag.y)
      drag.x = next.x
      drag.y = next.y
      drag.distance = next.distance
      return
    }
    if (drag.kind === "press") {
      if (Math.hypot(x - drag.x, y - drag.y) < dragSlop) return
      host.setPointerCapture(event.pointerId)
      if (drag.box) {
        drag = { kind: "box", x: drag.x, y: drag.y, base: state.selection }
        chrome.hideShell()
      } else {
        const from = drag
        startPan(from.x, from.y)
      }
    }
    if (drag.kind === "box") return placeMarquee(drag.x, drag.y, x, y)
    if (drag.kind === "pan") {
      app.panBy(x - drag.x, y - drag.y)
      drag.x = x
      drag.y = y
    }
  }, { signal })

  const release = (event: PointerEvent): void => {
    points.delete(event.pointerId)
    if (drag === null) return
    if (drag.kind === "pinch") {
      if (points.size === 0) finish()
      return
    }
    if (drag.kind === "press" && event.type === "pointerup") {
      const { x, y } = local(event)
      tap(drag, x, y)
    }
    finish()
  }
  window.addEventListener("pointerup", release, { signal })
  window.addEventListener("pointercancel", release, { signal })

  host.addEventListener("dblclick", (event) => {
    const target = elementOf(event.target)
    if (target?.closest(blocked) != null || target?.closest("[data-section]") != null || state.full !== null) return
    const { x, y } = local(event)
    const id = frameOf(target, x, y)
    if (id !== null) actions.interact(id)
  }, { signal })

  host.addEventListener(
    "wheel",
    (event) => {
      const zooming = event.ctrlKey || event.metaKey
      if (elementOf(event.target)?.closest(".fb-panel") != null || state.full !== null) {
        if (zooming) event.preventDefault()
        return
      }
      event.preventDefault()
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? box.height : 1
      const dx = event.deltaX * unit
      const dy = event.deltaY * unit
      const { x, y } = local(event)
      if (zooming) app.zoomAt(x, y, zoomFactor(dy))
      else if (event.shiftKey && dx === 0) app.panBy(-dy, 0)
      else app.panBy(-dx, -dy)
    },
    { passive: false, signal }
  )

  window.addEventListener("keydown", (event) => {
    if (event.key === " " && !isTyping(event.target)) space = true
  }, { signal })
  window.addEventListener("keyup", (event) => {
    if (event.key === " ") space = false
  }, { signal })
  window.addEventListener("blur", () => {
    space = false
  }, { signal })
}
