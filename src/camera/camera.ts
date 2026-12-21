import type { Insets, Rect, View } from "../api.ts"

const minZoom = 1 / 64
const maxZoom = 8

const flyMs = 350

const clampZoom = (zoom: number): number => Math.min(maxZoom, Math.max(minZoom, zoom))

export const zoomAt = (view: View, next: number, sx: number, sy: number): View => {
  const zoom = clampZoom(next)
  const wx = view.x + sx / view.zoom
  const wy = view.y + sy / view.zoom
  return { x: wx - sx / zoom, y: wy - sy / zoom, zoom }
}

export const panBy = (view: View, dx: number, dy: number): View => ({
  x: view.x - dx / view.zoom,
  y: view.y - dy / view.zoom,
  zoom: view.zoom
})

export const fitRect = (rect: Rect, width: number, height: number, insets: Insets, pad: number, top: number, most: number): View => {
  const freeW = Math.max(1, width - insets.left - insets.right - pad * 2)
  const freeH = Math.max(1, height - insets.top - insets.bottom - pad * 2 - top)
  const zoom = clampZoom(Math.min(freeW / Math.max(1, rect.width), freeH / Math.max(1, rect.height), most))
  const cx = insets.left + pad + freeW / 2
  const cy = insets.top + pad + top + freeH / 2
  return { x: rect.x + rect.width / 2 - cx / zoom, y: rect.y + rect.height / 2 - cy / zoom, zoom }
}

export const toWorld = (view: View, sx: number, sy: number): { readonly x: number; readonly y: number } => ({
  x: view.x + sx / view.zoom,
  y: view.y + sy / view.zoom
})

export const toScreen = (view: View, x: number, y: number): { readonly x: number; readonly y: number } => ({
  x: (x - view.x) * view.zoom,
  y: (y - view.y) * view.zoom
})

export interface PixelGrid {
  readonly ox: number
  readonly oy: number
  readonly at: (world: number) => number
}

export const pixelGrid = (view: View, dpr: number): PixelGrid => {
  const k = view.zoom * dpr
  return { ox: Math.round(-view.x * k), oy: Math.round(-view.y * k), at: (world) => Math.round(world * k) }
}

const ease = (t: number): number => 1 - Math.pow(1 - t, 3)

const blend = (from: View, to: View, t: number, width: number, height: number): View => {
  const e = ease(t)
  const zoom = Math.exp(Math.log(from.zoom) + (Math.log(to.zoom) - Math.log(from.zoom)) * e)
  const cx = from.x + width / 2 / from.zoom + (to.x + width / 2 / to.zoom - from.x - width / 2 / from.zoom) * e
  const cy = from.y + height / 2 / from.zoom + (to.y + height / 2 / to.zoom - from.y - height / 2 / from.zoom) * e
  return { x: cx - width / 2 / zoom, y: cy - height / 2 / zoom, zoom }
}

export class Camera {
  private current: View
  private flight = 0
  private width = 1
  private height = 1
  private readonly listeners = new Set<(view: View, zooming: boolean) => void>()

  constructor(view: View) {
    this.current = view
  }

  get view(): View {
    return this.current
  }

  resize(width: number, height: number): void {
    this.width = width
    this.height = height
  }

  set(view: View): void {
    this.land()
    this.emit({ x: view.x, y: view.y, zoom: clampZoom(view.zoom) })
  }

  fly(to: View, animate: boolean): void {
    this.land()
    if (!animate) return this.emit(to)
    const from = this.current
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / flyMs)
      this.flight = t < 1 ? requestAnimationFrame(step) : 0
      this.emit(t < 1 ? blend(from, to, t, this.width, this.height) : to)
    }
    this.flight = requestAnimationFrame(step)
  }

  watch(listener: (view: View, zooming: boolean) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private land(): void {
    if (this.flight === 0) return
    cancelAnimationFrame(this.flight)
    this.flight = 0
  }

  private emit(view: View): void {
    const zooming = view.zoom !== this.current.zoom
    this.current = view
    for (const listener of this.listeners) listener(view, zooming)
  }
}
