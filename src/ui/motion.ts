import type { FrameView, Motion } from "../api.ts"
import { el } from "./dom.ts"
import { nameControl, type NameHint, setHint } from "./hint.ts"
import { icons } from "./icons.ts"

const modes: ReadonlyArray<Motion> = ["auto", "play", "pause"]
const names: { readonly [K in Motion]: string } = { auto: "Play while on screen", play: "Always play", pause: "Pause" }
const blocked: NameHint = { label: "Can't control motion", more: "Works only for pages on this site" }
const faces: { readonly [K in Motion]: string } = { auto: "Auto", play: icons.play, pause: icons.pause }

export const nextMotion = (mode: Motion | null): Motion => (mode === "pause" ? "play" : "pause")

export interface MotionSwitch {
  readonly el: HTMLElement
  show(state: { readonly mode: Motion | null; readonly usable: boolean; readonly keyed: boolean }): void
}

export const makeMotionSwitch = (pick: (mode: Motion) => void): MotionSwitch => {
  const root = el("span", "fb-ms")
  root.setAttribute("role", "group")
  root.setAttribute("aria-label", "Motion")
  const buttons = modes.map((mode) => {
    const node = el("button", "", faces[mode])
    node.type = "button"
    node.setAttribute("aria-pressed", "false")
    node.addEventListener("click", (event) => {
      event.stopPropagation()
      pick(mode)
    })
    root.append(node)
    return node
  })
  return {
    el: root,
    show(state) {
      const next = nextMotion(state.mode)
      setHint(root, state.usable ? null : blocked)
      modes.forEach((value, index) => {
        const node = buttons[index]
        if (node === undefined) return
        node.setAttribute("aria-pressed", String(value === state.mode))
        node.disabled = !state.usable
        nameControl(node, { label: names[value], keys: state.keyed && value === next ? ["K"] : [] })
        if (!state.usable) setHint(node, null)
      })
    }
  }
}

export const commonMotion = (frames: ReadonlyArray<FrameView>): Motion | null => {
  const usable = frames.filter((frame) => frame.controllable)
  const first = usable[0]
  if (first === undefined) return null
  return usable.every((frame) => frame.settings.motion === first.settings.motion) ? first.settings.motion : null
}

export const anyControllable = (frames: ReadonlyArray<FrameView>): boolean => frames.some((frame) => frame.controllable)

export const toggledMotion = (frames: ReadonlyArray<FrameView>): Motion => nextMotion(commonMotion(frames))
