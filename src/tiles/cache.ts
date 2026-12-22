import type { FrameId } from "../board/frame.ts"

export interface TileEntry {
  readonly rev: string
  readonly bitmap: ImageBitmap
  used: number
}

type Level = Map<number, TileEntry>

const maxCols = 1 << 14

const spotOf = (col: number, row: number): number => row * maxCols + col

const bytesOf = (bitmap: ImageBitmap): number => bitmap.width * bitmap.height * 4

export class TileCache {
  private readonly frames = new Map<FrameId, Map<number, Level>>()
  private readonly budget: number
  private tick = 0
  private total = 0
  private count = 0

  constructor(budget: number) {
    this.budget = budget
  }

  get bytes(): number {
    return this.total
  }

  get size(): number {
    return this.count
  }

  nextTick(): void {
    this.tick++
  }

  get(id: FrameId, scale: number, col: number, row: number): TileEntry | undefined {
    const entry = this.frames.get(id)?.get(scale)?.get(spotOf(col, row))
    if (entry !== undefined) entry.used = this.tick
    return entry
  }

  put(id: FrameId, scale: number, col: number, row: number, rev: string, bitmap: ImageBitmap): void {
    const levels = this.frames.get(id) ?? new Map<number, Level>()
    const level: Level = levels.get(scale) ?? new Map()
    const spot = spotOf(col, row)
    this.remove(level, spot)
    this.frames.set(id, levels)
    levels.set(scale, level)
    level.set(spot, { rev, bitmap, used: this.tick })
    this.count++
    this.total += bytesOf(bitmap)
    this.evict()
  }

  dropFrame(id: FrameId): void {
    for (const level of this.frames.get(id)?.values() ?? []) for (const spot of [...level.keys()]) this.remove(level, spot)
    this.frames.delete(id)
  }

  trim(id: FrameId, shown: number, overview: number): void {
    const levels = this.frames.get(id)
    if (levels === undefined) return
    for (const [scale, level] of levels) {
      if (scale === overview) continue
      for (const [spot, entry] of level) if (scale !== shown || entry.used !== this.tick) this.remove(level, spot)
      if (level.size === 0) levels.delete(scale)
    }
  }

  clear(): void {
    for (const id of [...this.frames.keys()]) this.dropFrame(id)
  }

  private remove(level: Level, spot: number): void {
    const entry = level.get(spot)
    if (entry === undefined) return
    level.delete(spot)
    this.count--
    this.total -= bytesOf(entry.bitmap)
    entry.bitmap.close()
  }

  private evict(): void {
    while (this.total > this.budget) {
      let oldest: { readonly level: Level; readonly spot: number } | null = null
      let used = this.tick
      for (const levels of this.frames.values()) {
        for (const level of levels.values()) {
          for (const [spot, entry] of level) {
            if (entry.used >= used) continue
            used = entry.used
            oldest = { level, spot }
          }
        }
      }
      if (oldest === null) return
      this.remove(oldest.level, oldest.spot)
    }
  }
}
