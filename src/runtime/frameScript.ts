import type { Still } from "../api.ts"

export const frameKey = "__frameboard"
export const messageTag = "frameboard"

export type Command =
  | { readonly kind: "freeze"; readonly still: Still }
  | { readonly kind: "play" }
  | { readonly kind: "pause" }
  | { readonly kind: "restart" }
  | { readonly kind: "seek"; readonly ms: number }
  | { readonly kind: "setState"; readonly name: string | null }

export type Report =
  | { readonly kind: "hello" }
  | { readonly kind: "ready"; readonly width: number; readonly height: number }
  | { readonly kind: "motion"; readonly moves: boolean }
  | { readonly kind: "error"; readonly message: string }
  | { readonly kind: "key"; readonly key: string }
  | { readonly kind: "press" }
  | {
      readonly kind: "wheel"
      readonly dx: number
      readonly dy: number
      readonly mode: number
      readonly x: number
      readonly y: number
      readonly ctrl: boolean
      readonly meta: boolean
      readonly shift: boolean
    }

export type ScriptMode = "capture" | "live"

export interface Measure {
  readonly moves: boolean
  readonly width: number
  readonly height: number
  readonly errors: ReadonlyArray<string>
}

interface Options {
  readonly state: string | null
  readonly mode: ScriptMode
  readonly key: string
  readonly tag: string
}

