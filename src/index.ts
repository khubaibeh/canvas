import type { App, BoardConfig } from "./api.ts"
import { findServer, makeApp } from "./board/app.ts"
import "./theme.css"
import "./stage/stage.css"
import { mountUi } from "./ui/mount.ts"

export type {
  App,
  AppEvent,
  BoardConfig,
  Capture,
  FrameConfig,
  FrameView,
  Insets,
  Issue,
  Load,
  Motion,
  Rect,
  Render,
  SectionConfig,
  SectionView,
  Settings,
  Size,
  SizeName,
  Source,
  Stats,
  Status,
  Still,
  Theme,
  View,
  Viewer
} from "./api.ts"

const makeHost = (mount: HTMLElement | undefined): HTMLElement => {
  if (mount !== undefined) {
    if (getComputedStyle(mount).position === "static") mount.style.position = "relative"
    mount.style.overflow = "hidden"
    return mount
  }
  const host = document.createElement("div")
  host.style.cssText = "position:fixed;inset:0;overflow:hidden"
  document.body.append(host)
  return host
}

export const board = async (config: BoardConfig): Promise<App> => {
  const server = await findServer(config.server)
  const host = makeHost(config.mount)
  const app = makeApp(host, config, server)
  const refresh = (): void => {
    app.designsChanged().catch((error: unknown) => console.error("design index reload failed", error))
  }
  const changes = server === null ? null : new EventSource(`${server.base}/_designs/events`)
  changes?.addEventListener("message", refresh)
  const unmount = mountUi(host, app)
  return {
    ...app,
    destroy: () => {
      changes?.close()
      unmount()
      app.destroy()
      if (config.mount === undefined) host.remove()
    }
  }
}
