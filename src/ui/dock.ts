export type DockMode = "closed" | "hover" | "pinned"

export interface DockEvents {
  opening(): void
  changed(mode: DockMode): void
}

export interface Dock {
  readonly mode: DockMode
  pin(): void
  close(): void
  toggle(): void
}

const openMs = 120
const closeMs = 200

export const makeDock = (panel: HTMLElement, toggle: HTMLElement, events: DockEvents, signal: AbortSignal): Dock => {
  let mode: DockMode = "closed"
  let timer = 0

  const stop = (): void => window.clearTimeout(timer)

  const setMode = (next: DockMode): void => {
    stop()
    if (next === mode) return
    if (mode === "closed") events.opening()
    mode = next
    const open = mode !== "closed"
    const focused = document.activeElement
    if (!open && focused instanceof HTMLElement && panel.contains(focused)) focused.blur()
    panel.classList.toggle("fb-open", open)
    toggle.classList.toggle("fb-on", open)
    toggle.setAttribute("aria-expanded", String(open))
    events.changed(mode)
  }

  const later = (next: DockMode, wait: number): void => {
    stop()
    timer = window.setTimeout(() => setMode(next), wait)
  }

  const pin = (): void => setMode("pinned")
  const close = (): void => setMode("closed")
  const flip = (): void => (mode === "pinned" ? close() : pin())

  const enter = (event: PointerEvent): void => {
    if (event.pointerType === "touch") return
    stop()
    if (mode === "closed") later("hover", openMs)
  }
  const leave = (): void => {
    if (mode === "closed") stop()
    else if (mode === "hover") later("closed", closeMs)
  }
  toggle.addEventListener("pointerenter", enter)
  toggle.addEventListener("pointerleave", leave)
  toggle.addEventListener("click", flip)
  panel.addEventListener("pointerenter", stop)
  panel.addEventListener("pointerleave", leave)
  panel.addEventListener("pointerdown", pin, true)
  panel.addEventListener("keydown", pin, true)
  toggle.setAttribute("aria-expanded", "false")
  signal.addEventListener("abort", stop, { once: true })

  return {
    get mode() {
      return mode
    },
    pin,
    close,
    toggle: flip
  }
}
