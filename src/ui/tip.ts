import { el } from "./dom.ts"

export type TipLines = readonly [string, ...ReadonlyArray<string>]

export interface Tip {
  aim(target: HTMLElement | null, wait: number, read: () => TipLines | null): void
  hide(): void
}

const gap = 8
const warmMs = 300

export const makeTip = (layer: HTMLElement, panel: HTMLElement, signal: AbortSignal): Tip => {
  const tip = el("div", "fb-tip")
  tip.setAttribute("aria-hidden", "true")
  layer.append(tip)
  let aimed: HTMLElement | null = null
  let timer = 0
  let seenAt = Number.NEGATIVE_INFINITY

  const place = (target: HTMLElement): void => {
    const area = layer.getBoundingClientRect()
    const side = panel.getBoundingClientRect()
    const box = target.getBoundingClientRect()
    const beside = side.right - area.left + gap
    const above = beside + tip.offsetWidth > area.width - gap
    const left = above ? side.right - area.left - tip.offsetWidth - gap : beside
    const top = box.top - area.top + (above ? -tip.offsetHeight - gap / 2 : (box.height - tip.offsetHeight) / 2)
    tip.style.left = `${Math.round(Math.max(gap, left))}px`
    tip.style.top = `${Math.round(Math.max(gap, Math.min(area.height - tip.offsetHeight - gap, top)))}px`
    tip.classList.toggle("fb-above", above)
  }

  const hide = (): void => {
    window.clearTimeout(timer)
    if (tip.classList.contains("fb-on")) seenAt = performance.now()
    tip.classList.remove("fb-on")
    aimed = null
  }
  signal.addEventListener("abort", hide, { once: true })

  return {
    aim(target, wait, read) {
      if (target === aimed) return
      hide()
      aimed = target
      if (target === null) return
      const show = (): void => {
        const lines = read()
        if (lines === null) return
        tip.replaceChildren(
          ...lines.map((line) => {
            const node = el("span", "")
            node.textContent = line
            return node
          })
        )
        place(target)
        tip.classList.add("fb-on")
      }
      timer = window.setTimeout(show, performance.now() - seenAt < warmMs ? 0 : wait)
    },
    hide
  }
}
