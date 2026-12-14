import { tileExtent, tilePx } from "./capture.ts"

export type ToDrawable =
  | {
    readonly kind: "frame"
    readonly key: string
    readonly width: number
    readonly height: number
    readonly surface: OffscreenCanvas
    readonly image: ElementImage
  }
  | {
    readonly kind: "tile"
    readonly job: number
    readonly key: string
    readonly scale: number
    readonly col: number
    readonly row: number
  }
  | { readonly kind: "cancel"; readonly job: number }
  | { readonly kind: "drop"; readonly key: string }

export type FromDrawable =
  | { readonly kind: "tile"; readonly job: number; readonly bitmap: ImageBitmap }
  | { readonly kind: "failed"; readonly job: number; readonly reason: string }

type TileJob = Extract<ToDrawable, { readonly kind: "tile" }>

interface Held {
  readonly surface: OffscreenCanvas
  readonly context: OffscreenCanvasRenderingContext2D
  readonly image: ElementImage
  readonly width: number
  readonly height: number
}

const scope = self as unknown as {
  postMessage(message: FromDrawable, transfer: Array<Transferable>): void
  onmessage: ((event: MessageEvent<ToDrawable>) => void) | null
}

const frames = new Map<string, Held>()
const queue = new Map<number, TileJob>()
let scheduled = false

const draw = (held: Held, { scale, col, row }: TileJob): ImageBitmap => {
  held.surface.width = tileExtent(held.width, scale, col)
  held.surface.height = tileExtent(held.height, scale, row)
  held.context.setTransform(scale, 0, 0, scale, -col * tilePx, -row * tilePx)
  held.context.drawElementImage(held.image, 0, 0, held.width, held.height)
  return held.surface.transferToImageBitmap()
}

const drain = () => {
  scheduled = false
  const first = queue.values().next()
  if (first.done === true) return
  const job = first.value
  queue.delete(job.job)
  const held = frames.get(job.key)
  if (held === undefined) scope.postMessage({ kind: "failed", job: job.job, reason: `no snapshot for ${job.key}` }, [])
  else {
    try {
      const bitmap = draw(held, job)
      scope.postMessage({ kind: "tile", job: job.job, bitmap }, [bitmap])
    } catch (error) {
      scope.postMessage({ kind: "failed", job: job.job, reason: String(error) }, [])
    }
  }
  schedule()
}

const schedule = () => {
  if (scheduled || queue.size === 0) return
  scheduled = true
  setTimeout(drain, 0)
}

scope.onmessage = ({ data }) => {
  switch (data.kind) {
    case "frame": {
      const context = data.surface.getContext("2d")
      if (context === null) return
      frames.get(data.key)?.image.close()
      frames.set(data.key, { surface: data.surface, context, image: data.image, width: data.width, height: data.height })
      return
    }
    case "tile":
      queue.set(data.job, data)
      schedule()
      return
    case "cancel":
      queue.delete(data.job)
      return
    case "drop":
      frames.get(data.key)?.image.close()
      frames.delete(data.key)
      return
  }
}
