import type { Frame } from "../board/frame.ts"
import type { Capturer, Probe } from "./capture.ts"

const maxAsks = 4
const askTimeoutMs = 60000

const keyOf = (frame: Frame): string => `${frame.id}|${frame.rev}|${frame.capture}`

export class ProbeIndex {
  private readonly capturerOf: (frame: Frame) => Capturer | null
  private readonly known = new Map<string, Probe>()
  private readonly waiting = new Map<string, Frame>()
  private readonly asked = new Set<string>()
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

  close(): void {
    this.waiting.clear()
  }

  private pump(): void {
    while (this.asked.size < maxAsks) {
      const next = this.waiting.entries().next()
      if (next.done === true) return
      const [key, frame] = next.value
      this.waiting.delete(key)
      const capturer = this.capturerOf(frame)
      if (capturer === null) continue
      this.asked.add(key)
      capturer
        .probe(frame, AbortSignal.timeout(askTimeoutMs))
        .catch((error: unknown): Probe => ({ kind: "failed", error: `capture failed: ${error instanceof Error ? error.message : String(error)}` }))
        .then((probe) => {
          this.asked.delete(key)
          this.known.set(key, probe)
          this.arrived(frame, probe)
          this.pump()
        })
    }
  }
}
