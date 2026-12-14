import type { Still } from "../api.ts"

export type FrameId = string & { readonly FrameId: unique symbol }

export type Origin =
  | { readonly kind: "design"; readonly file: string; readonly url: string }
  | { readonly kind: "same"; readonly url: string }
  | { readonly kind: "external"; readonly url: string }
  | { readonly kind: "inline"; readonly html: string }

export type CaptureKind = "chromium" | "drawable" | "none"

export type Tiling = "tiles" | "image" | "none"

export interface Frame {
  readonly id: FrameId
  readonly origin: Origin
  readonly state: string | null
  readonly still: Still
  readonly rev: string
  readonly stale: boolean
  readonly capture: CaptureKind
  readonly tiling: Tiling
  readonly autoHeight: boolean
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export const isControllable = (origin: Origin): boolean => origin.kind !== "external"

export interface Board {
  readonly frames: ReadonlyArray<Frame>
  readonly byId: ReadonlyMap<FrameId, Frame>
}
