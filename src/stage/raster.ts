import type { View } from "../api.ts"
import type { Board, Frame } from "../board/frame.ts"
import { type Camera, type PixelGrid, pixelGrid } from "../camera/camera.ts"
import { type Capturer, type TileRequest, tilePx } from "../capture/capture.ts"
import type { ProbeIndex } from "../capture/probe.ts"
import { TileCache, type TileEntry } from "../tiles/cache.ts"
import { bucketFor, neighborScales, overviewScale, scaleAbove, tileRange, touches, type WorldBox } from "../tiles/grid.ts"
import { TileQueue } from "../tiles/queue.ts"

const zoomSettleMs = 150
const restMs = 3000
const maxWants = 96
const imageScale = 1

interface PixelBox {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

const pixelBox = (grid: PixelGrid, x0: number, y0: number, x1: number, y1: number): PixelBox => {
  const left = grid.at(x0)
  const top = grid.at(y0)
  return { x: grid.ox + left, y: grid.oy + top, width: grid.at(x1) - left, height: grid.at(y1) - top }
}

const frameBox = (grid: PixelGrid, frame: Frame): PixelBox => pixelBox(grid, frame.x, frame.y, frame.x + frame.width, frame.y + frame.height)

const tileEnd = (start: number, pixels: number, scale: number, length: number): number => {
  const end = start + pixels / scale
  return Math.abs(end - length) * scale <= 1 ? length : end
}

export interface RasterOptions {
  readonly memoryMB: number
  readonly capturerOf: (frame: Frame) => Capturer | null
  readonly changed: () => void
}

interface Want {
  readonly request: TileRequest
  readonly distance: number
}

export class RasterStage {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly camera: Camera
  private readonly probes: ProbeIndex
  private readonly options: RasterOptions
  private readonly cache: TileCache
  private readonly queue: TileQueue
  private board: Board
  private frameColor = "#2a2a2a"
  private edgeColor = "transparent"
  private width = 1
  private height = 1
  private dpr = 1
  private settled: number
  private settleTimer: ReturnType<typeof setTimeout> | null = null
  private restTimer: ReturnType<typeof setTimeout> | null = null
  private raf = 0
  private closed = false
  private readonly unwatch: () => void

  constructor(canvas: HTMLCanvasElement, camera: Camera, probes: ProbeIndex, board: Board, options: RasterOptions) {
    const ctx = canvas.getContext("2d")
    if (ctx === null) throw new Error("no 2d context")
    this.canvas = canvas
    this.ctx = ctx
    this.camera = camera
    this.probes = probes
    this.options = options
    this.board = board
    this.cache = new TileCache(options.memoryMB * 1024 * 1024)
    this.settled = bucketFor(camera.view.zoom, this.dpr)
    this.queue = new TileQueue(options.capturerOf, this.cache, () => {
      this.invalidate()
      options.changed()
    })
    this.unwatch = camera.watch((view, zooming) => this.viewChanged(view, zooming))
  }

  get tiles(): number {
    return this.cache.size
  }

  get bytes(): number {
    return this.cache.bytes
  }

  destroy(): void {
    this.closed = true
    this.unwatch()
    if (this.settleTimer !== null) clearTimeout(this.settleTimer)
    if (this.restTimer !== null) clearTimeout(this.restTimer)
    if (this.raf !== 0) cancelAnimationFrame(this.raf)
    this.queue.want([])
    this.cache.clear()
  }

  restyle(): void {
    const style = getComputedStyle(this.canvas)
    const color = style.getPropertyValue("--fb-frame").trim()
    const edge = style.getPropertyValue("--fb-edge").trim()
    if (color !== "") this.frameColor = color
    if (edge !== "") this.edgeColor = edge
    this.invalidate()
  }

  setBoard(board: Board): void {
    for (const frame of this.board.frames) {
      const next = board.byId.get(frame.id)
      const recaptured = next === undefined || next.capture !== frame.capture
      if (!recaptured && next.rev === frame.rev) continue
      this.queue.forget(frame)
      this.probes.forget(frame)
      if (recaptured) this.cache.dropFrame(frame.id)
    }
    this.board = board
    this.invalidate()
  }

  resize(width: number, height: number, dpr: number): void {
    this.width = width
    this.height = height
    this.dpr = dpr
    this.canvas.width = Math.max(1, Math.round(width * dpr))
    this.canvas.height = Math.max(1, Math.round(height * dpr))
    this.canvas.style.width = `${this.canvas.width / dpr}px`
    this.canvas.style.height = `${this.canvas.height / dpr}px`
    this.settled = bucketFor(this.camera.view.zoom, dpr)
    this.invalidate()
  }

