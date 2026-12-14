import type { Issue, Settings, SizeName, Source } from "../api.ts"

export type Layer = "board" | "section" | "frame"

export type Layers = { readonly [L in Layer]: Partial<Settings> }

export type Sources = { readonly [K in keyof Settings]: Source }

export const sizePresets: { readonly [N in SizeName]: readonly [number, number] } = {
  desktop: [1440, 900],
  laptop: [1280, 800],
  tablet: [834, 1112],
  mobile: [390, 844]
}

export const isSizeName = (value: unknown): value is SizeName =>
  value === "desktop" || value === "laptop" || value === "tablet" || value === "mobile"

const choices = {
  render: ["auto", "tiles", "live", "image"],
  capture: ["auto", "chromium", "drawable"],
  load: ["lazy", "eager"],
  motion: ["auto", "play", "pause"],
  reload: ["auto", "manual"]
} as const

const settingKeys = ["render", "capture", "load", "motion", "still", "reload"] as const satisfies ReadonlyArray<keyof Settings>

const pick = <T extends string>(options: ReadonlyArray<T>, value: unknown): T | undefined => options.find((option) => option === value)

export const baseSettings = (reducedMotion: boolean): Settings => ({
  render: "auto",
  capture: "auto",
  load: "lazy",
  motion: reducedMotion ? "pause" : "auto",
  still: "end",
  reload: "auto"
})

const describe = (value: unknown): string => (typeof value === "string" ? `"${value}"` : String(value))

const stillMaxMs = 3600000

const parseStill = (value: unknown): Settings["still"] | undefined => {
  if (value === "start" || value === "end") return value
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= stillMaxMs ? Math.round(value) : undefined
}

export const parseSettings = (value: object, path: string, issues: Array<Issue>): Partial<Settings> => {
  const read = (key: keyof Settings): unknown => Reflect.get(value, key)
  const render = pick(choices.render, read("render"))
  const capture = pick(choices.capture, read("capture"))
  const load = pick(choices.load, read("load"))
  const motion = pick(choices.motion, read("motion"))
  const still = parseStill(read("still"))
  const reload = pick(choices.reload, read("reload"))
  const parsed: Partial<Settings> = {
    ...(render === undefined ? {} : { render }),
    ...(capture === undefined ? {} : { capture }),
    ...(load === undefined ? {} : { load }),
    ...(motion === undefined ? {} : { motion }),
    ...(still === undefined ? {} : { still }),
    ...(reload === undefined ? {} : { reload })
  }
  for (const key of settingKeys) {
    const raw = read(key)
    if (raw === undefined || parsed[key] !== undefined) continue
    const options = key === "still" ? `"start", "end" or a time from 0 to ${stillMaxMs} ms` : choices[key].map((option) => `"${option}"`).join(", ")
    issues.push({ path: `${path}${path === "" ? "" : "."}${key}`, message: `${describe(raw)} is not one of ${options}` })
  }
  return parsed
}

export const cascade = (base: Settings, layers: Layers, runtime: Partial<Settings>): { readonly settings: Settings; readonly sources: Sources } => {
  const sources: { -readonly [K in keyof Settings]: Source } = {
    render: "default",
    capture: "default",
    load: "default",
    motion: "default",
    still: "default",
    reload: "default"
  }
  const stages: ReadonlyArray<readonly [Partial<Settings>, Source]> = [
    [layers.board, "board"],
    [layers.section, "section"],
    [layers.frame, "frame"],
    [runtime, "runtime"]
  ]
  let settings = base
  for (const [patch, source] of stages) {
    for (const key of settingKeys) if (patch[key] !== undefined) sources[key] = source
    settings = { ...settings, ...patch }
  }
  return { settings, sources }
}
