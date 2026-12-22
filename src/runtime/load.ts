import type { Frame } from "../board/frame.ts"
import { frameScriptTag, injectHead, type ScriptMode } from "./frameScript.ts"

export type FrameDoc = { readonly kind: "src"; readonly src: string; readonly allow: string } | { readonly kind: "srcdoc"; readonly html: string }

export type Loaded = { readonly kind: "doc"; readonly doc: FrameDoc } | { readonly kind: "failed"; readonly error: string }

const designAllow =
  "accelerometer; autoplay; camera; clipboard-read; clipboard-write; display-capture; encrypted-media; fullscreen; geolocation; gyroscope; microphone; midi; screen-wake-lock; web-share"

const escapeAttr = (text: string): string => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;")

const designSrc = (server: string, file: string, frame: Frame, mode: ScriptMode): string => {
  const query = new URLSearchParams({ fb: mode, rev: frame.rev })
  if (frame.state !== null) query.set("state", frame.state)
  return `${server}/_designs/${file}?${query}`
}

const fetchDoc = async (url: string, frame: Frame, mode: ScriptMode, signal: AbortSignal): Promise<Loaded> => {
  const response = await fetch(url, { cache: "no-cache", signal }).catch((error: unknown) => error)
  if (!(response instanceof Response)) return { kind: "failed", error: `load failed: ${String(response)}` }
  if (!response.ok) return { kind: "failed", error: `${response.status} ${response.statusText || "error"}` }
  const html = injectHead(await response.text(), `<base href="${escapeAttr(url)}">${frameScriptTag(frame.state, mode)}`)
  return { kind: "doc", doc: { kind: "srcdoc", html } }
}

export const loadDoc = (frame: Frame, mode: ScriptMode, server: string | null, signal: AbortSignal): Promise<Loaded> => {
  const origin = frame.origin
  switch (origin.kind) {
    case "design":
      if (server !== null) return Promise.resolve({ kind: "doc", doc: { kind: "src", src: designSrc(server, origin.file, frame, mode), allow: designAllow } })
      return fetchDoc(new URL(origin.url, location.href).href, frame, mode, signal)
    case "same":
      return fetchDoc(new URL(origin.url, location.href).href, frame, mode, signal)
    case "external":
      return Promise.resolve({ kind: "doc", doc: { kind: "src", src: origin.url, allow: "" } })
    case "inline":
      return Promise.resolve({ kind: "doc", doc: { kind: "srcdoc", html: injectHead(origin.html, frameScriptTag(frame.state, mode)) } })
  }
}

export const applyDoc = (iframe: HTMLIFrameElement, doc: FrameDoc): void => {
  if (doc.kind === "src") {
    iframe.removeAttribute("srcdoc")
    iframe.allow = doc.allow
    iframe.src = doc.src
  } else {
    iframe.removeAttribute("src")
    iframe.srcdoc = doc.html
  }
}
