import { spawn } from "node:child_process"
import { createHash, randomUUID } from "node:crypto"
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import type { IncomingMessage, ServerResponse } from "node:http"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import { chromium as playwright, type Browser, type BrowserContext, type CDPSession, type Page } from "playwright-core"
import type { Still } from "../src/api.ts"
import { tilePx } from "../src/capture/capture.ts"
import { captureRev, frameKey, frameScript } from "../src/runtime/frameScript.ts"
import { designHash, designsBase } from "./designs.ts"

const maxPages = 8
const workers = 4
const autoProbeHeight = 900
const maxSide = 32768

interface FrameQuery {
  readonly url: string
  readonly rev: string
  readonly width: number
  readonly height: number | "auto"
  readonly state: string | null
  readonly still: Still
}

interface TileQuery extends FrameQuery {
  readonly scale: number
  readonly col: number
  readonly row: number
  readonly cached: boolean
}

interface Probe {
  readonly moves: boolean
  readonly height: number
  readonly error: string | null
  readonly embed: boolean
}

type Opened =
  | { readonly kind: "open"; readonly page: Page; readonly cdp: CDPSession; readonly probe: Probe }
  | { readonly kind: "failed"; readonly error: string }

interface Sheet {
  readonly key: string
  readonly live: Promise<Opened>
  chain: Promise<unknown>
  pending: number
  used: number
}

type Shot = { readonly kind: "image"; readonly bytes: Buffer } | { readonly kind: "aborted" } | { readonly kind: "failed"; readonly error: string }

