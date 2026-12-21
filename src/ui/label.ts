import type { FrameView } from "../api.ts"
import type { NameHint } from "./hint.ts"

const numericSize = /^(\d+)x(auto|\d+)$/

const sizeLabel = (size: string): string => {
  const match = numericSize.exec(size)
  if (match === null) return size
  const [, width, height] = match
  return height === "auto" ? `${width} wide` : `${width} × ${height}`
}

export const variantLabel = (view: FrameView): string =>
  [view.variant?.state, view.variant?.size === undefined ? undefined : sizeLabel(view.variant.size)]
    .filter((part): part is string => part !== undefined && part !== "")
    .join(" · ")

export const frameLabel = (view: FrameView): string => {
  const suffix = variantLabel(view)
  return suffix === "" ? view.title : `${view.title} · ${suffix}`
}

export const errorTitle = (view: FrameView): string => (view.failed ? "Failed to load" : "Page error")

export const changedHint: NameHint = { label: "File changed", more: "Reload to see it" }

export const statusHint = (view: FrameView): NameHint | null => {
  if (view.error !== null) return { label: errorTitle(view), more: view.error }
  return view.status === "changed" ? changedHint : null
}

export const showsSize = (view: FrameView): boolean => {
  const match = numericSize.exec(view.variant?.size ?? "")
  return match !== null && match[1] === String(view.width) && match[2] === String(view.height)
}
