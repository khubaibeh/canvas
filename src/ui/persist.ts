import type { Motion, Settings, View } from "../api.ts"

export type Runtime = Readonly<Record<string, Partial<Settings>>>

export const devices = ["custom", "set", "tablet", "mobile"] as const
export type Device = (typeof devices)[number]
export type Dims = readonly [number, number]
export const sideMin = 50
export const sideMax = 10000
export const zoomMax = 4

export interface FullPrefs {
  readonly device: Device
  readonly custom: Dims | null
  readonly zoom: number | null
  readonly motion: Motion | null
}

export interface Saved {
  readonly view: View | null
  readonly side: boolean | null
  readonly collapsed: ReadonlyArray<string>
  readonly runtime: Runtime
  readonly theme: "light" | "dark" | null
  readonly full: FullPrefs
}

export type Link = { readonly kind: "frame" | "full"; readonly id: string }

const key = (): string => `frameboard:${location.pathname}`
const noFull: FullPrefs = { device: "set", custom: null, zoom: null, motion: null }
const empty: Saved = { view: null, side: null, collapsed: [], runtime: {}, theme: null, full: noFull }

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)
const oneOf = <T extends string>(value: unknown, options: ReadonlyArray<T>): T | undefined => options.find((option) => option === value)

const parseView = (value: unknown): View | null => {
  if (!isRecord(value)) return null
  const { x, y, zoom } = value
  if (typeof x !== "number" || typeof y !== "number" || typeof zoom !== "number") return null
  if (!Number.isFinite(x) || !Number.isFinite(y) || !(zoom > 0)) return null
  return { x, y, zoom }
}

const parsePatch = (value: unknown): Partial<Settings> => {
  if (!isRecord(value)) return {}
  const render = oneOf(value["render"], ["auto", "tiles", "live", "image"] as const)
  const capture = oneOf(value["capture"], ["auto", "chromium", "drawable"] as const)
  const load = oneOf(value["load"], ["lazy", "eager"] as const)
  const motion = oneOf(value["motion"], ["auto", "play", "pause"] as const)
  const reload = oneOf(value["reload"], ["auto", "manual"] as const)
  const raw = value["still"]
  const still = typeof raw === "number" && Number.isFinite(raw) ? raw : oneOf(raw, ["start", "end"] as const)
  return {
    ...(render === undefined ? {} : { render }),
    ...(capture === undefined ? {} : { capture }),
    ...(load === undefined ? {} : { load }),
    ...(motion === undefined ? {} : { motion }),
    ...(reload === undefined ? {} : { reload }),
    ...(still === undefined ? {} : { still })
  }
}

const isSide = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= sideMin && value <= sideMax

const parseFull = (value: unknown): FullPrefs => {
  if (!isRecord(value)) return noFull
  const { custom, zoom } = value
  return {
    device: oneOf(value["device"], devices) ?? noFull.device,
    custom: Array.isArray(custom) && custom.length === 2 && isSide(custom[0]) && isSide(custom[1]) ? [custom[0], custom[1]] : null,
    zoom: typeof zoom === "number" && zoom > 0 && zoom <= zoomMax ? zoom : null,
    motion: oneOf(value["motion"], ["auto", "play", "pause"] as const) ?? null
  }
}

const parseSaved = (value: unknown): Saved => {
  if (!isRecord(value)) return empty
  const runtime: Record<string, Partial<Settings>> = {}
  const raw = value["runtime"]
  if (isRecord(raw)) for (const [id, patch] of Object.entries(raw)) runtime[id] = parsePatch(patch)
  const collapsed = value["collapsed"]
  const side = value["side"]
  return {
    view: parseView(value["view"]),
    side: typeof side === "boolean" ? side : null,
    collapsed: Array.isArray(collapsed) ? collapsed.filter((item): item is string => typeof item === "string") : [],
    runtime,
    theme: oneOf(value["theme"], ["light", "dark"] as const) ?? null,
    full: parseFull(value["full"])
  }
}

let current: Saved | null = null
let timer = 0

export const loadSaved = (): Saved => {
  if (current !== null) return current
  try {
    const text = localStorage.getItem(key())
    current = text === null ? empty : parseSaved(JSON.parse(text))
  } catch {
    current = empty
  }
  return current
}

export const store = (patch: Partial<Saved>): void => {
  current = { ...loadSaved(), ...patch }
  window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    try {
      localStorage.setItem(key(), JSON.stringify(current))
    } catch {
      return
    }
  }, 300)
}

export const readLink = (): Link | null => {
  const params = new URLSearchParams(location.hash.slice(1))
  const full = params.get("full")
  if (full !== null && full !== "") return { kind: "full", id: full }
  const frame = params.get("frame")
  if (frame !== null && frame !== "") return { kind: "frame", id: frame }
  return null
}

export const writeLink = (link: Link | null): void => {
  const hash = link === null ? "" : `#${link.kind}=${encodeURIComponent(link.id)}`
  if (hash === location.hash) return
  history.replaceState(history.state, "", `${location.pathname}${location.search}${hash}`)
}
