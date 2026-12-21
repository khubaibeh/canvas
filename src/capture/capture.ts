import type { Frame } from "../board/frame.ts"

export const tilePx = 512

export const tileExtent = (length: number, scale: number, index: number): number =>
  Math.max(1, Math.min(tilePx, Math.ceil(length * scale - index * tilePx)))

export interface TileRequest {
  readonly frame: Frame
  readonly scale: number
  readonly col: number
  readonly row: number
}

export type Probe =
  | { readonly kind: "ok"; readonly moves: boolean; readonly height: number; readonly error: string | null; readonly embed: boolean }
  | { readonly kind: "failed"; readonly error: string }

export interface Capturer {
  readonly parallel: number
  readonly probes: number
  tile(request: TileRequest, signal: AbortSignal): Promise<ImageBitmap | null>
  probe(frame: Frame): Promise<Probe>
  forget(frame: Frame): void
  close(): void
}
