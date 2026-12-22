import { createHash } from "node:crypto"
import { watch } from "node:fs"
import { readdir, readFile, realpath, stat } from "node:fs/promises"
import type { IncomingMessage, ServerResponse } from "node:http"
import { extname, isAbsolute, join, posix, relative, resolve, sep } from "node:path"
import { frameScriptTag, injectHead, type ScriptMode } from "../src/runtime/frameScript.ts"

interface DesignEntry {
  readonly file: string
  readonly title: string
  readonly hash: string
  readonly width: number
  readonly height: number
}

export const designsBase = "/_designs/"

const defaultSize = { width: 1440, height: 900 } as const

export const contentTypes: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf"
}

const parseMode = (value: string | null): ScriptMode | null => (value === "live" || value === "capture" ? value : null)

const parseState = (value: string | null): string | null => (value !== null && /^[\w-]{1,64}$/.test(value) ? value : null)

export const servedDir = (root: string, dir: string): string | null => {
  const path = relative(root, dir)
  if (path === "" || path.startsWith("..") || isAbsolute(path)) return null
  return `/${path.split(sep).join("/")}/`
}

const walk = async (dir: string, root: string, keep: (name: string) => boolean): Promise<Array<string>> => {
  const found: Array<string> = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) found.push(...(await walk(path, root, keep)))
    else if (entry.isFile() && keep(entry.name)) found.push(relative(root, path).split(sep).join("/"))
  }
  return found.sort()
}

const sizeOf = (text: string): { readonly width: number; readonly height: number } => {
  const meta = /<meta\s+name=["']frame["']\s+content=["']([^"']*)["']/i.exec(text)
  if (meta === null) return defaultSize
  const width = /width\s*=\s*(\d+)/.exec(meta[1] ?? "")
  const height = /height\s*=\s*(\d+)/.exec(meta[1] ?? "")
  return {
    width: width === null ? defaultSize.width : Number(width[1]),
    height: height === null ? defaultSize.height : Number(height[1])
  }
}

type ReadRef = (path: string) => Promise<Buffer | null>

const readRef: ReadRef = (path) => readFile(path).catch(() => null)

const shareReads = (): ReadRef => {
  const reads = new Map<string, Promise<Buffer | null>>()
  return (path) => {
    const found = reads.get(path)
    if (found !== undefined) return found
    const read = readRef(path).finally(() => reads.delete(path))
    reads.set(path, read)
    return read
  }
}

const hashOf = async (root: string, file: string, text: string, read: ReadRef): Promise<string> => {
  const hash = createHash("sha1").update(text)
  for (const match of text.matchAll(/<(?:link|script|img)\b[^>]*\b(?:href|src)\s*=\s*["']([^"'#?]+)/gi)) {
    const ref = match[1] ?? ""
    if (/^[a-z]+:/i.test(ref) || ref.startsWith("/") || ref.endsWith(".html")) continue
    const full = resolve(root, posix.dirname(file), ref)
    if (!full.startsWith(root + sep)) continue
    hash.update((await read(full)) ?? `missing:${ref}`)
  }
  return hash.digest("hex").slice(0, 12)
}

export const designHash = (root: string, file: string): Promise<string | null> =>
  readFile(join(root, file), "utf8").then((text) => hashOf(root, file, text, readRef), () => null)

const readIndex = async (root: string): Promise<Array<DesignEntry>> => {
  const files = await walk(root, root, (name) => name.endsWith(".html"))
  const pages = await Promise.all(files.map(async (file) => ({ file, text: await readFile(join(root, file), "utf8") })))
  const read = shareReads()
  return Promise.all(pages.map(async ({ file, text }) => {
    const title = /<title>([^<]*)<\/title>/i.exec(text)?.[1]?.trim() || file.replace(/\.html$/, "")
    return {
      file,
      title,
      hash: await hashOf(root, file, text, read),
      ...sizeOf(text)
    }
  }))
}

const parsePath = (text: string): string | null => {
  try {
    return decodeURIComponent(text).replace(/^\/+/, "")
  } catch {
    return null
  }
}

export interface Designs {
  readonly handle: (req: IncomingMessage, res: ServerResponse, rest: string, params: URLSearchParams) => void
  readonly close: () => void
}

export const makeDesigns = (root: string, served: string | null): Designs => {
  const clients = new Set<ServerResponse>()
  let timer: ReturnType<typeof setTimeout> | null = null
  const watcher = watch(root, { recursive: true }, () => {
    if (timer !== null) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      for (const client of clients) client.write("data: changed\n\n")
    }, 60)
  })

  const follow = (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader("content-type", "text/event-stream")
    res.setHeader("cache-control", "no-store")
    res.write(": ready\n\n")
    clients.add(res)
    req.on("close", () => clients.delete(res))
  }

  const sendIndex = (res: ServerResponse) => {
    readIndex(root).then(
      (entries) => {
        res.setHeader("content-type", contentTypes[".json"] ?? "")
        res.setHeader("cache-control", "no-store")
        res.end(JSON.stringify({ dir: served, designs: entries }))
      },
      (error: unknown) => {
        res.statusCode = 500
        res.end(`design index failed: ${String(error)}`)
      }
    )
  }

  const sendFile = (req: IncomingMessage, res: ServerResponse, path: string, params: URLSearchParams) => {
    const mode = parseMode(params.get("fb")) ?? (req.headers["sec-fetch-dest"] === "iframe" ? "live" : null)
    const full = resolve(root, path)
    if (!full.startsWith(root + sep)) {
      res.statusCode = 403
      res.end()
      return
    }
    const missing = () => {
      res.statusCode = 404
      res.end("not found")
    }
    Promise.all([realpath(root), realpath(full)])
      .then(async ([base, real]) => {
        if (!real.startsWith(base + sep)) {
          res.statusCode = 403
          res.end()
          return
        }
        if (!(await stat(real)).isFile()) return missing()
        const type = extname(full).toLowerCase()
        const bytes = await readFile(real)
        res.setHeader("content-type", contentTypes[type] ?? "application/octet-stream")
        res.setHeader("cache-control", "no-cache")
        res.end(mode !== null && type === ".html" ? injectHead(bytes.toString("utf8"), frameScriptTag(parseState(params.get("state")), mode)) : bytes)
      })
      .catch(missing)
  }

  const handle = (req: IncomingMessage, res: ServerResponse, rest: string, params: URLSearchParams) => {
    const path = parsePath(rest)
    if (path === null) {
      res.statusCode = 400
      res.end("bad path")
      return
    }
    if (path === "index.json") return sendIndex(res)
    if (path === "events") return follow(req, res)
    if (path === "ready") {
      res.statusCode = 204
      res.end()
      return
    }
    sendFile(req, res, path, params)
  }

  const close = () => {
    if (timer !== null) clearTimeout(timer)
    watcher.close()
    for (const client of clients) client.end()
    clients.clear()
  }

  return { handle, close }
}
