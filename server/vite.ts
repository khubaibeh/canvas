import { resolve } from "node:path"
import type { Plugin } from "vite"
import { installBrowser } from "./chromium.ts"
import { servedDir } from "./designs.ts"
import { makeRoutes } from "./routes.ts"

export const canvas = (designsDir: string): Plugin => ({
  name: "canvas",
  configureServer(server) {
    const designsRoot = resolve(designsDir)
    const log = (message: string) => server.config.logger.error(message)
    void installBrowser(process.env).catch((error: unknown) => log(`chromium install failed: ${String(error)}`))
    const routes = makeRoutes({
      designsRoot,
      served: servedDir(server.config.root, designsRoot),
      cacheDir: resolve(server.config.root, ".cache"),
      origin: () => {
        const address = server.httpServer?.address()
        if (address === null || address === undefined || typeof address === "string") throw new Error("capture needs a listening http server")
        return `http://localhost:${address.port}`
      },
      log
    })
    server.middlewares.use((req, res, next) => {
      if (routes.handle(req, res) === "skipped") next()
    })
    server.httpServer?.once("close", routes.close)
  }
})
