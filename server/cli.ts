#!/usr/bin/env node
import { spawn } from "node:child_process"
import { readFile, stat } from "node:fs/promises"
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http"
import { enableCompileCache } from "node:module"
import { homedir } from "node:os"
import { extname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import { installBrowser } from "./chromium.ts"
import { contentTypes } from "./designs.ts"
import { makeRoutes } from "./routes.ts"

const usage = `usage: canvas [folder] [--port <number>] [--no-open]

Shows every .html file in the folder on a board. The folder defaults to the current one.`

const firstPort = 5190
const portTries = 20

type Command =
  | { readonly kind: "run"; readonly folder: string; readonly port: number; readonly open: boolean }
  | { readonly kind: "help" }
  | { readonly kind: "bad"; readonly message: string }

const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const parseCommand = (args: ReadonlyArray<string>): Command => {
  const parsed = (() => {
    try {
      return parseArgs({
        args: [...args],
        allowPositionals: true,
        allowNegative: true,
        options: {
          port: { type: "string", short: "p" },
          open: { type: "boolean", default: true },
          help: { type: "boolean", short: "h" }
        }
      })
    } catch (error) {
      return describe(error)
    }
  })()
  if (typeof parsed === "string") return { kind: "bad", message: parsed }
  if (parsed.values.help === true) return { kind: "help" }
  if (parsed.positionals.length > 1) return { kind: "bad", message: "give at most one folder" }
  const portText = parsed.values.port ?? String(firstPort)
  const port = /^\d{1,5}$/.test(portText) ? Number(portText) : Number.NaN
  if (!(port >= 1 && port <= 65535)) return { kind: "bad", message: `--port must be a number from 1 to 65535, not "${portText}"` }
  return { kind: "run", folder: resolve(parsed.positionals[0] ?? "."), port, open: parsed.values.open !== false }
}

const appDir = fileURLToPath(new URL("../app/", import.meta.url))

const sendApp = (req: IncomingMessage, res: ServerResponse) => {
  const path = (req.url ?? "/").split("?")[0] ?? "/"
  const full = resolve(appDir, path === "/" ? "index.html" : `.${path}`)
  if (!full.startsWith(appDir)) {
    res.statusCode = 403
    res.end()
    return
  }
  readFile(full).then(
    (bytes) => {
      res.setHeader("content-type", contentTypes[extname(full).toLowerCase()] ?? "application/octet-stream")
      res.setHeader("cache-control", path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache")
      res.end(bytes)
    },
    () => {
      res.statusCode = 404
      res.end("not found")
    }
  )
}

const listen = (server: Server, port: number, triesLeft: number): Promise<number> =>
  new Promise((done, fail) => {
    const onError = (error: NodeJS.ErrnoException) => {
      server.off("listening", onListening)
      if (error.code === "EADDRINUSE" && triesLeft > 1) done(listen(server, port + 1, triesLeft - 1))
      else fail(error)
    }
    const onListening = () => {
      server.off("error", onError)
      done(port)
    }
    server.once("error", onError)
    server.once("listening", onListening)
    server.listen(port, "127.0.0.1")
  })

const openCommand = (url: string): readonly [string, ReadonlyArray<string>] => {
  if (process.platform === "darwin") return ["open", [url]]
  if (process.platform === "win32" || process.env.WSL_DISTRO_NAME !== undefined) return ["cmd.exe", ["/c", "start", "", url]]
  return ["xdg-open", [url]]
}

const openBrowser = (url: string) => {
  const [command, args] = openCommand(url)
  const child = spawn(command, args, { stdio: "ignore", detached: true })
  child.on("error", () => undefined)
  child.unref()
}

const run = async (folder: string, port: number, open: boolean): Promise<number> => {
  const found = await stat(folder).catch(() => null)
  if (found === null || !found.isDirectory()) {
    console.error(`canvas: ${folder} is not a folder`)
    return 1
  }
  const cacheDir = join(process.env.XDG_CACHE_HOME ?? join(homedir(), ".cache"), "canvas")
  const nodeCache = process.env.NODE_COMPILE_CACHE ?? join(cacheDir, "node")
  enableCompileCache(nodeCache)
  const installing = installBrowser({ ...process.env, NODE_COMPILE_CACHE: nodeCache }).catch((error: unknown) => {
    console.error(`canvas: chromium install failed, so designs show as live pages only: ${describe(error)}`)
  })
  let bound = port
  const routes = makeRoutes({
    designsRoot: folder,
    served: null,
    cacheDir,
    origin: () => `http://127.0.0.1:${bound}`,
    log: (message) => console.error(`canvas: ${message}`)
  })
  const server = createServer((req, res) => {
    if (routes.handle(req, res) === "skipped") sendApp(req, res)
  })
  await installing
  bound = await listen(server, port, portTries)
  const url = `http://localhost:${bound}/`
  console.log(`canvas is showing ${folder}\n\n  ${url}\n\nPress Ctrl+C to stop.`)
  if (open) openBrowser(url)
  const stop = () => {
    routes.close()
    server.closeAllConnections()
    server.close()
    process.exit(0)
  }
  process.once("SIGINT", stop)
  process.once("SIGTERM", stop)
  return 0
}

const main = async (): Promise<number> => {
  const command = parseCommand(process.argv.slice(2))
  if (command.kind === "help") {
    console.log(usage)
    return 0
  }
  if (command.kind === "bad") {
    console.error(`canvas: ${command.message}\n\n${usage}`)
    return 2
  }
  return run(command.folder, command.port, command.open)
}

process.exitCode = await main()
