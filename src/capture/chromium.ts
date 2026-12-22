import type { Frame } from "../board/frame.ts"
import { captureRev } from "../runtime/frameScript.ts"
import type { Capturer, Probe } from "./capture.ts"

interface Ask {
  readonly key: string
  readonly query: string
  readonly resolve: (probe: Probe) => void
  readonly reject: (reason: unknown) => void
}

interface Stream {
  readonly controller: AbortController
  readonly left: Set<string>
}

const maxStreams = 3

const urlOf = (frame: Frame): string => {
  switch (frame.origin.kind) {
    case "design":
      return `/_designs/${frame.origin.file}`
    case "same":
    case "external":
      return frame.origin.url
    case "inline":
      throw new Error("chromium capture cannot load inline html")
  }
}

const queries = new WeakMap<Frame, string>()

const queryOf = (frame: Frame): string => {
  const found = queries.get(frame)
  if (found !== undefined) return found
  const params = new URLSearchParams({
    url: urlOf(frame),
    rev: frame.rev,
    v: captureRev,
    width: String(frame.width),
    height: frame.autoHeight ? "auto" : String(frame.height),
    still: String(frame.still),
    ...(frame.state === null ? {} : { state: frame.state })
  })
  const query = params.toString()
  queries.set(frame, query)
  return query
}

const parseProbe = (body: object): Probe => {
  if ("failed" in body && typeof body.failed === "string") return { kind: "failed", error: body.failed }
  if (!("moves" in body) || typeof body.moves !== "boolean") throw new Error("bad probe reply")
  if (!("height" in body) || typeof body.height !== "number") throw new Error("bad probe reply")
  const error = "error" in body && typeof body.error === "string" ? body.error : null
  const embed = !("embed" in body) || body.embed !== false
  return { kind: "ok", moves: body.moves, height: body.height, error, embed }
}

const parseReply = (line: string): { readonly at: number; readonly probe: Probe } => {
  const body: unknown = JSON.parse(line)
  if (typeof body !== "object" || body === null || !("at" in body) || typeof body.at !== "number") throw new Error("bad probe reply")
  return { at: body.at, probe: parseProbe(body) }
}

const readReplies = async (base: string, asks: ReadonlyArray<Ask>, { controller, left }: Stream): Promise<void> => {
  const response = await fetch(`${base}/_capture/probes`, { method: "POST", body: JSON.stringify(asks.map((ask) => ask.query)), signal: controller.signal })
  if (!response.ok || response.body === null) throw new Error(`chromium probes: ${response.status}`)
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let rest = ""
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    const lines = (rest + decoder.decode(part.value, { stream: true })).split("\n")
    rest = lines.pop() ?? ""
    for (const line of lines) {
      const { at, probe } = parseReply(line)
      const ask = asks[at]
      if (ask === undefined) continue
      left.delete(ask.key)
      ask.resolve(probe)
    }
  }
}

const makeProber = (base: string): Pick<Capturer, "probe" | "forget"> => {
  const streams = new Set<Stream>()
  let waiting: Array<Ask> = []
  let queued = false

  const keyOf = (frame: Frame): string => `${frame.id}|${frame.rev}`

  const flush = (): void => {
    queued = false
    if (waiting.length === 0 || streams.size >= maxStreams) return
    const asks = waiting
    waiting = []
    const stream: Stream = { controller: new AbortController(), left: new Set(asks.map((ask) => ask.key)) }
    streams.add(stream)
    void readReplies(base, asks, stream)
      .then(() => new Error("the capture server stopped"), (error: unknown) => error)
      .then((reason) => {
        for (const ask of asks) ask.reject(reason)
        streams.delete(stream)
        flush()
      })
  }

  return {
    probe: (frame) =>
      new Promise((resolve, reject) => {
        waiting.push({ key: keyOf(frame), query: queryOf(frame), resolve, reject })
        if (queued) return
        queued = true
        queueMicrotask(flush)
      }),
    forget(frame) {
      const key = keyOf(frame)
      for (const ask of waiting) if (ask.key === key) ask.reject(new DOMException(`probe: ${frame.id} was forgotten`, "AbortError"))
      waiting = waiting.filter((ask) => ask.key !== key)
      for (const { controller, left } of streams) if (left.delete(key) && left.size === 0) controller.abort()
    }
  }
}

export const makeChromiumCapturer = (base: string): Capturer => ({
  parallel: 8,
  probes: Infinity,
  async tile({ frame, scale, col, row }, signal) {
    const response = await fetch(`${base}/_capture/tile?${queryOf(frame)}&scale=${scale}&col=${col}&row=${row}${frame.stale ? "&cached=1" : ""}`, { signal })
    if (response.status === 204) return null
    if (!response.ok) throw new Error(`chromium tile ${urlOf(frame)} ${scale}/${col}/${row}: ${response.status}`)
    return createImageBitmap(await response.blob())
  },
  ...makeProber(base),
  close() {}
})
