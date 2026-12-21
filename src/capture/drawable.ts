import type { Frame, FrameId } from "../board/frame.ts"
import { frameKey, type Measure } from "../runtime/frameScript.ts"
import { applyDoc, loadDoc } from "../runtime/load.ts"
import { type Capturer, type Probe, tilePx } from "./capture.ts"
import type { FromDrawable, ToDrawable } from "./drawable.worker.ts"

type Snapshot =
  | { readonly kind: "ok"; readonly surface: OffscreenCanvas; readonly image: ElementImage; readonly probe: Probe; readonly height: number }
  | { readonly kind: "failed"; readonly probe: Probe }

interface Entry {
  readonly rev: string
  readonly key: string
  readonly worker: Worker
  readonly snapshot: Promise<Snapshot>
  readonly ready: Promise<void>
}

interface Waiter {
  readonly resolve: (bitmap: ImageBitmap) => void
  readonly reject: (reason: Error) => void
}

const hostStyle = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;z-index:-1"
const autoProbeHeight = 900
const loadTimeoutMs = 30000
const probeTimeoutMs = 60000

export const drawableSupported = "captureElementImage" in HTMLCanvasElement.prototype

const poolSize = Math.max(1, Math.min(4, Math.floor(navigator.hardwareConcurrency / 2)))

const nextEvent = (target: EventTarget, type: string): Promise<void> =>
  new Promise((resolve) => target.addEventListener(type, () => resolve(), { once: true }))

const whenSettled = <T>(work: Promise<T>, signal: AbortSignal): Promise<T> =>
  new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason)
    if (signal.aborted) return stop()
    signal.addEventListener("abort", stop, { once: true })
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", stop))
  })

const parseMeasure = (value: unknown): Measure | null => {
  if (typeof value !== "object" || value === null) return null
  if (!("moves" in value) || typeof value.moves !== "boolean") return null
  if (!("width" in value) || typeof value.width !== "number" || !("height" in value) || typeof value.height !== "number") return null
  const errors = "errors" in value && Array.isArray(value.errors) ? value.errors.filter((item) => typeof item === "string") : []
  return { moves: value.moves, width: value.width, height: value.height, errors }
}

const freezeIn = async (view: HTMLIFrameElement, frame: Frame): Promise<Measure | null> => {
  const api: unknown = view.contentWindow === null ? null : Reflect.get(view.contentWindow, frameKey)
  if (typeof api !== "object" || api === null || !("freeze" in api) || typeof api.freeze !== "function") return null
  const result: unknown = await api.freeze(frame.still)
  return parseMeasure(result)
}

const snap = async (host: HTMLCanvasElement, view: HTMLIFrameElement, frame: Frame): Promise<Snapshot> => {
  const doc = view.contentDocument
  if (doc === null) return { kind: "failed", probe: { kind: "failed", error: "frame is not same-origin" } }
  doc.documentElement.style.setProperty("scrollbar-width", "none")
  const measure = await freezeIn(view, frame)
  const height = frame.autoHeight ? Math.max(1, measure?.height ?? frame.height) : frame.height
  view.style.height = `${height}px`
  const painted = nextEvent(host, "paint")
  host.requestPaint()
  await painted
  const scriptError = measure?.errors[0]
  const probe: Probe = {
    kind: "ok",
    moves: measure?.moves ?? false,
    height,
    error: scriptError === undefined ? null : `script error: ${scriptError}`,
    embed: true
  }
  const surface = host.transferControlToOffscreen()
  return { kind: "ok", surface, image: host.captureElementImage(view), probe, height }
}

const release = async (host: HTMLCanvasElement, view: HTMLIFrameElement): Promise<void> => {
  const blank = nextEvent(view, "load")
  view.removeAttribute("srcdoc")
  view.src = "about:blank"
  await blank
  host.remove()
}

