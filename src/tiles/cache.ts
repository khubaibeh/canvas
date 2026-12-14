import type { FrameId } from "../board/frame.ts"

export interface TileEntry {
  readonly rev: string
  readonly bitmap: ImageBitmap
  used: number
}

const keyOf = (id: FrameId, scale: number, col: number, row: number): string => `${id}|${scale}|${col}|${row}`

const bytesOf = (bitmap: ImageBitmap): number => bitmap.width * bitmap.height * 4

export class TileCache {
  private readonly entries = new Map<string, TileEntry>()
  private readonly budget: number
  private tick = 0
  private total = 0

  constructor(budget: number) {
    this.budget = budget
  }

  get bytes(): number {
    return this.total
  }

  get size(): number {
    return this.entries.size
  }

  nextTick(): void {
    this.tick++
  }

  get(id: FrameId, scale: number, col: number, row: number): TileEntry | undefined {
    const entry = this.entries.get(keyOf(id, scale, col, row))
    if (entry !== undefined) entry.used = this.tick
    return entry
  }

  put(id: FrameId, scale: number, col: number, row: number, rev: string, bitmap: ImageBitmap): void {
    const key = keyOf(id, scale, col, row)
    this.remove(key)
    this.entries.set(key, { rev, bitmap, used: this.tick })
    this.total += bytesOf(bitmap)
    this.evict()
  }

  dropFrame(id: FrameId): void {
    const prefix = `${id}|`
    for (const key of [...this.entries.keys()]) if (key.startsWith(prefix)) this.remove(key)
  }

  clear(): void {
    for (const key of [...this.entries.keys()]) this.remove(key)
  }

  private remove(key: string): void {
    const entry = this.entries.get(key)
    if (entry === undefined) return
    this.entries.delete(key)
    this.total -= bytesOf(entry.bitmap)
    entry.bitmap.close()
  }

  private evict(): void {
    while (this.total > this.budget) {
      let oldest: string | null = null
      let used = this.tick
      for (const [key, entry] of this.entries) {
        if (entry.used < used) {
          used = entry.used
          oldest = key
        }
      }
      if (oldest === null) return
      this.remove(oldest)
    }
  }
}
