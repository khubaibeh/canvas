import type { Frame } from "../board/frame.ts"
import type { Capturer, Probe } from "./capture.ts"

const keys = new WeakMap<Frame, string>()

const keyOf = (frame: Frame): string => {
  const found = keys.get(frame)
  if (found !== undefined) return found
  const key = `${frame.id}|${frame.rev}|${frame.capture}`
  keys.set(frame, key)
  return key
}

export class ProbeIndex {
  private readonly capturerOf: (frame: Frame) => Capturer | null
  private readonly known = new Map<string, Probe>()
  private readonly waiting = new Map<string, Frame>()
  private readonly asked = new Map<string, Frame>()
  private readonly busy = new Map<Capturer, number>()
  private readonly arrived: (frame: Frame, probe: Probe) => void

  constructor(capturerOf: (frame: Frame) => Capturer | null, arrived: (frame: Frame, probe: Probe) => void) {
    this.capturerOf = capturerOf
    this.arrived = arrived
  }

  result(frame: Frame): Probe | undefined {
    return this.known.get(keyOf(frame))
  }

  pending(frame: Frame): boolean {
    const key = keyOf(frame)
    return this.asked.has(key) || this.waiting.has(key)
  }

  want(frames: Iterable<Frame>): void {
    for (const frame of frames) {
      const key = keyOf(frame)
      if (frame.capture !== "none" && !this.known.has(key) && !this.asked.has(key)) this.waiting.set(key, frame)
    }
    this.pump()
  }

  forget(frame: Frame): void {
    const key = keyOf(frame)
    this.waiting.delete(key)
    this.asked.delete(key)
    this.known.delete(key)
  }

  close(): void {
    this.waiting.clear()
  }

  private pump(): void {
    for (const [key, frame] of this.waiting) {
      const capturer = this.capturerOf(frame)
      const used = capturer === null ? 0 : (this.busy.get(capturer) ?? 0)
      if (capturer !== null && used >= capturer.probes) continue
      this.waiting.delete(key)
      if (capturer === null) continue
      this.busy.set(capturer, used + 1)
      this.asked.set(key, frame)
      capturer
        .probe(frame)
        .catch((error: unknown): Probe => ({ kind: "failed", error: `capture failed: ${error instanceof Error ? error.message : String(error)}` }))
        .then((probe) => {
          this.busy.set(capturer, (this.busy.get(capturer) ?? 1) - 1)
          if (this.asked.get(key) === frame) {
            this.asked.delete(key)
            this.known.set(key, probe)
            this.arrived(frame, probe)
          }
          this.pump()
        })
    }
  }
}
