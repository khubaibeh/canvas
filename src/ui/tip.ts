import { el, isTyping } from "./dom.ts"
import { type Hint, hintedNode, hintPlace, type HintSide, isKey, type Key, readHint } from "./hint.ts"

interface Cap {
  readonly key: Key
  readonly el: HTMLElement
}

interface Shown {
  readonly node: Element
  text: string
}

const waitMs = 500
const warmMs = 300
const gap = 6
const edge = 8
const opposite: { readonly [K in HintSide]: HintSide } = { above: "below", below: "above", left: "right", right: "left" }
const modifiers: ReadonlySet<string> = new Set(["Shift", "Control", "Alt", "Meta"])

const line = (tag: "span" | "dt" | "dd", className: string, text: string): HTMLElement => {
  const node = el(tag, className)
  node.textContent = text
  return node
}

export const mountTips = (ui: HTMLElement, signal: AbortSignal): void => {
  const tip = el("div", "fb-tip")
  tip.setAttribute("aria-hidden", "true")
  ui.append(tip)
  let caps: ReadonlyArray<Cap> = []
  let held: ReadonlySet<Cap> = new Set()
  let aimed: Element | null = null
  let shown: Shown | null = null
  let timer = 0
  let watch = 0
  let leftAt = Number.NEGATIVE_INFINITY

  const draw = (hint: Hint): void => {
    held = new Set()
    if ("facts" in hint) {
      const list = el("dl", "fb-tip-facts")
      for (const [name, value] of hint.facts) list.append(line("dt", "", name), line("dd", "", value))
      caps = []
      tip.className = "fb-tip fb-tall"
      tip.replaceChildren(list)
      return
    }
    caps = (hint.keys ?? []).map((key) => {
      const node = el("kbd", "")
      node.textContent = key
      return { key, el: node }
    })
    tip.className = `fb-tip${hint.more === undefined ? "" : " fb-tall"}${caps.length === 0 ? "" : " fb-keyed"}`
    tip.replaceChildren(line("span", "fb-tip-name", hint.label))
    if (hint.more !== undefined) tip.append(line("span", "fb-tip-more", hint.more))
    if (caps.length === 0) return
    const keys = el("span", "fb-tip-keys")
    keys.append(...caps.map((cap) => cap.el))
    tip.append(keys)
  }

  const place = (node: Element): void => {
    const { area, side } = hintPlace(node)
    const home = ui.getBoundingClientRect()
    const own = node.getBoundingClientRect()
    const wall = area.getBoundingClientRect()
    const width = tip.offsetWidth
    const height = tip.offsetHeight
    const room = { above: wall.top - home.top - height, below: home.bottom - wall.bottom - height, left: wall.left - home.left - width, right: home.right - wall.right - width }
    const free = [side, opposite[side]].find((at) => room[at] >= gap + edge)
    const at = free ?? "above"
    const from = free === undefined ? own : wall
    const x = at === "left" ? from.left - width - gap : at === "right" ? from.right + gap : own.left + (own.width - width) / 2
    const y = at === "above" ? from.top - height - gap : at === "below" ? from.bottom + gap : own.top + (own.height - height) / 2
    tip.style.left = `${Math.round(Math.max(edge, Math.min(home.width - width - edge, x - home.left)))}px`
    tip.style.top = `${Math.round(Math.max(edge, Math.min(home.height - height - edge, y - home.top)))}px`
    tip.dataset["side"] = at
  }

  const hide = (next: "warm" | "cold"): void => {
    window.clearTimeout(timer)
    window.cancelAnimationFrame(watch)
    if (next === "cold") leftAt = Number.NEGATIVE_INFINITY
    else if (shown !== null) leftAt = performance.now()
    shown = null
    tip.classList.remove("fb-on", "fb-first")
  }

  const follow = (): void => {
    if (shown === null) return
    const hint = shown.node.checkVisibility({ visibilityProperty: true }) ? readHint(shown.node) : null
    if (hint === null) return hide("warm")
    const text = JSON.stringify(hint)
    if (text !== shown.text && held.size === 0) {
      shown.text = text
      draw(hint)
      tip.classList.add("fb-on")
    }
    place(shown.node)
    watch = window.requestAnimationFrame(follow)
  }

  const show = (node: Element, how: "first" | "next"): void => {
    hide("warm")
    const hint = readHint(node)
    if (hint === null) return
    draw(hint)
    place(node)
    tip.classList.add("fb-on")
    tip.classList.toggle("fb-first", how === "first")
    shown = { node, text: JSON.stringify(hint) }
    watch = window.requestAnimationFrame(follow)
  }

  const aim = (node: Element | null): void => {
    if (node === aimed) return
    aimed = node
    hide("warm")
    if (node === null) return
    if (performance.now() - leftAt < warmMs) show(node, "next")
    else timer = window.setTimeout(() => show(node, "first"), waitMs)
  }

  const drop = (): void => hide("cold")

  const capsOf = (event: KeyboardEvent): ReadonlyArray<Cap> => caps.filter((cap) => isKey(cap.key, event))

  window.addEventListener("pointerover", (event) => {
    if (event.pointerType === "touch") return
    const node = hintedNode(event.target)
    aim(ui.contains(node) ? node : null)
  }, { signal })
  document.documentElement.addEventListener("pointerleave", () => aim(null), { signal })
  window.addEventListener("pointerdown", drop, { signal, capture: true })
  window.addEventListener("wheel", drop, { signal, capture: true, passive: true })
  window.addEventListener("blur", drop, { signal })
  window.addEventListener("keydown", (event) => {
    if (shown === null || event.ctrlKey || event.altKey || event.metaKey) return
    const pressed = capsOf(event)
    if (pressed.length === 0 && !modifiers.has(event.key)) return drop()
    held = new Set([...held, ...pressed])
    for (const cap of pressed) cap.el.classList.add("fb-held")
  }, { signal, capture: true })
  window.addEventListener("keyup", (event) => {
    if (shown === null) return
    const released = capsOf(event)
    if (released.length > 0 && !modifiers.has(event.key)) return drop()
    held = new Set([...held].filter((cap) => !released.includes(cap)))
    for (const cap of released) cap.el.classList.remove("fb-held")
  }, { signal, capture: true })
  ui.addEventListener("focusin", (event) => {
    const { target } = event
    if (target instanceof Element && hintedNode(target) === target && !isTyping(target) && target.matches(":focus-visible")) show(target, "next")
  })
  ui.addEventListener("focusout", (event) => {
    if (shown?.node === event.target) drop()
  })
  signal.addEventListener("abort", drop, { once: true })
}
