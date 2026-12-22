import type { Frame } from "../board/frame.ts"
import type { Capturer, TileRequest } from "../capture/capture.ts"
import type { TileCache } from "./cache.ts"

interface Job {
  readonly controller: AbortController
  readonly capturer: Capturer
}

const keyOf = (request: TileRequest): string =>
  `${request.frame.id}|${request.frame.rev}|${request.frame.capture}|${request.frame.stale}|${request.scale}|${request.col}|${request.row}`

export class TileQueue {
  private readonly capturerOf: (frame: Frame) => Capturer | null
  private readonly cache: TileCache
  private readonly arrived: () => void
  private readonly running = new Map<string, Job>()
  private readonly failed = new Set<string>()
  private wants: ReadonlyMap<string, TileRequest> = new Map()
  private done = 0

  constructor(capturerOf: (frame: Frame) => Capturer | null, cache: TileCache, arrived: () => void) {
    this.capturerOf = capturerOf
    this.cache = cache
    this.arrived = arrived
  }

  get inFlight(): number {
    return this.running.size
  }

  get captured(): number {
    return this.done
  }

  get failures(): number {
    return this.failed.size
  }

  want(requests: ReadonlyArray<TileRequest>): void {
    this.wants = new Map(requests.map((request) => [keyOf(request), request]))
    for (const [key, job] of this.running) {
      if (this.wants.has(key)) continue
      job.controller.abort()
      this.running.delete(key)
    }
    this.pump()
  }

  forget(frame: Frame): void {
    const prefix = `${frame.id}|${frame.rev}|`
    for (const [key, job] of this.running) {
      if (!key.startsWith(prefix)) continue
      job.controller.abort()
      this.running.delete(key)
    }
    for (const key of this.failed) if (key.startsWith(prefix)) this.failed.delete(key)
    this.capturerOf(frame)?.forget(frame)
  }

  private pump(): void {
    const busy = new Map<Capturer, number>()
    for (const job of this.running.values()) busy.set(job.capturer, (busy.get(job.capturer) ?? 0) + 1)
    for (const [key, request] of this.wants) {
      const capturer = this.capturerOf(request.frame)
      if (capturer === null) continue
      const used = busy.get(capturer) ?? 0
      if (used >= capturer.parallel) continue
      if (this.running.has(key) || this.failed.has(key)) continue
      const cached = this.cache.get(request.frame.id, request.scale, request.col, request.row)
      if (cached !== undefined && cached.rev === request.frame.rev) continue
      busy.set(capturer, used + 1)
      this.start(key, request, capturer)
    }
  }

  private start(key: string, request: TileRequest, capturer: Capturer): void {
    const controller = new AbortController()
    const job = { controller, capturer }
    this.running.set(key, job)
    capturer.tile(request, controller.signal).then(
      (bitmap) => {
        if (this.running.get(key) !== job) {
          bitmap?.close()
          return
        }
        this.running.delete(key)
        if (bitmap === null) {
          this.failed.add(key)
          return this.pump()
        }
        this.done++
        this.cache.put(request.frame.id, request.scale, request.col, request.row, request.frame.rev, bitmap)
        this.arrived()
        this.pump()
      },
      (error: unknown) => {
        if (this.running.get(key) !== job) return
        this.running.delete(key)
        this.failed.add(key)
        console.warn(`tile ${key} failed`, error)
        this.pump()
      }
    )
  }
}