const install = (options: Options): void => {
  const loopWindowMs = 300
  const loopCalls = 5
  const intervalMaxMs = 10000
  const resizeNotice = "ResizeObserver loop"
  const raf = window.requestAnimationFrame.bind(window)
  const setTimer = window.setTimeout.bind(window)
  const setLoop = window.setInterval.bind(window)
  const clearLoop = window.clearInterval.bind(window)
  const stamps: Array<number> = []
  const intervals = new Set<number>()
  const heldFrames: Array<FrameRequestCallback> = []
  const heldTimers: Array<() => void> = []
  const pausedAnimations = new Set<Animation>()
  const pausedMedia = new Set<HTMLMediaElement>()
  const errors: Array<string> = []
  let paused = false

  const setState = (name: string | null): void => {
    const root = document.documentElement
    if (name === null) delete root.dataset.state
    else root.dataset.state = name
  }

  if (options.state !== null) {
    const initial = options.state
    if (document.documentElement !== null) setState(initial)
    else {
      const watcher = new MutationObserver(() => {
        if (document.documentElement === null) return
        watcher.disconnect()
        setState(initial)
      })
      watcher.observe(document, { childList: true })
    }
  }

  const post = (report: Report): void => {
    if (options.mode === "live" && window.parent !== window) window.parent.postMessage({ [options.tag]: report }, "*")
  }

  const fail = (message: string): void => {
    errors.push(message)
    post({ kind: "error", message })
  }

  window.addEventListener("error", (event) => {
    const message = event.message || "unknown error"
    if (!message.startsWith(resizeNotice)) fail(message)
  })
  window.addEventListener("unhandledrejection", (event) => fail(`unhandled rejection: ${String(event.reason)}`))

  const capture = options.mode === "capture"
  if (capture) {
    let seed = 0x2f6b1d35
    Math.random = () => {
      seed = (seed + 0x6d2b79f5) | 0
      let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
      return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
    }
  }

  const guard = (handler: TimerHandler, hold: boolean, repeat: boolean): TimerHandler =>
    typeof handler === "function"
      ? (...args: Array<unknown>) => {
          if (hold) return
          if (!paused) handler(...args)
          else if (!repeat) heldTimers.push(() => handler(...args))
        }
      : handler

  window.requestAnimationFrame = (callback) => {
    stamps.push(performance.now())
    if (stamps.length > 32) stamps.shift()
    return raf((time) => {
      if (paused) heldFrames.push(callback)
      else callback(capture ? 0 : time)
    })
  }
  window.setTimeout = ((handler: TimerHandler, delay?: number, ...args: Array<unknown>) =>
    setTimer(guard(handler, capture && (delay ?? 0) >= loopWindowMs, false), delay, ...args)) as typeof window.setTimeout
  window.setInterval = ((handler: TimerHandler, delay?: number, ...args: Array<unknown>) => {
    const id = setLoop(guard(handler, capture, true), delay, ...args)
    if ((delay ?? 0) <= intervalMaxMs) intervals.add(id)
    return id
  }) as typeof window.setInterval
  window.clearInterval = (id) => {
    if (typeof id === "number") intervals.delete(id)
    clearLoop(id)
  }

  const media = (): Array<HTMLMediaElement> => Array.from(document.querySelectorAll<HTMLMediaElement>("video, audio"))

  const endOf = (animation: Animation): number => {
    const end = animation.effect?.getComputedTiming().endTime
    return typeof end === "number" ? end : 0
  }

  const timeFor = (end: number, still: Still): number => {
    if (still === "start") return 0
    if (still === "end") return Number.isFinite(end) ? end : 0
    return Number.isFinite(end) ? Math.min(still, end) : still
  }

  const seek = (still: Still): void => {
    for (const animation of document.getAnimations()) {
      animation.currentTime = timeFor(endOf(animation), still)
      if (!paused || animation.playState !== "running") continue
      animation.pause()
      pausedAnimations.add(animation)
    }
    for (const item of media()) item.currentTime = timeFor(item.duration * 1000, still) / 1000
  }

  const pause = (): void => {
    if (paused) return
    paused = true
    for (const animation of document.getAnimations()) {
      if (animation.playState !== "running") continue
      animation.pause()
      pausedAnimations.add(animation)
    }
    for (const item of media()) {
      if (item.paused) continue
      item.pause()
      pausedMedia.add(item)
    }
  }

  const play = (): void => {
    if (!paused) return
    paused = false
    for (const animation of pausedAnimations) animation.play()
    pausedAnimations.clear()
    for (const item of pausedMedia) void item.play().catch(() => undefined)
    pausedMedia.clear()
    for (const timer of heldTimers.splice(0)) setTimer(timer, 0)
    for (const callback of heldFrames.splice(0)) window.requestAnimationFrame(callback)
  }

  const moving = (): boolean => {
    const now = performance.now()
    return (
      document.getAnimations().some((animation) => endOf(animation) === Infinity) ||
      media().some((item) => !item.paused || item.autoplay) ||
      intervals.size > 0 ||
      stamps.filter((at) => now - at < loopWindowMs).length >= loopCalls
    )
  }

  const measure = (): { readonly width: number; readonly height: number } => {
    const root = document.documentElement
    const box = root.getBoundingClientRect()
    const overflow = root.scrollHeight > root.clientHeight ? root.scrollHeight : 0
    return { width: Math.ceil(box.width) || root.scrollWidth, height: Math.max(Math.ceil(box.height), overflow) || root.scrollHeight }
  }

  const settle = async (): Promise<void> => {
    const wait = loopWindowMs - performance.now()
    if (wait > 0) await new Promise((done) => setTimer(done, wait))
    await document.fonts.ready
    await Promise.allSettled(Array.from(document.images, (image) => image.decode()))
  }

  const freeze = async (still: Still): Promise<Measure> => {
    await settle()
    const moves = moving()
    paused = true
    for (const animation of document.getAnimations()) animation.pause()
    for (const item of media()) item.pause()
    seek(still)
    return { moves, ...measure(), errors: [...errors] }
  }

  const run = (command: Command): void => {
    switch (command.kind) {
      case "freeze":
        void freeze(command.still)
        return
      case "play":
        return play()
      case "pause":
        return pause()
      case "restart":
        return seek("start")
      case "seek":
        return seek(command.ms)
      case "setState":
        return setState(command.name)
    }
  }

  const parse = (value: unknown): Command | null => {
    if (typeof value !== "object" || value === null || !("kind" in value)) return null
    switch (value.kind) {
      case "play":
      case "pause":
      case "restart":
        return { kind: value.kind }
      case "seek":
        return "ms" in value && typeof value.ms === "number" ? { kind: "seek", ms: value.ms } : null
      case "setState":
        return "name" in value && (typeof value.name === "string" || value.name === null) ? { kind: "setState", name: value.name } : null
      case "freeze":
        return "still" in value && (value.still === "start" || value.still === "end" || typeof value.still === "number")
          ? { kind: "freeze", still: value.still }
          : null
      default:
        return null
    }
  }

  Reflect.set(window, options.key, { freeze, run })

  if (options.mode !== "live") return

  const bare = document.createElement("style")
  bare.textContent = "html{scrollbar-width:none}"
  const head = document.head ?? document.documentElement
  head.append(bare)

  const scrolls = (start: EventTarget | null, dx: number, dy: number): boolean => {
    const top = document.scrollingElement
    let node: Element | null = start instanceof Element ? start : top
    while (node !== null) {
      const root = node === top
      const style = getComputedStyle(node)
      const alongY = root || /auto|scroll/.test(style.overflowY)
      const alongX = root || /auto|scroll/.test(style.overflowX)
      if (alongY && dy !== 0 && (dy > 0 ? node.scrollTop + node.clientHeight < node.scrollHeight - 1 : node.scrollTop > 0)) return true
      if (alongX && dx !== 0 && (dx > 0 ? node.scrollLeft + node.clientWidth < node.scrollWidth - 1 : node.scrollLeft > 0)) return true
      if (root) return false
      node = node.parentElement ?? top
    }
    return false
  }

  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape") post({ kind: "key", key: "Escape" })
    },
    true
  )
  window.addEventListener("pointerdown", () => post({ kind: "press" }), true)
  window.addEventListener(
    "wheel",
    (event) => {
      const zoom = event.ctrlKey || event.metaKey
      if (!zoom && scrolls(event.target, event.deltaX, event.deltaY)) return
      event.preventDefault()
      post({
        kind: "wheel",
        dx: event.deltaX,
        dy: event.deltaY,
        mode: event.deltaMode,
        x: event.clientX,
        y: event.clientY,
        ctrl: event.ctrlKey,
        meta: event.metaKey,
        shift: event.shiftKey
      })
    },
    { passive: false, capture: true }
  )

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || typeof event.data !== "object" || event.data === null) return
    const command = parse(Reflect.get(event.data, options.tag))
    if (command !== null) run(command)
  })
  post({ kind: "hello" })
  const start = async (): Promise<void> => {
    await document.fonts.ready
    post({ kind: "ready", ...measure() })
    await settle()
    post({ kind: "motion", moves: moving() })
  }
  if (document.readyState === "complete") void start()
  else window.addEventListener("load", () => void start(), { once: true })
}

export const frameScript = (state: string | null, mode: ScriptMode): string =>
  `(${install.toString()})(${JSON.stringify({ state, mode, key: frameKey, tag: messageTag }).replaceAll("<", "\\u003c")})`

export const captureRev = ((text: string): string => {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index++) hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193)
  return (hash >>> 0).toString(36)
})(frameScript(null, "capture"))

export const frameScriptTag = (state: string | null, mode: ScriptMode): string => `<script>${frameScript(state, mode)}</script>`

export const injectHead = (html: string, markup: string): string => {
  for (const pattern of [/<head\b[^>]*>/i, /<html\b[^>]*>/i, /<!doctype[^>]*>/i]) {
    const match = pattern.exec(html)
    if (match !== null) return html.slice(0, match.index + match[0].length) + markup + html.slice(match.index + match[0].length)
  }
  return markup + html
}
