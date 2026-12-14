import type { Frame } from "../board/frame.ts"
import { tilePx } from "../capture/capture.ts"

const minScale = 1 / 64
const maxScale = 8

const atStep = (step: number): number => Math.min(maxScale, Math.max(minScale, Math.pow(2, step / 2)))

const stepOf = (scale: number): number => Math.round(Math.log2(scale) * 2)

export const bucketFor = (zoom: number, dpr: number): number => atStep(Math.ceil(Math.log2(zoom * dpr) * 2 - 1e-9))

export const overviewScale = (frame: Frame): number =>
  atStep(Math.floor(Math.log2(tilePx / Math.max(frame.width, frame.height)) * 2 + 1e-9))

export const neighborScales = (scale: number): ReadonlyArray<number> => [-2, -1, 1, 2].map((offset) => atStep(stepOf(scale) + offset))

export const scaleAbove = (scale: number): number => atStep(stepOf(scale) + 1)

export interface WorldBox {
  readonly x0: number
  readonly y0: number
  readonly x1: number
  readonly y1: number
}

export interface TileRange {
  readonly c0: number
  readonly c1: number
  readonly r0: number
  readonly r1: number
}

export const tileRange = (frame: Frame, scale: number, box: WorldBox): TileRange | null => {
  const world = tilePx / scale
  const lastCol = Math.ceil(frame.width / world) - 1
  const lastRow = Math.ceil(frame.height / world) - 1
  const c0 = Math.max(0, Math.floor((box.x0 - frame.x) / world))
  const c1 = Math.min(lastCol, Math.floor((box.x1 - frame.x) / world))
  const r0 = Math.max(0, Math.floor((box.y0 - frame.y) / world))
  const r1 = Math.min(lastRow, Math.floor((box.y1 - frame.y) / world))
  return c0 > c1 || r0 > r1 ? null : { c0, c1, r0, r1 }
}

export const touches = (frame: Frame, box: WorldBox): boolean =>
  frame.x < box.x1 && frame.y < box.y1 && frame.x + frame.width > box.x0 && frame.y + frame.height > box.y0
