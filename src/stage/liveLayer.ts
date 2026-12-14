import type { View } from "../api.ts"
import type { Frame, FrameId } from "../board/frame.ts"
import { type Camera, pixelGrid } from "../camera/camera.ts"
import type { Channel } from "../runtime/channel.ts"
import type { Command, Report } from "../runtime/frameScript.ts"
import { applyDoc, type FrameDoc, loadDoc } from "../runtime/load.ts"

const idleMs = 150

export interface LiveWant {
  readonly frame: Frame
  readonly paused: boolean
}

export interface LiveEvents {
  readonly report: (id: FrameId, report: Report) => void
  readonly failed: (id: FrameId, error: string) => void
  readonly changed: () => void
  readonly idle: () => void
}

interface Shown {
  frame: Frame
  paused: boolean
  loaded: boolean
  load: AbortController
  doc: FrameDoc | null
  loads: number
  readonly iframe: HTMLIFrameElement
  readonly detach: () => void
}

export class LiveLayer {
  private readonly root: HTMLElement
  private readonly camera: Camera
  private readonly channel: Channel
  private readonly server: string | null
  private readonly events: LiveEvents
  private readonly shown = new Map<FrameId, Shown>()
  private readonly unwatch: () => void
  private moving: ReturnType<typeof setTimeout> | null = null
  private interactive: FrameId | null = null

  constructor(root: HTMLElement, camera: Camera, channel: Channel, server: string | null, events: LiveEvents) {
    this.root = root
    this.camera = camera
    this.channel = channel
    this.server = server
    this.events = events
    this.unwatch = camera.watch((view) => this.moved(view))
  }

  get count(): number {
    return this.shown.size
  }

  status(id: FrameId): "loading" | "live" | null {
    const shown = this.shown.get(id)
    return shown === undefined ? null : shown.loaded ? "live" : "loading"
  }

  show(wants: ReadonlyArray<LiveWant>): void {
    if (this.moving !== null) return
    const keep = new Map(wants.map((want) => [want.frame.id, want]))
    for (const id of [...this.shown.keys()]) if (!keep.has(id)) this.drop(id)
    for (const want of wants) {
      const shown = this.shown.get(want.frame.id)
      if (shown === undefined) this.add(want)
      else this.update(shown, want)
    }
    this.place(this.camera.view)
    this.events.changed()
  }

  setInteractive(id: FrameId | null): void {
    const left = this.interactive
    this.interactive = id
    for (const [key, { iframe }] of this.shown) this.mark(key, iframe)
    const away = left === null || left === id ? undefined : this.shown.get(left)
    if (away?.doc != null && away.loads > 1) this.open(away, away.doc)
  }

  private open(shown: Shown, doc: FrameDoc): void {
    shown.loads = 0
    applyDoc(shown.iframe, doc)
  }

  private mark(id: FrameId, iframe: HTMLIFrameElement): void {
    const on = id === this.interactive
    iframe.style.pointerEvents = on ? "auto" : ""
    iframe.tabIndex = on ? 0 : -1
    if (on) iframe.removeAttribute("aria-hidden")
    else {
      iframe.setAttribute("aria-hidden", "true")
      if (document.activeElement === iframe) iframe.blur()
    }
  }

  send(id: FrameId, command: Command): void {
    const shown = this.shown.get(id)
    if (shown !== undefined) this.channel.send(shown.iframe, command)
  }

  destroy(): void {
    this.unwatch()
    if (this.moving !== null) clearTimeout(this.moving)
    for (const id of [...this.shown.keys()]) this.drop(id)
  }

  private add(want: LiveWant): void {
    const iframe = document.createElement("iframe")
    iframe.className = "fb-live-frame"
    iframe.tabIndex = -1
    iframe.setAttribute("aria-hidden", "true")
    this.root.append(iframe)
    const id = want.frame.id
    const shown: Shown = {
      frame: want.frame,
      paused: want.paused,
      loaded: false,
      load: new AbortController(),
      doc: null,
      loads: 0,
      iframe,
      detach: this.channel.attach(iframe, (report) => {
        if (report.kind === "hello") this.channel.send(iframe, { kind: shown.paused ? "pause" : "play" })
        this.events.report(id, report)
      })
    }
    iframe.addEventListener("load", () => {
      if (iframe.src === "" && !iframe.hasAttribute("srcdoc")) return
      shown.loads += 1
      shown.loaded = true
      iframe.classList.add("ready")
      this.events.changed()
    })
    this.shown.set(id, shown)
    this.mark(id, iframe)
    this.navigate(shown)
  }

  private update(shown: Shown, want: LiveWant): void {
    const reload = shown.frame.rev !== want.frame.rev
    shown.frame = want.frame
    if (shown.paused !== want.paused) {
      shown.paused = want.paused
      this.channel.send(shown.iframe, { kind: want.paused ? "pause" : "play" })
    }
    if (reload) this.navigate(shown)
  }

  private navigate(shown: Shown): void {
    shown.load.abort()
    const controller = new AbortController()
    shown.load = controller
    shown.loaded = false
    shown.iframe.classList.remove("ready")
    const frame = shown.frame
    void loadDoc(frame, "live", this.server, controller.signal).then(
      (loaded) => {
        if (controller.signal.aborted) return
        if (loaded.kind === "failed") return this.events.failed(frame.id, loaded.error)
        shown.doc = loaded.doc
        this.open(shown, loaded.doc)
      },
      (error: unknown) => {
        if (!controller.signal.aborted) this.events.failed(frame.id, `load failed: ${String(error)}`)
      }
    )
  }

  private drop(id: FrameId): void {
    const shown = this.shown.get(id)
    if (shown === undefined) return
    shown.load.abort()
    shown.detach()
    shown.iframe.remove()
    this.shown.delete(id)
  }

  private moved(view: View): void {
    this.place(view)
    if (this.moving !== null) clearTimeout(this.moving)
    this.moving = setTimeout(() => {
      this.moving = null
      this.events.idle()
    }, idleMs)
  }

  private place(view: View): void {
    const dpr = window.devicePixelRatio
    const { ox, oy, at } = pixelGrid(view, dpr)
    for (const { frame, iframe } of this.shown.values()) {
      iframe.style.width = `${frame.width}px`
      iframe.style.height = `${frame.height}px`
      const left = at(frame.x)
      const top = at(frame.y)
      const width = (at(frame.x + frame.width) - left) / dpr
      const height = (at(frame.y + frame.height) - top) / dpr
      iframe.style.transform = `translate(${(ox + left) / dpr}px, ${(oy + top) / dpr}px) scale(${width / frame.width}, ${height / frame.height})`
    }
  }
}
