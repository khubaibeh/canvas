import type { BoardConfig, Issue, Settings, Theme } from "../api.ts"
import type { Origin } from "../board/frame.ts"
import type { DesignIndex } from "./designs.ts"
import type { SectionLayout } from "./layout.ts"
import { isSizeName, type Layers, parseSettings, sizePresets } from "./settings.ts"

export interface FrameSpec {
  readonly id: string
  readonly source: string
  readonly variant: { readonly state?: string; readonly size?: string } | null
  readonly title: string
  readonly section: string
  readonly path: string
  readonly origin: Origin
  readonly state: string | null
  readonly width: number
  readonly height: number | "auto"
  readonly layers: Layers
}

export interface SectionSpec {
  readonly id: string
  readonly title: string
  readonly layout: SectionLayout
  readonly frames: ReadonlyArray<string>
}

export interface Resolved {
  readonly defaults: Partial<Settings>
  readonly theme: Theme
  readonly sections: ReadonlyArray<SectionSpec>
  readonly frames: ReadonlyArray<FrameSpec>
  readonly issues: ReadonlyArray<Issue>
}

interface ParsedSize {
  readonly width: number
  readonly height: number | "auto"
  readonly label: string
}

interface SectionInput {
  readonly title: string
  readonly path: string
  readonly layout: SectionLayout
  readonly settings: Partial<Settings>
  readonly frames: ReadonlyArray<readonly [object, string]>
}

const designsPath = "/_designs/"
const fallbackHeight = 900
const maxSide = 32768
const idPattern = /^[^\s:@]+$/
const statePattern = /^[\w-]{1,64}$/

const sizeHelp = `must be "desktop", "laptop", "tablet", "mobile", [width, height] or [width, "auto"]`

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null

const field = (value: object, key: string): unknown => Reflect.get(value, key)

const isSide = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= maxSide

const parseSize = (value: unknown): ParsedSize | null => {
  if (isSizeName(value)) {
    const [width, height] = sizePresets[value]
    return { width, height, label: value }
  }
  if (!Array.isArray(value) || value.length !== 2) return null
  const [width, height]: ReadonlyArray<unknown> = value
  if (!isSide(width) || !(isSide(height) || height === "auto")) return null
  return { width, height, label: `${width}x${height}` }
}

const parseLayout = (value: unknown): SectionLayout | null =>
  value === undefined || value === "row" ? "row" : value === "grid" || value === "column" ? value : null

const designFileOf = (pathname: string, index: DesignIndex): string | null => {
  const prefix = index.dir !== null && pathname.startsWith(index.dir) ? index.dir : pathname.startsWith(designsPath) ? designsPath : null
  if (prefix === null) return null
  return decodeURIComponent(pathname.slice(prefix.length))
}

const originOf = (src: string, index: DesignIndex | null): Origin => {
  const url = new URL(src, location.href)
  if (url.origin !== location.origin) return { kind: "external", url: url.href }
  const local = url.pathname + url.search
  const file = index === null ? null : designFileOf(url.pathname, index)
  return file === null ? { kind: "same", url: local } : { kind: "design", file, url: local }
}

const slug = (text: string): string => text.toLowerCase().replace(/[^\w]+/g, "-").replace(/^-+|-+$/g, "") || "section"

const autoSections = (index: DesignIndex): Array<SectionInput> => [
  {
    title: "Designs",
    path: "frames",
    layout: "row",
    settings: {},
    frames: [...index.designs.values()].map((design, i) => [
      { id: design.file.replace(/\.html$/, "").replaceAll("/", "-"), src: `${index.dir ?? designsPath}${design.file}` },
      `frames[${i}]`
    ])
  }
]

const listSections = (entries: ReadonlyArray<unknown>, issues: Array<Issue>): Array<SectionInput> => {
  const sections: Array<SectionInput> = []
  let loose: Array<readonly [object, string]> | null = null
  entries.forEach((entry, i) => {
    const path = `frames[${i}]`
    if (!isObject(entry)) {
      issues.push({ path, message: "is not a frame or a section" })
      return
    }
    const frames = field(entry, "frames")
    if (frames === undefined) {
      if (loose === null) {
        loose = []
        sections.push({ title: "Frames", path, layout: "row", settings: {}, frames: loose })
      }
      loose.push([entry, path])
      return
    }
    loose = null
    const title = field(entry, "title")
    const layout = parseLayout(field(entry, "layout"))
    if (typeof title !== "string" || title.trim() === "") issues.push({ path: `${path}.title`, message: "needs a title" })
    if (layout === null) issues.push({ path: `${path}.layout`, message: `must be "row", "grid" or "column"` })
    if (!Array.isArray(frames)) {
      issues.push({ path: `${path}.frames`, message: "must be a list of frames" })
      return
    }
    const list: Array<readonly [object, string]> = []
    frames.forEach((frame: unknown, j) => {
      if (isObject(frame)) list.push([frame, `${path}.frames[${j}]`])
      else issues.push({ path: `${path}.frames[${j}]`, message: "is not a frame" })
    })
    sections.push({
      title: typeof title === "string" && title.trim() !== "" ? title : `Section ${i + 1}`,
      path,
      layout: layout ?? "row",
      settings: parseSettings(entry, path, issues),
      frames: list
    })
  })
  return sections
}