  private viewChanged(view: View, zooming: boolean): void {
    const ideal = bucketFor(view.zoom, this.dpr)
    if (zooming) {
      if (ideal > this.settled) this.settled = ideal
      if (this.settleTimer !== null) clearTimeout(this.settleTimer)
      this.settleTimer = setTimeout(() => {
        this.settleTimer = null
        this.settled = bucketFor(this.camera.view.zoom, this.dpr)
        this.invalidate()
      }, zoomSettleMs)
    }
    if (!zooming && this.settleTimer === null) this.settled = ideal
    this.invalidate()
  }

  invalidate(): void {
    if (this.closed || this.raf !== 0) return
    this.raf = requestAnimationFrame(() => {
      this.raf = 0
      this.render()
    })
  }

  private restSoon(): void {
    if (this.restTimer !== null) clearTimeout(this.restTimer)
    this.restTimer = setTimeout(() => {
      if (this.queue.inFlight > 0) return this.restSoon()
      this.restTimer = null
      for (const frame of this.board.frames) this.cache.trim(frame.id, this.scaleOf(frame), overviewScale(frame))
      this.options.changed()
    }, restMs)
  }

  private scaleOf(frame: Frame): number {
    return Math.max(frame.tiling === "image" ? imageScale : this.settled, overviewScale(frame))
  }

  private render(): void {
    const view = this.camera.view
    const grid = pixelGrid(view, this.dpr)
    const ctx = this.ctx
    this.cache.nextTick()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = "medium"
    const box: WorldBox = { x0: view.x, y0: view.y, x1: view.x + this.width / view.zoom, y1: view.y + this.height / view.zoom }
    const cx = (box.x0 + box.x1) / 2
    const cy = (box.y0 + box.y1) / 2
    const overviews: Array<TileRequest> = []
    const visible: Array<Want> = []
    const ring: Array<Want> = []
    const ahead: Array<Want> = []
    const placed: Array<Frame> = []
    for (const frame of this.board.frames) {
      if (!touches(frame, box)) continue
      placed.push(frame)
      const probe = this.probes.result(frame)
      if (frame.tiling === "none" || probe?.kind === "failed") {
        this.drawPlaceholder(frame, grid)
        continue
      }
      const overview = overviewScale(frame)
      const scale = this.scaleOf(frame)
      const base = this.cache.get(frame.id, overview, 0, 0)
      if (probe === undefined) {
        this.drawFrame(frame, scale, overview, base, grid, box, cx, cy, [])
        continue
      }
      if (base === undefined || base.rev !== frame.rev) overviews.push({ frame, scale: overview, col: 0, row: 0 })
      this.drawFrame(frame, scale, overview, base, grid, box, cx, cy, visible)
      const world = tilePx / scale
      const grown = tileRange(frame, scale, { x0: box.x0 - world, y0: box.y0 - world, x1: box.x1 + world, y1: box.y1 + world })
      const inner = tileRange(frame, scale, box)
      if (grown === null || inner === null) continue
      const up = scaleAbove(scale)
      const next = frame.tiling === "image" || up === scale ? null : tileRange(frame, up, box)
      if (next !== null) {
        for (let row = next.r0; row <= next.r1; row++) {
          for (let col = next.c0; col <= next.c1; col++) {
            const entry = this.cache.get(frame.id, up, col, row)
            if (entry === undefined || entry.rev !== frame.rev) ahead.push({ request: { frame, scale: up, col, row }, distance: this.distance(frame, up, col, row, cx, cy) })
          }
        }
      }
      for (let row = grown.r0; row <= grown.r1; row++) {
        for (let col = grown.c0; col <= grown.c1; col++) {
          if (col >= inner.c0 && col <= inner.c1 && row >= inner.r0 && row <= inner.r1) continue
          const entry = this.cache.get(frame.id, scale, col, row)
          if (entry !== undefined && entry.rev === frame.rev) continue
          ring.push({ request: { frame, scale, col, row }, distance: this.distance(frame, scale, col, row, cx, cy) })
        }
      }
    }
    this.drawEdges(placed, grid)
    this.probes.want(placed)
    const later = overviews.length === 0 && visible.length === 0 ? [...ahead, ...ring] : ring
    const byDistance = (a: Want, b: Want): number => a.distance - b.distance
    this.queue.want([...overviews, ...[...visible.sort(byDistance), ...later.sort(byDistance)].map((want) => want.request)].slice(0, maxWants))
    this.restSoon()
  }

