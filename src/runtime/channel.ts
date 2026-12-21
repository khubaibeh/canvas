import { type Command, messageTag, type Report } from "./frameScript.ts"

const parseReport = (value: unknown): Report | null => {
  if (typeof value !== "object" || value === null || !("kind" in value)) return null
  switch (value.kind) {
    case "hello":
    case "press":
      return { kind: value.kind }
    case "ready":
      return "width" in value && "height" in value && typeof value.width === "number" && typeof value.height === "number"
        ? { kind: "ready", width: value.width, height: value.height }
        : null
    case "motion":
      return "moves" in value && typeof value.moves === "boolean" ? { kind: "motion", moves: value.moves } : null
    case "error":
      return "message" in value && typeof value.message === "string" ? { kind: "error", message: value.message } : null
    case "key":
      return "key" in value && typeof value.key === "string" ? { kind: "key", key: value.key } : null
    case "wheel": {
      const number = (key: string): number | null => {
        const field = Reflect.get(value, key)
        return typeof field === "number" && Number.isFinite(field) ? field : null
      }
      const dx = number("dx")
      const dy = number("dy")
      const mode = number("mode")
      const x = number("x")
      const y = number("y")
      if (dx === null || dy === null || mode === null || x === null || y === null) return null
      const flag = (key: string): boolean => Reflect.get(value, key) === true
      return { kind: "wheel", dx, dy, mode, x, y, ctrl: flag("ctrl"), meta: flag("meta"), shift: flag("shift") }
    }
    default:
      return null
  }
}

export class Channel {
  private readonly ports = new Map<MessageEventSource, (report: Report) => void>()
  private readonly listen = (event: MessageEvent): void => {
    if (event.source === null || typeof event.data !== "object" || event.data === null) return
    const port = this.ports.get(event.source)
    if (port === undefined) return
    const report = parseReport(Reflect.get(event.data, messageTag))
    if (report !== null) port(report)
  }

  constructor() {
    window.addEventListener("message", this.listen)
  }

  attach(iframe: HTMLIFrameElement, handler: (report: Report) => void): () => void {
    const win = iframe.contentWindow
    if (win === null) throw new Error("frame channel needs an iframe in the document")
    this.ports.set(win, handler)
    return () => this.ports.delete(win)
  }

  send(iframe: HTMLIFrameElement, command: Command): void {
    iframe.contentWindow?.postMessage({ [messageTag]: command }, "*")
  }

  destroy(): void {
    window.removeEventListener("message", this.listen)
    this.ports.clear()
  }
}