const parseStates = (value: unknown, path: string, issues: Array<Issue>): ReadonlyArray<string> | null => {
  if (value === undefined) return null
  if (!Array.isArray(value) || value.length === 0) {
    issues.push({ path, message: "must be a non-empty list of state names" })
    return null
  }
  const states: Array<string> = []
  value.forEach((state: unknown, i) => {
    if (typeof state !== "string" || !statePattern.test(state)) issues.push({ path: `${path}[${i}]`, message: "must be a name of letters, digits, _ or -" })
    else if (states.includes(state)) issues.push({ path: `${path}[${i}]`, message: `repeats "${state}"` })
    else states.push(state)
  })
  return states.length === 0 ? null : states
}

const parseSizes = (frame: object, path: string, issues: Array<Issue>): ReadonlyArray<ParsedSize | null> | null => {
  const sizes = field(frame, "sizes")
  const size = field(frame, "size")
  if (sizes !== undefined && size !== undefined) issues.push({ path: `${path}.size`, message: "is ignored because sizes is set" })
  if (sizes === undefined) {
    if (size === undefined) return [null]
    const parsed = parseSize(size)
    if (parsed === null) issues.push({ path: `${path}.size`, message: sizeHelp })
    return [parsed]
  }
  if (!Array.isArray(sizes) || sizes.length === 0) {
    issues.push({ path: `${path}.sizes`, message: "must be a non-empty list of sizes" })
    return null
  }
  const parsed: Array<ParsedSize> = []
  sizes.forEach((item: unknown, i) => {
    const one = parseSize(item)
    if (one === null) issues.push({ path: `${path}.sizes[${i}]`, message: sizeHelp })
    else if (parsed.some((other) => other.label === one.label)) issues.push({ path: `${path}.sizes[${i}]`, message: `repeats ${one.label}` })
    else parsed.push(one)
  })
  return parsed.length === 0 ? null : parsed
}

const expandFrame = (
  frame: object,
  path: string,
  section: string,
  layers: Omit<Layers, "frame">,
  index: DesignIndex | null,
  issues: Array<Issue>
): Array<FrameSpec> => {
  const id = field(frame, "id")
  const src = field(frame, "src")
  const html = field(frame, "html")
  const title = field(frame, "title")
  if (typeof id !== "string" || !idPattern.test(id)) {
    issues.push({ path: `${path}.id`, message: "needs an id with no spaces, : or @" })
    return []
  }
  if ((typeof src === "string") === (typeof html === "string")) {
    issues.push({ path, message: "needs exactly one of src or html" })
    return []
  }
  if (title !== undefined && typeof title !== "string") issues.push({ path: `${path}.title`, message: "must be text" })
  const origin: Origin = typeof src === "string" ? originOf(src, index) : { kind: "inline", html: typeof html === "string" ? html : "" }
  const design = origin.kind === "design" ? index?.designs.get(origin.file) : undefined
  const states = parseStates(field(frame, "states"), `${path}.states`, issues)
  const sizes = parseSizes(frame, path, issues)
  if (sizes === null) return []
  const settings = parseSettings(frame, path, issues)
  const hasSizes = field(frame, "sizes") !== undefined
  const specs: Array<FrameSpec> = []
  sizes.forEach((size, si) => {
    ;(states ?? [null]).forEach((state, ti) => {
      const suffix = `${ti > 0 && state !== null ? `:${state}` : ""}${si > 0 && size !== null ? `@${size.label}` : ""}`
      const variant =
        states === null && !hasSizes
          ? null
          : { ...(state === null ? {} : { state }), ...(hasSizes && size !== null ? { size: size.label } : {}) }
      specs.push({
        id: id + suffix,
        source: id,
        variant,
        title: typeof title === "string" ? title : (design?.title ?? id),
        section,
        path,
        origin,
        state,
        width: size?.width ?? design?.width ?? sizePresets.desktop[0],
        height: size?.height ?? design?.height ?? fallbackHeight,
        layers: { ...layers, frame: settings }
      })
    })
  })
  return specs
}

const parseTheme = (value: unknown, issues: Array<Issue>): Theme => {
  if (value === undefined) return "system"
  if (value === "system" || value === "light" || value === "dark") return value
  issues.push({ path: "theme", message: `must be "system", "light" or "dark"` })
  return "system"
}

export const resolveConfig = (config: BoardConfig, index: DesignIndex | null): Resolved => {
  const issues: Array<Issue> = []
  const board = isObject(config.defaults) ? parseSettings(config.defaults, "defaults", issues) : {}
  const frames: unknown = config.frames
  let inputs: Array<SectionInput> = []
  if (frames === "auto") {
    if (index === null) issues.push({ path: "frames", message: `"auto" needs the server` })
    else inputs = autoSections(index)
  } else if (Array.isArray(frames)) inputs = listSections(frames, issues)
  else issues.push({ path: "frames", message: `must be "auto" or a list of sections and frames` })

  const sections: Array<SectionSpec> = []
  const specs: Array<FrameSpec> = []
  const seenSections = new Set<string>()
  const seenFrames = new Set<string>()
  for (const input of inputs) {
    let sectionId = slug(input.title)
    for (let n = 2; seenSections.has(sectionId); n++) sectionId = `${slug(input.title)}-${n}`
    seenSections.add(sectionId)
    const ids: Array<string> = []
    for (const [frame, path] of input.frames) {
      for (const spec of expandFrame(frame, path, sectionId, { board, section: input.settings }, index, issues)) {
        if (seenFrames.has(spec.id)) {
          issues.push({ path: `${path}.id`, message: `repeats the frame id "${spec.id}"` })
          continue
        }
        seenFrames.add(spec.id)
        ids.push(spec.id)
        specs.push(spec)
      }
    }
    sections.push({ id: sectionId, title: input.title, layout: input.layout, frames: ids })
  }
  const theme = parseTheme(Reflect.get(config, "theme"), issues)
  return { defaults: board, theme, sections, frames: specs, issues }
}
