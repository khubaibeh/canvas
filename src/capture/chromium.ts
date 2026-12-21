import type { Frame } from "../board/frame.ts"
import { captureRev } from "../runtime/frameScript.ts"
import type { Capturer, Probe } from "./capture.ts"

interface Ask {
  readonly query: string
  readonly resolve: (probe: Probe) => void
  readonly reject: (reason: unknown) => void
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

const readReplies = async (base: string, asks: ReadonlyArray<Ask>): Promise<void> => {
  const response = await fetch(`${base}/_capture/probes`, { method: "POST", body: JSON.stringify(asks.map((ask) => ask.query)) })
  if (!response.ok || response.body === null) throw new Error(`chromium probes: ${response.status}`)
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let rest = ""
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    const lines = (rest + decoder.decode(part.value, { stream: true })).split("\n")
    rest = lines.pop() ?? ""
    for (const line of lines) {
      const { at, probe } = parseReply(line)
      asks[at]?.resolve(probe)
    }
  }
}

const makeProber = (base: string): Capturer["probe"] => {
  let waiting: Array<Ask> = []
  let streams = 0
  let queued = false

  const flush = (): void => {
    queued = false
    if (waiting.length === 0 || streams >= maxStreams) return
    const asks = waiting
    waiting = []
    streams += 1
    void readReplies(base, asks)
      .then(() => new Error("the capture server stopped"), (error: unknown) => error)
      .then((reason) => {
        for (const ask of asks) ask.reject(reason)
        streams -= 1
        flush()
      })
  }

  return (frame) =>
    new Promise((resolve, reject) => {
      waiting.push({ query: queryOf(frame), resolve, reject })
      if (queued) return
      queued = true
      queueMicrotask(flush)
    })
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
  probe: makeProber(base),
  forget() {},
  close() {}
})
