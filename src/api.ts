export type Motion = "auto" | "play" | "pause"
export type Render = "auto" | "tiles" | "live" | "image"
export type Capture = "auto" | "chromium" | "drawable"
export type Load = "lazy" | "eager"
export type Still = "start" | "end" | number
export type SizeName = "desktop" | "laptop" | "tablet" | "mobile"
export type Theme = "system" | "light" | "dark"
export type Size = SizeName | readonly [number, number | "auto"]

export interface Settings {
  readonly render: Render
  readonly capture: Capture
  readonly load: Load
  readonly motion: Motion
  readonly still: Still
  readonly reload: "auto" | "manual"
}

export interface FrameConfig extends Partial<Settings> {
  readonly id: string
  readonly src?: string
  readonly html?: string
  readonly title?: string
  readonly size?: Size
  readonly states?: ReadonlyArray<string>
  readonly sizes?: ReadonlyArray<Size>
}

export interface SectionConfig extends Partial<Settings> {
  readonly title: string
  readonly layout?: "row" | "grid" | "column"
  readonly frames: ReadonlyArray<FrameConfig>
}

export interface BoardConfig {
  readonly mount?: HTMLElement
  readonly server?: "auto" | false | string
  readonly defaults?: Partial<Settings>
  readonly live?: { readonly max?: number; readonly minWidth?: number }
  readonly tiles?: { readonly memoryMB?: number }
  readonly theme?: Theme
  readonly frames: "auto" | ReadonlyArray<SectionConfig | FrameConfig>
}

export interface Rect { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
export interface View { readonly x: number; readonly y: number; readonly zoom: number }
export interface Insets { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number }
export type Status = "idle" | "queued" | "loading" | "tiles" | "live" | "changed" | "error"
export type Source = "default" | "board" | "section" | "frame" | "runtime"
export interface Issue { readonly path: string; readonly message: string }

export interface FrameView {
  readonly id: string
  readonly source: string
  readonly variant: { readonly state?: string; readonly size?: string } | null
  readonly title: string
  readonly section: string
  readonly url: string | null
  readonly width: number
  readonly height: number
  readonly rect: Rect
  readonly status: Status
  readonly error: string | null
  readonly failed: boolean
  readonly moves: boolean | null
  readonly controllable: boolean
  readonly settings: Settings
  readonly sources: { readonly [K in keyof Settings]: Source }
}

export interface SectionView { readonly id: string; readonly title: string; readonly frames: ReadonlyArray<string>; readonly rect: Rect }

export interface Stats {
  readonly capture: "chromium" | "drawable" | "none"
  readonly live: number
  readonly liveMax: number
  readonly queued: number
  readonly tiles: number
  readonly tileMB: number
  readonly tileMBMax: number
}

export interface Viewer {
  resize(width: number, height: number): void
  setMotion(mode: Motion): void
  restart(): void
  reload(): void
  close(): void
}

export type AppEvent = "frames" | "status" | "view" | "stats" | "issues" | "theme" | "interact"

export interface App {
  readonly host: HTMLElement
  frames(): ReadonlyArray<FrameView>
  frame(id: string): FrameView | null
  sections(): ReadonlyArray<SectionView>
  issues(): ReadonlyArray<Issue>
  stats(): Stats
  view(): View
  setView(view: View): void
  setInsets(insets: Insets): void
  panBy(dx: number, dy: number): void
  zoomAt(sx: number, sy: number, factor: number): void
  focus(ids: ReadonlyArray<string>, options?: { readonly animate?: boolean; readonly maxZoom?: number }): void
  fit(options?: { readonly animate?: boolean }): void
  toScreen(x: number, y: number): { readonly x: number; readonly y: number }
  toWorld(sx: number, sy: number): { readonly x: number; readonly y: number }
  frameAt(sx: number, sy: number): string | null
  setMotion(ids: ReadonlyArray<string> | "all", mode: Motion): void
  restart(ids: ReadonlyArray<string>): void
  reload(ids: ReadonlyArray<string>): void
  set(ids: ReadonlyArray<string>, patch: Partial<Settings>): void
  reset(ids?: ReadonlyArray<string>): void
  setFocus(id: string | null): void
  interact(id: string | null): void
  interacting(): string | null
  theme(): "light" | "dark"
  setTheme(theme: Theme): void
  open(id: string, container: HTMLElement): Viewer
  on(event: AppEvent, listener: () => void): () => void
  destroy(): void
}