const capture = async (frame: Frame, server: string | null): Promise<Snapshot> => {
  const loaded = await loadDoc(frame, "capture", server, AbortSignal.timeout(loadTimeoutMs))
  if (loaded.kind === "failed") return { kind: "failed", probe: { kind: "failed", error: loaded.error } }
  const host = document.createElement("canvas")
  host.content = "drawable"
  host.width = tilePx
  host.height = tilePx
  host.inert = true
  host.setAttribute("aria-hidden", "true")
  host.style.cssText = hostStyle
  const view = document.createElement("iframe")
  view.setAttribute("drawable", "")
  view.style.cssText = `display:block;border:0;width:${frame.width}px;height:${frame.autoHeight ? autoProbeHeight : frame.height}px`
  applyDoc(view, loaded.doc)
  const ready = nextEvent(view, "load")
  host.append(view)
  document.body.append(host)
  try {
    await ready
    return await snap(host, view, frame)
  } finally {
    await release(host, view)
  }
}

export const makeDrawableCapturer = (server: string | null): Capturer => {
  const workers = Array.from({ length: poolSize }, () => new Worker(new URL("./drawable.worker.ts", import.meta.url), { type: "module" }))
  const waiters = new Map<number, Waiter>()
  const entries = new Map<FrameId, Entry>()
  let jobs = 0
  let turn = 0

  const send = (worker: Worker, message: ToDrawable, transfer: ReadonlyArray<Transferable | ElementImage> = []) =>
    worker.postMessage(message, transfer)

  for (const worker of workers) {
    worker.onmessage = ({ data }: MessageEvent<FromDrawable>) => {
      const waiter = waiters.get(data.job)
      if (waiter === undefined) {
        if (data.kind === "tile") data.bitmap.close()
        return
      }
      waiters.delete(data.job)
      if (data.kind === "tile") waiter.resolve(data.bitmap)
      else waiter.reject(new Error(data.reason))
    }
  }

  const entryOf = (frame: Frame): Entry => {
    const current = entries.get(frame.id)
    if (current !== undefined && current.rev === frame.rev) return current
    if (current !== undefined) send(current.worker, { kind: "drop", key: current.key })
    const worker = workers[turn++ % workers.length]
    if (worker === undefined) throw new Error("drawable has no workers")
    const key = `${frame.id}|${frame.rev}`
    const snapshot = capture(frame, server).catch((error: unknown): Snapshot => ({ kind: "failed", probe: { kind: "failed", error: `load failed: ${String(error)}` } }))
    const ready = snapshot.then((shot) => {
      if (shot.kind === "failed") throw new Error(shot.probe.kind === "failed" ? shot.probe.error : "capture failed")
      send(worker, { kind: "frame", key, width: frame.width, height: shot.height, surface: shot.surface, image: shot.image }, [shot.surface, shot.image])
    })
    ready.catch(() => undefined)
    const fresh = { rev: frame.rev, key, worker, snapshot, ready }
    entries.set(frame.id, fresh)
    return fresh
  }

  return {
    parallel: poolSize * 2,
    probes: 4,
    async tile({ frame, scale, col, row }, signal) {
      if (frame.stale && entries.get(frame.id)?.rev !== frame.rev) return null
      const entry = entryOf(frame)
      await whenSettled(entry.ready, signal)
      if (entries.get(frame.id) !== entry) throw new DOMException(`capture: ${frame.id} was forgotten`, "AbortError")
      const job = ++jobs
      return new Promise<ImageBitmap>((resolve, reject) => {
        waiters.set(job, { resolve, reject })
        signal.addEventListener(
          "abort",
          () => {
            if (!waiters.delete(job)) return
            send(entry.worker, { kind: "cancel", job })
            reject(signal.reason)
          },
          { once: true }
        )
        send(entry.worker, { kind: "tile", job, key: entry.key, scale, col, row })
      })
    },
    async probe(frame) {
      return (await whenSettled(entryOf(frame).snapshot, AbortSignal.timeout(probeTimeoutMs))).probe
    },
    forget(frame) {
      const current = entries.get(frame.id)
      if (current === undefined || current.rev !== frame.rev) return
      entries.delete(frame.id)
      send(current.worker, { kind: "drop", key: current.key })
    },
    close() {
      for (const worker of workers) worker.terminate()
      entries.clear()
      waiters.clear()
    }
  }
}
