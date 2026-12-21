const keyNames = {
  "−": "-",
  "+": "+",
  "[": "[",
  "1": "1",
  "2": "2",
  "←": "ArrowLeft",
  "→": "ArrowRight",
  "↑": "ArrowUp",
  "↓": "ArrowDown",
  Enter: "Enter",
  Esc: "Escape",
  Shift: "Shift",
  F: "f",
  I: "i",
  K: "k",
  R: "r",
  T: "t"
} as const

export type Key = keyof typeof keyNames
export type HintSide = "above" | "below" | "left" | "right"

export interface NameHint {
  readonly label: string
  readonly keys?: ReadonlyArray<Key>
  readonly more?: string
}

export interface FactsHint {
  readonly facts: ReadonlyArray<readonly [string, string]>
}

export type Hint = NameHint | FactsHint

const hints = new WeakMap<Element, () => Hint | null>()
const sides = new WeakMap<Element, HintSide>()

const closest = (from: Element | null, known: { has(node: Element): boolean }): Element | null => {
  let node = from
  while (node !== null && !known.has(node)) node = node.parentElement
  return node
}

export const setHint = (node: Element, hint: Hint | null | (() => Hint | null)): void => {
  if (hint === null) hints.delete(node)
  else hints.set(node, typeof hint === "function" ? hint : () => hint)
}

export const setHintSide = (area: Element, side: HintSide): void => {
  sides.set(area, side)
}

export const nameControl = (node: Element, hint: NameHint): void => {
  setHint(node, hint)
  node.setAttribute("aria-label", hint.label)
  const keys = hint.keys ?? []
  if (keys.length === 0) node.removeAttribute("aria-keyshortcuts")
  else node.setAttribute("aria-keyshortcuts", keys.map((key) => (key === "+" ? "Plus" : keyNames[key])).join("+"))
}

export const isCut = (node: Element): boolean => node.scrollWidth > node.clientWidth

export const setCutHint = (node: Element): void => setHint(node, () => (isCut(node) ? { label: node.textContent ?? "" } : null))

export const hintedNode = (target: EventTarget | null): Element | null => closest(target instanceof Element ? target : null, hints)

export const readHint = (node: Element): Hint | null => hints.get(node)?.() ?? null

export const hintPlace = (node: Element): { readonly area: Element; readonly side: HintSide } => {
  const area = closest(node, sides) ?? node
  return { area, side: sides.get(area) ?? "above" }
}

export const isKey = (key: Key, event: KeyboardEvent): boolean => {
  const pressed = event.code.startsWith("Digit") ? event.code.slice(5) : event.key === "=" ? "+" : event.key
  return pressed.toLowerCase() === keyNames[key].toLowerCase()
}
