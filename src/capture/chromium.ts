import type { Frame } from "../board/frame.ts"
import { captureRev } from "../runtime/frameScript.ts"
import type { Capturer, Probe } from "./capture.ts"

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

const frameQuery = (frame: Frame): Record<string, string> => ({
  url: urlOf(frame),
  rev: frame.rev,
  v: captureRev,
  width: String(frame.width),
  height: frame.autoHeight ? "auto" : String(frame.height),
  still: String(frame.still),
  ...(frame.state === null ? {} : { state: frame.state })
})

const parseProbe = (body: unknown): Probe => {
  if (typeof body !== "object" || body === null) throw new Error("bad probe reply")
  if ("failed" in body && typeof body.failed === "string") return { kind: "failed", error: body.failed }
  if (!("moves" in body) || typeof body.moves !== "boolean") throw new Error("bad probe reply")
  if (!("height" in body) || typeof body.height !== "number") throw new Error("bad probe reply")
  const error = "error" in body && typeof body.error === "string" ? body.error : null
  const embed = !("embed" in body) || body.embed !== false
  return { kind: "ok", moves: body.moves, height: body.height, error, embed }
}

export const makeChromiumCapturer = (base: string): Capturer => ({
  parallel: 4,
  async tile({ frame, scale, col, row }, signal) {
    const query = new URLSearchParams({ ...frameQuery(frame), scale: String(scale), col: String(col), row: String(row), ...(frame.stale ? { cached: "1" } : {}) })
    const response = await fetch(`${base}/_capture/tile?${query}`, { signal })
    if (response.status === 204) return null
    if (!response.ok) throw new Error(`chromium tile ${urlOf(frame)} ${scale}/${col}/${row}: ${response.status}`)
    return createImageBitmap(await response.blob())
  },
  async probe(frame, signal) {
    const response = await fetch(`${base}/_capture/probe?${new URLSearchParams(frameQuery(frame))}`, { signal })
    if (!response.ok) throw new Error(`chromium probe ${urlOf(frame)}: ${response.status}`)
    return parseProbe(await response.json())
  },
  forget() {},
  close() {}
})
