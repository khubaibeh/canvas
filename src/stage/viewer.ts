import type { Frame } from "../board/frame.ts"
import type { Channel } from "../runtime/channel.ts"
import type { Command, Report } from "../runtime/frameScript.ts"
import { applyDoc, loadDoc } from "../runtime/load.ts"

export interface ViewerEvents {
  readonly report: (report: Report) => void
  readonly failed: (error: string) => void
}

export class ViewerFrame {
  private readonly container: HTMLElement
  private readonly channel: Channel
  private readonly server: string | null
  private readonly iframe: HTMLIFrameElement
  private readonly detach: () => void
  private readonly observer: ResizeObserver
  private readonly events: ViewerEvents
  private frame: Frame
  private paused: boolean
  private size: { readonly width: number; readonly height: number } | null = null
  private scale = 1
  private load = new AbortController()

  constructor(container: HTMLElement, frame: Frame, paused: boolean, channel: Channel, server: string | null, events: ViewerEvents) {
    this.container = container
    this.channel = channel
    this.server = server
    this.events = events
    this.frame = frame
    this.paused = paused
    this.iframe = document.createElement("iframe")
    this.iframe.className = "fb-viewer-frame"
    this.iframe.title = frame.id
    container.append(this.iframe)
    this.detach = channel.attach(this.iframe, (report) => {
      if (report.kind === "hello") this.channel.send(this.iframe, { kind: this.paused ? "pause" : "play" })
      if (report.kind === "wheel") return this.wheel(report)
      events.report(report)
    })
    this.observer = new ResizeObserver(() => this.fit())
    this.observer.observe(container)
    this.navigate()
  }

  get id(): string {
    return this.frame.id
  }

  update(frame: Frame, paused: boolean): void {
    const reload = frame.rev !== this.frame.rev
    this.frame = frame
    if (paused !== this.paused) {
      this.paused = paused
      this.send({ kind: paused ? "pause" : "play" })
    }
    if (reload) this.navigate()
    this.fit()
  }

  resize(width: number, height: number): void {
    this.size = { width: Math.max(1, width), height: Math.max(1, height) }
    this.fit()
  }

  send(command: Command): void {
    this.channel.send(this.iframe, command)
  }

  close(): void {
    this.load.abort()
    this.observer.disconnect()
    this.detach()
    this.iframe.remove()
  }

  private navigate(): void {
    this.load.abort()
    const controller = new AbortController()
    this.load = controller
    void loadDoc(this.frame, "live", this.server, controller.signal).then(
      (loaded) => {
        if (controller.signal.aborted) return
        if (loaded.kind === "failed") this.events.failed(loaded.error)
        else applyDoc(this.iframe, loaded.doc)
      },
      (error: unknown) => {
        if (!controller.signal.aborted) this.events.failed(`load failed: ${String(error)}`)
      }
    )
  }

  private wheel(report: Extract<Report, { readonly kind: "wheel" }>): void {
    const box = this.iframe.getBoundingClientRect()
    this.container.dispatchEvent(
      new WheelEvent("wheel", {
        deltaX: report.dx,
        deltaY: report.dy,
        deltaMode: report.mode,
        clientX: box.left + report.x * this.scale,
        clientY: box.top + report.y * this.scale,
        ctrlKey: report.ctrl,
        metaKey: report.meta,
        shiftKey: report.shift,
        bubbles: true,
        cancelable: true
      })
    )
  }

  private fit(): void {
    const cw = Math.max(1, this.container.clientWidth)
    const ch = Math.max(1, this.container.clientHeight)
    const width = this.size?.width ?? this.frame.width
    const scale = this.size === null ? Math.min(1, cw / width) : Math.min(cw / width, ch / this.size.height)
    this.scale = scale
    const height = this.size?.height ?? ch / scale
    const style = this.iframe.style
    style.width = `${width}px`
    style.height = `${height}px`
    style.transform = `scale(${scale})`
  }
}
