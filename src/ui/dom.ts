export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, html = ""): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag)
  node.className = className
  if (html !== "") node.innerHTML = html
  return node
}

export const button = (className: string, html: string, label: string, action: string): HTMLButtonElement => {
  const node = el("button", className, html)
  node.type = "button"
  node.title = label
  node.setAttribute("aria-label", label)
  node.dataset["a"] = action
  return node
}

export const actionOf = (event: Event): string | null => {
  const target = event.target
  if (!(target instanceof Element)) return null
  const node = target.closest<HTMLElement>("[data-a]")
  return node === null ? null : (node.dataset["a"] ?? null)
}

export const watchSize = (node: Element, signal: AbortSignal, changed: () => void): void => {
  const observer = new ResizeObserver(changed)
  observer.observe(node)
  signal.addEventListener("abort", () => observer.disconnect(), { once: true })
}

export const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || target.matches("input, textarea, select"))
