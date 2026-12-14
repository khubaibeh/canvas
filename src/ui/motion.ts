import type { FrameView, Motion } from "../api.ts"
import { el } from "./dom.ts"
import { icons } from "./icons.ts"

const modes: ReadonlyArray<Motion> = ["auto", "play", "pause"]
const tips: { readonly [K in Motion]: string } = { auto: "Play while on screen", play: "Always play", pause: "Pause" }
const faces: { readonly [K in Motion]: string } = { auto: "Auto", play: icons.play, pause: icons.pause }

export interface MotionSwitch {
  readonly el: HTMLElement
  show(state: { readonly mode: Motion | null; readonly usable: boolean }): void
}

export const makeMotionSwitch = (pick: (mode: Motion) => void): MotionSwitch => {
  const root = el("span", "fb-ms")
  root.setAttribute("role", "group")
  root.setAttribute("aria-label", "Motion")
  const buttons = modes.map((mode) => {
    const node = el("button", "", faces[mode])
    node.type = "button"
    node.title = tips[mode]
    node.setAttribute("aria-label", tips[mode])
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
      modes.forEach((value, index) => {
        const node = buttons[index]
        if (node === undefined) return
        node.setAttribute("aria-pressed", String(value === state.mode))
        node.disabled = !state.usable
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

export const toggledMotion = (frames: ReadonlyArray<FrameView>): Motion =>
  frames.some((frame) => frame.controllable && frame.settings.motion !== "pause") ? "pause" : "play"