const localAddress = /^(?:127\.|::1$|::ffff:127\.)/
const localOrigin = /^https?:\/\/(?:(?:[^:/]+\.)?localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/
const refusal = "pages from other sites can only be captured from this computer"

const fromHere = (req: IncomingMessage): boolean =>
  localAddress.test(req.socket.remoteAddress ?? "") &&
  localOrigin.test(`http://${req.headers.host ?? ""}`) &&
  (req.headers["sec-fetch-site"] !== "cross-site" || localOrigin.test(req.headers.origin ?? ""))

const refuses = (req: IncomingMessage, query: FrameQuery): boolean => !query.url.startsWith("/") && !fromHere(req)

const outdated = async (root: string, query: FrameQuery): Promise<boolean> => {
  const hash = query.rev.split("-")[0]
  if (hash === "0" || !query.url.startsWith(designsBase)) return false
  const file = decodeURIComponent(query.url.slice(designsBase.length).split("?")[0] ?? "")
  return (await designHash(root, file)) !== hash
}

const parseCount = (text: string | null, min: number, max: number): number | null => {
  if (text === null || !/^\d{1,6}$/.test(text)) return null
  const value = Number(text)
  return value >= min && value <= max ? value : null
}

const parseUrl = (text: string | null): string | null => {
  if (text === null || /[\s#]/.test(text)) return null
  if (text.startsWith("/")) return text.startsWith("//") || text.includes("..") ? null : text
  const url = URL.canParse(text) ? new URL(text) : null
  return url !== null && (url.protocol === "http:" || url.protocol === "https:") ? url.href : null
}

const parseStill = (text: string | null): Still | null => {
  if (text === "start" || text === "end") return text
  return parseCount(text, 0, 3600000)
}

const parseFrame = (params: URLSearchParams): FrameQuery | null => {
  const url = parseUrl(params.get("url"))
  const rev = params.get("rev")
  const width = parseCount(params.get("width"), 1, maxSide)
  const heightText = params.get("height")
  const height = heightText === "auto" ? "auto" : parseCount(heightText, 1, maxSide)
  const stateText = params.get("state")
  const still = parseStill(params.get("still"))
  if (url === null || rev === null || !/^[\w-]{1,96}$/.test(rev)) return null
  if (width === null || height === null || still === null) return null
  if (stateText !== null && !/^[\w-]{1,64}$/.test(stateText)) return null
  return { url, rev, width, height, state: stateText, still }
}

const parseTile = (params: URLSearchParams): TileQuery | null => {
  const frame = parseFrame(params)
  const scaleText = params.get("scale")
  const scale = scaleText === null ? Number.NaN : Number(scaleText)
  const col = parseCount(params.get("col"), 0, 1 << 20)
  const row = parseCount(params.get("row"), 0, 1 << 20)
  if (frame === null || col === null || row === null) return null
  if (!Number.isFinite(scale) || scale < 1 / 64 || scale > 16) return null
  return { ...frame, scale, col, row, cached: params.get("cached") === "1" }
}

const sheetKey = (query: FrameQuery): string =>
  `${captureRev}|${query.url}|${query.rev}|${query.width}x${query.height}|${query.state ?? ""}|${query.still}`

const nameOf = (text: string): string => createHash("sha1").update(text).digest("hex")

const parseMeasure = (value: unknown): { readonly moves: boolean; readonly height: number; readonly errors: ReadonlyArray<string> } => {
  if (typeof value !== "object" || value === null) return { moves: false, height: 0, errors: [] }
  const moves = "moves" in value && value.moves === true
  const height = "height" in value && typeof value.height === "number" ? value.height : 0
  const errors = "errors" in value && Array.isArray(value.errors) ? value.errors.filter((item) => typeof item === "string") : []
  return { moves, height, errors }
}

const parseProbe = (text: string): Probe | null => {
  const value: unknown = JSON.parse(text)
  if (typeof value !== "object" || value === null) return null
  if (!("moves" in value) || typeof value.moves !== "boolean") return null
  if (!("height" in value) || typeof value.height !== "number") return null
  if (!("embed" in value) || typeof value.embed !== "boolean") return null
  const error = "error" in value && typeof value.error === "string" ? value.error : null
  return { moves: value.moves, height: value.height, error, embed: value.embed }
}

const freezePage = ([key, still]: readonly [string, Still]): Promise<unknown> => {
  const api: unknown = Reflect.get(window, key)
  if (typeof api !== "object" || api === null || !("freeze" in api) || typeof api.freeze !== "function") return Promise.resolve(null)
  return Promise.resolve(api.freeze(still))
}

const refusesEmbed = (headers: Readonly<Record<string, string>>): boolean => {
  const frameOptions = (headers["x-frame-options"] ?? "").toLowerCase()
  if (frameOptions.includes("deny") || frameOptions.includes("sameorigin")) return true
  const ancestors = /frame-ancestors([^;]*)/i.exec(headers["content-security-policy"] ?? "")
  return ancestors !== null && !(ancestors[1] ?? "").includes("*")
}

const makeLimiter = (size: number) => {
  let free = size
  const waiting: Array<() => void> = []
  return async <T>(work: () => Promise<T>): Promise<T> => {
    if (free > 0) free -= 1
    else await new Promise<void>((wake) => waiting.push(wake))
    try {
      return await work()
    } finally {
      const next = waiting.shift()
      if (next === undefined) free += 1
      else next()
    }
  }
}

const describe = (error: unknown): string => (error instanceof Error ? error.message.split("\n")[0] ?? error.message : String(error))

export const installBrowser = (): Promise<void> =>
  new Promise((done, fail) => {
    const cli = join(dirname(createRequire(import.meta.url).resolve("playwright-core/package.json")), "cli.js")
    const child = spawn(process.execPath, ["-e", `require(${JSON.stringify(cli)})`, "canvas", "install", "--only-shell", "chromium"], { stdio: "inherit" })
    child.on("error", fail)
    child.on("exit", (code) => (code === 0 ? done() : fail(new Error(`chromium install exited with code ${code}`))))
  })

export interface CaptureOptions {
  readonly designsRoot: string
  readonly cacheDir: string
  readonly origin: () => string
  readonly log: (message: string) => void
}

export interface Capture {
  readonly tile: (req: IncomingMessage, res: ServerResponse, params: URLSearchParams) => void
  readonly probe: (req: IncomingMessage, res: ServerResponse, params: URLSearchParams) => void
  readonly close: () => void
}

export const makeCapture = ({ designsRoot, cacheDir, origin, log }: CaptureOptions): Capture => {
  const tileDir = join(cacheDir, "tiles")
  const probeDir = join(cacheDir, "probe")
  const sheets = new Map<string, Sheet>()
  const limit = makeLimiter(workers)
  let browser: Promise<Browser> | null = null
  let context: Promise<BrowserContext> | null = null
  let clock = 0

  const contextOf = (): Promise<BrowserContext> => {
    if (context !== null) return context
    const launching = playwright.launch()
    const opening = launching.then((launched) => launched.newContext())
    browser = launching
    context = opening
    opening.catch(() => {
      if (context !== opening) return
      browser = null
      context = null
    })
    return opening
  }

  const store = async (file: string, bytes: Buffer) => {
    await mkdir(dirname(file), { recursive: true })
    const temp = `${file}.${randomUUID()}`
    await writeFile(temp, bytes)
    await rename(temp, file)
  }

  const probeFile = (query: FrameQuery): string => join(probeDir, nameOf(sheetKey(query)))

  const open = async (query: FrameQuery): Promise<Opened> => {
    const page = await contextOf()
      .then((ready) => ready.newPage())
      .catch((error: unknown) => describe(error))
    if (typeof page === "string") return { kind: "failed", error: `browser failed: ${page}` }
    const errors: Array<string> = []
    page.on("pageerror", (error) => errors.push(error.message))
    try {
      await page.addInitScript(frameScript(query.state, "capture"))
      await page.setViewportSize({ width: query.width, height: query.height === "auto" ? autoProbeHeight : query.height })
      const target = query.url.startsWith("/") ? `${origin()}${query.url}` : query.url
      const response = await page.goto(target, { waitUntil: "load" })
      if (response !== null && response.status() >= 400) {
        await page.close()
        return { kind: "failed", error: `${response.status()} ${response.statusText() || "error"}` }
      }
      const embed = response === null || !refusesEmbed(response.headers())
      const measured = parseMeasure(await page.evaluate(freezePage, [frameKey, query.still] as const))
      if (await outdated(designsRoot, query)) {
        await page.close()
        return { kind: "failed", error: "the file changed after the board read it" }
      }
      const height = query.height === "auto" ? Math.max(1, Math.min(maxSide, measured.height)) : query.height
      if (query.height === "auto") await page.setViewportSize({ width: query.width, height })
      const scriptError = errors[0] ?? measured.errors[0]
      const error = !embed ? "refuses to embed in a frame" : scriptError === undefined ? null : `script error: ${scriptError}`
      const probe: Probe = { moves: measured.moves, height, error, embed }
      await store(probeFile(query), Buffer.from(JSON.stringify(probe)))
      return { kind: "open", page, cdp: await page.context().newCDPSession(page), probe }
    } catch (error) {
      await page.close().catch(() => undefined)
      return { kind: "failed", error: `load failed: ${describe(error)}` }
    }
  }

  const evict = () => {
    if (sheets.size < maxPages) return
    const idle = [...sheets.values()].filter((sheet) => sheet.pending === 0).sort((a, b) => a.used - b.used)
    for (const sheet of idle.slice(0, sheets.size - maxPages + 1)) {
      sheets.delete(sheet.key)
      void sheet.live.then((live) => (live.kind === "open" ? live.page.close() : undefined)).catch(() => undefined)
    }
  }

  const sheetOf = (query: FrameQuery): Sheet => {
    const key = sheetKey(query)
    const found = sheets.get(key)
    if (found !== undefined) return found
    evict()
    const live = open(query)
    const sheet: Sheet = { key, live, chain: live, pending: 0, used: 0 }
    void live.then((opened) => {
      if (opened.kind === "failed") sheets.delete(key)
    })
    sheets.set(key, sheet)
    return sheet
  }

  const clipOf = (query: TileQuery, height: number) => {
    const span = tilePx / query.scale
    const x = query.col * span
    const y = query.row * span
    return { x, y, width: Math.min(span, query.width - x), height: Math.min(span, height - y), scale: query.scale }
  }

  const shoot = (query: TileQuery, signal: AbortSignal): Promise<Shot> => {
    const sheet = sheetOf(query)
    sheet.pending += 1
    clock += 1
    sheet.used = clock
    const run = sheet.chain
      .then(
        () => sheet.live,
        () => sheet.live
      )
      .then((live) =>
        limit(async (): Promise<Shot> => {
          if (live.kind === "failed") return { kind: "failed", error: live.error }
          if (signal.aborted) return { kind: "aborted" }
          const clip = clipOf(query, live.probe.height)
          if (clip.width <= 0 || clip.height <= 0) return { kind: "failed", error: "tile outside the frame" }
          const shot = await live.cdp.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true, clip })
          return { kind: "image", bytes: Buffer.from(shot.data, "base64") }
        })
      )
    sheet.chain = run.catch(() => undefined)
    return run.finally(() => {
      sheet.pending -= 1
    })
  }

  const tile = (req: IncomingMessage, res: ServerResponse, params: URLSearchParams) => {
    const query = parseTile(params)
    if (query === null) {
      res.statusCode = 400
      res.end("bad tile query")
      return
    }
    if (refuses(req, query)) {
      res.statusCode = 403
      res.end(refusal)
      return
    }
    const controller = new AbortController()
    res.on("close", () => {
      if (!res.writableEnded) controller.abort()
    })
    const file = join(tileDir, `${nameOf(`${sheetKey(query)}|${query.scale}|${query.col}|${query.row}`)}.png`)
    const send = (bytes: Buffer) => {
      res.setHeader("content-type", "image/png")
      res.setHeader("cache-control", "private, max-age=31536000, immutable")
      res.end(bytes)
    }
    readFile(file)
      .then(send, () => {
        if (query.cached) {
          res.statusCode = 204
          res.setHeader("cache-control", "no-store")
          res.end()
          return
        }
        return shoot(query, controller.signal).then(async (shot) => {
          if (shot.kind === "aborted") return
          if (shot.kind === "failed") {
            res.statusCode = 422
            res.end(shot.error)
            return
          }
          send(shot.bytes)
          await store(file, shot.bytes)
        })
      })
      .catch((error: unknown) => {
        log(`capture ${query.url} failed: ${describe(error)}`)
        if (res.headersSent) return
        res.statusCode = 502
        res.end("capture failed")
      })
  }

  const probe = (req: IncomingMessage, res: ServerResponse, params: URLSearchParams) => {
    const query = parseFrame(params)
    if (query === null) {
      res.statusCode = 400
      res.end("bad probe query")
      return
    }
    const reply = (body: unknown) => {
      res.setHeader("content-type", "application/json")
      res.setHeader("cache-control", "no-store")
      res.end(JSON.stringify(body))
    }
    if (refuses(req, query)) return reply({ failed: refusal })
    readFile(probeFile(query), "utf8")
      .then(parseProbe, () => null)
      .then((cached) => cached ?? sheetOf(query).live.then((live) => (live.kind === "open" ? live.probe : live)))
      .then((result) => reply("kind" in result ? { failed: result.error } : result))
      .catch((error: unknown) => {
        log(`probe ${query.url} failed: ${describe(error)}`)
        res.statusCode = 502
        res.end("probe failed")
      })
  }

  const close = () => {
    const closing = browser
    browser = null
    context = null
    sheets.clear()
    if (closing !== null) void closing.then((launched) => launched.close(), () => undefined)
  }

  return { tile, probe, close }
}
