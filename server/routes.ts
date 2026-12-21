import type { IncomingMessage, ServerResponse } from "node:http"
import { makeCapture } from "./chromium.ts"
import { designsBase, makeDesigns } from "./designs.ts"

export interface RouteOptions {
  readonly designsRoot: string
  readonly served: string | null
  readonly cacheDir: string
  readonly origin: () => string
  readonly log: (message: string) => void
}

export interface Routes {
  readonly handle: (req: IncomingMessage, res: ServerResponse) => "handled" | "skipped"
  readonly close: () => void
}

export const makeRoutes = (options: RouteOptions): Routes => {
  const designs = makeDesigns(options.designsRoot, options.served)
  const capture = makeCapture(options)

  const handle = (req: IncomingMessage, res: ServerResponse): "handled" | "skipped" => {
    const [path = "/", query = ""] = (req.url ?? "/").split("?")
    const params = new URLSearchParams(query)
    if (path.startsWith(designsBase)) designs.handle(req, res, path.slice(designsBase.length), params)
    else if (path === "/_capture/tile") capture.tile(req, res, params)
    else if (path === "/_capture/probe") capture.probe(req, res, params)
    else return "skipped"
    return "handled"
  }

  const close = () => {
    designs.close()
    capture.close()
  }

  return { handle, close }
}