  private distance(frame: Frame, scale: number, col: number, row: number, cx: number, cy: number): number {
    const world = tilePx / scale
    return Math.hypot(frame.x + (col + 0.5) * world - cx, frame.y + (row + 0.5) * world - cy)
  }

  private drawFrame(
    frame: Frame,
    scale: number,
    overview: number,
    base: TileEntry | undefined,
    grid: PixelGrid,
    box: WorldBox,
    cx: number,
    cy: number,
    visible: Array<Want>
  ): void {
    const range = tileRange(frame, scale, box)
    if (range === null) return
    const exact: Array<readonly [number, number, TileEntry]> = []
    const gaps: Array<readonly [number, number, TileEntry | undefined]> = []
    for (let row = range.r0; row <= range.r1; row++) {
      for (let col = range.c0; col <= range.c1; col++) {
        const entry = this.cache.get(frame.id, scale, col, row)
        if (entry !== undefined && entry.rev === frame.rev) exact.push([col, row, entry])
        else gaps.push([col, row, entry])
      }
    }
    if (gaps.length > 0) {
      this.drawPlaceholder(frame, grid)
      if (base !== undefined && scale !== overview) this.drawTile(frame, overview, 0, 0, base.bitmap, grid)
      for (const [col, row, stale] of gaps) {
        this.drawFallback(frame, scale, overview, col, row, grid)
        if (stale !== undefined) this.drawTile(frame, scale, col, row, stale.bitmap, grid)
        visible.push({ request: { frame, scale, col, row }, distance: this.distance(frame, scale, col, row, cx, cy) })
      }
    }
    for (const [col, row, entry] of exact) this.drawTile(frame, scale, col, row, entry.bitmap, grid)
  }

  private drawEdges(frames: ReadonlyArray<Frame>, grid: PixelGrid): void {
    const ctx = this.ctx
    ctx.strokeStyle = this.edgeColor
    ctx.lineWidth = 1
    ctx.beginPath()
    for (const frame of frames) {
      const { x, y, width, height } = frameBox(grid, frame)
      ctx.rect(x - 0.5, y - 0.5, width + 1, height + 1)
    }
    ctx.stroke()
  }

  private drawPlaceholder(frame: Frame, grid: PixelGrid): void {
    const { x, y, width, height } = frameBox(grid, frame)
    this.ctx.fillStyle = this.frameColor
    this.ctx.fillRect(x, y, width, height)
  }

  private drawTile(frame: Frame, scale: number, col: number, row: number, bitmap: ImageBitmap, grid: PixelGrid): void {
    const world = tilePx / scale
    const left = col * world
    const top = row * world
    const right = tileEnd(left, bitmap.width, scale, frame.width)
    const bottom = tileEnd(top, bitmap.height, scale, frame.height)
    const { x, y, width, height } = pixelBox(grid, frame.x + left, frame.y + top, frame.x + right, frame.y + bottom)
    this.ctx.drawImage(bitmap, x, y, width, height)
  }

  private drawFallback(frame: Frame, scale: number, overview: number, col: number, row: number, grid: PixelGrid): void {
    const ctx = this.ctx
    const world = tilePx / scale
    const left = col * world
    const top = row * world
    let clipped = false
    for (const other of neighborScales(scale)) {
      if (other <= overview) continue
      const otherWorld = tilePx / other
      const c0 = Math.floor(left / otherWorld)
      const c1 = Math.floor((left + world - 1e-6) / otherWorld)
      const r0 = Math.floor(top / otherWorld)
      const r1 = Math.floor((top + world - 1e-6) / otherWorld)
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const entry = this.cache.get(frame.id, other, c, r)
          if (entry === undefined) continue
          if (!clipped) {
            const { x, y, width, height } = pixelBox(grid, frame.x + left, frame.y + top, frame.x + left + world, frame.y + top + world)
            ctx.save()
            ctx.beginPath()
            ctx.rect(x, y, width, height)
            ctx.clip()
            clipped = true
          }
          this.drawTile(frame, other, c, r, entry.bitmap, grid)
        }
      }
    }
    if (clipped) ctx.restore()
  }
}
