import type { App, FrameView, SectionView } from "../api.ts"
import { type DockMode, makeDock } from "./dock.ts"
import { el, watchSize } from "./dom.ts"
import { icons } from "./icons.ts"
import { frameLabel, showsSize, variantLabel } from "./label.ts"
import type { Pick, UiState } from "./state.ts"
import { makeTip, type TipLines } from "./tip.ts"

export interface FrameListPlace {
  readonly kind: "board" | "full"
  chosen(): ReadonlySet<string>
  pick(id: string, how: Pick): void
  filter(matches: ReadonlySet<string> | null): void
  changed(mode: DockMode): void
}

export interface FrameList {
  readonly mode: DockMode
  pin(): void
  close(): void
  toggle(): void
  search(): void
}

type Shape = "desktop" | "tablet" | "mobile"

interface Group {
  readonly key: string
  readonly title: string
  readonly frames: ReadonlyArray<FrameView>
}

interface Part {
  readonly section: SectionView
  readonly groups: ReadonlyArray<Group>
}

interface Name {
  readonly label: string
  readonly run: string
}

interface Flag {
  readonly kind: "changed" | "error"
  readonly lines: TipLines
}

interface Line {
  readonly el: HTMLButtonElement
  readonly name: HTMLElement
  readonly label: string
  readonly full: string
  readonly flag: HTMLElement
  shown: Flag | null
}

interface Row extends Line {
  readonly size: HTMLElement
  readonly text: string
  readonly run: string
}

interface Fold {
  readonly key: string
  readonly el: HTMLElement
  readonly head: Line
  readonly count: HTMLElement
  readonly ids: ReadonlyArray<string>
  readonly kind: "section" | "screen"
}

const nameWaitMs = 400
const flagWaitMs = 120
const revealPad = 24

const shapeOf = (view: FrameView): Shape => (view.width >= 1024 ? "desktop" : view.width >= 600 ? "tablet" : "mobile")

const sizeText = (view: FrameView): string => `${view.width}\u202f×\u202f${view.height}`

const outline = (app: App): ReadonlyArray<Part> => {
  const views = new Map(app.frames().map((view) => [view.id, view]))
  return app.sections().map((section) => {
    const sources = new Map<string, FrameView[]>()
    for (const id of section.frames) {
      const view = views.get(id)
      if (view === undefined) continue
      const found = sources.get(view.source)
      if (found === undefined) sources.set(view.source, [view])
      else found.push(view)
    }
    return {
      section,
      groups: [...sources].map(([source, frames]) => ({ key: `${section.id}/${source}`, title: frames[0]?.title ?? source, frames }))
    }
  })
}

const shapeKey = (parts: ReadonlyArray<Part>): string =>
  JSON.stringify(parts.map(({ section, groups }) => [section.id, section.title, groups.map((group) => group.frames.map((view) => [view.id, view.title, view.variant, shapeOf(view), showsSize(view)]))]))

const namesOf = (frames: ReadonlyArray<FrameView>): ReadonlyArray<Name> => {
  const states = frames.map((view) => view.variant?.state ?? "")
  if (new Set(states).size < 2) return frames.map((view) => ({ label: variantLabel(view), run: "" }))
  const clear = new Set(frames.map((view, i) => `${states[i]} ${shapeOf(view)}`)).size === frames.length
  return frames.map((view) => ({ label: clear ? (view.variant?.state ?? "") : variantLabel(view), run: view.variant?.size ?? "" }))
}

const errorTitle = (view: FrameView): string => (view.failed ? "Failed to load" : "Page error")

const changedFlag: Flag = { kind: "changed", lines: ["File changed", "Reload to see it"] }

const flagOf = (view: FrameView): Flag | null => {
  if (view.error !== null) return { kind: "error", lines: [errorTitle(view), view.error] }
  return view.status === "changed" ? changedFlag : null
}

const groupFlagOf = (views: ReadonlyArray<FrameView>): Flag | null => {
  const broken = views.filter((view) => view.error !== null)
  const [first, ...rest] = broken
  if (first === undefined) return views.some((view) => view.status === "changed") ? changedFlag : null
  if (rest.length === 0) return { kind: "error", lines: [errorTitle(first), variantLabel(first)] }
  return { kind: "error", lines: [`${broken.length} frames ${broken.every((view) => view.failed) ? "failed to load" : "have errors"}`] }
}

const sameFlag = (a: Flag | null, b: Flag | null): boolean => a?.kind === b?.kind && a?.lines.join("\n") === b?.lines.join("\n")

const mark = (node: HTMLElement, label: string, words: ReadonlyArray<string>): void => {
  const lower = label.toLowerCase()
  const spans = words
    .map((word) => ({ from: lower.indexOf(word), size: word.length }))
    .filter(({ from }) => from >= 0)
    .sort((a, b) => a.from - b.from)
  const parts: Array<string | HTMLElement> = []
  let at = 0
  for (const { from, size } of spans) {
    const start = Math.max(from, at)
    const end = from + size
    if (start >= end) continue
    const hit = el("mark", "")
    hit.textContent = label.slice(start, end)
    parts.push(label.slice(at, start), hit)
    at = end
  }
  node.replaceChildren(...parts, label.slice(at))
}

export const mountFrameList = (
  layer: HTMLElement,
  app: App,
  state: UiState,
  toggle: HTMLButtonElement,
  place: FrameListPlace,
  signal: AbortSignal
): FrameList => {
  const panel = el("aside", `fb-list fb-list-${place.kind} fb-panel`)
  panel.setAttribute("aria-label", "Frames")
  const search = el("label", "fb-search", icons.search)
  const input = el("input", "")
  input.placeholder = "Search frames"
  input.autocomplete = "off"
  input.spellcheck = false
  input.setAttribute("aria-label", "Search frames")
  search.append(input, el("kbd", "", "/"))
  const tree = el("div", "fb-tree")
  const body = el("div", "")
  const none = el("div", "fb-none", "No frame matches")
  tree.append(body)
  panel.append(...(place.kind === "board" ? [tree, search] : [search, tree]))
  layer.append(panel)
  const tip = makeTip(layer, panel, signal)

  let built = ""
  let words: ReadonlyArray<string> = []
  let matches: ReadonlySet<string> | null = null
  let active: Row | null = null
  let chosen: ReadonlySet<string> = new Set()
  let rows = new Map<string, Row>()
  let folds: ReadonlyArray<Fold> = []
  let lines = new Map<Element, Line>()

  const makeLine = (className: string, label: string, full: string): Line => {
    const node = el("button", className)
    node.type = "button"
    const name = el("span", "fb-nm")
    name.textContent = label
    const flag = el("span", "fb-flag")
    flag.hidden = true
    const line: Line = { el: node, name, label, full, flag, shown: null }
    lines.set(node, line)
    return line
  }

  const showFlag = (line: Line, flag: Flag | null): void => {
    if (sameFlag(line.shown, flag)) return
    line.shown = flag
    line.flag.hidden = flag === null
    line.flag.className = flag === null ? "fb-flag" : `fb-flag fb-${flag.kind}`
    line.flag.innerHTML = flag === null ? "" : flag.kind === "error" ? icons.failed : icons.edited
    line.el.setAttribute("aria-label", [line.full, ...(flag?.lines ?? [])].join(", "))
    if (line.el.matches(":hover")) tip.hide()
  }

  const makeRow = (view: FrameView, { label, run }: Name, section: SectionView): HTMLElement => {
    const full = frameLabel(view)
    const line = makeLine("fb-row", label, full)
    line.el.dataset["id"] = view.id
    line.el.setAttribute("aria-label", full)
    const size = el("span", "fb-mt")
    line.el.append(el("span", "fb-lead", icons[shapeOf(view)]), line.name)
    if (label !== variantLabel(view) || !showsSize(view)) line.el.append(size)
    line.el.append(line.flag)
    rows.set(view.id, Object.assign(line, { size, run, text: `${full} ${shapeOf(view)} ${section.title}`.toLowerCase() }))
    return line.el
  }

  const makeFold = (kind: Fold["kind"], key: string, title: string, ids: ReadonlyArray<string>, kids: ReadonlyArray<HTMLElement>): Fold => {
    const node = el("div", kind === "section" ? "fb-sec" : "fb-grp")
    const head = makeLine(kind === "section" ? "fb-sh" : "fb-row fb-gh", title, title)
    const caret = el("span", "fb-caret", icons.caret)
    const count = el("span", "fb-n")
    if (kind === "section") head.el.append(head.name, caret, count)
    else {
      caret.classList.add("fb-lead")
      head.el.append(caret, head.name, count, head.flag)
    }
    head.el.addEventListener("click", () => {
      if (words.length > 0) return
      if (place.kind === "board" && !state.folded.has(key) && panel.matches(":hover")) panel.style.minHeight = `${panel.offsetHeight}px`
      state.toggleFold(key)
    })
    const outer = el("div", "fb-kids")
    const inner = el("div", "")
    inner.append(...kids)
    outer.append(inner)
    node.append(head.el, outer)
    return { key, el: node, head, count, ids, kind }
  }

  const build = (parts: ReadonlyArray<Part>): void => {
    rows = new Map()
    lines = new Map()
    active = null
    const made: Array<Fold> = []
    body.replaceChildren(
      ...parts.map(({ section, groups }) => {
        const kids = groups.map((group) => {
          const [only, ...more] = group.frames
          if (only !== undefined && more.length === 0) return makeRow(only, { label: frameLabel(only), run: "" }, section)
          const names = namesOf(group.frames)
          const own = group.frames.flatMap((view, i) => (names[i] === undefined ? [] : [makeRow(view, names[i], section)]))
          const fold = makeFold("screen", group.key, group.title, group.frames.map((view) => view.id), own)
          made.push(fold)
          return fold.el
        })
        const fold = makeFold("section", section.id, section.title, section.frames, kids)
        made.push(fold)
        return fold.el
      }),
      none
    )
    folds = made
  }

  const edges = (): void => {
    const most = tree.scrollHeight - tree.clientHeight
    tree.classList.toggle("fb-up", tree.scrollTop > 1)
    tree.classList.toggle("fb-down", tree.scrollTop < most - 1)
  }

  const bring = (node: HTMLElement): void => {
    const area = tree.getBoundingClientRect()
    const box = node.getBoundingClientRect()
    const over = area.top + revealPad - box.top
    const under = box.bottom - area.bottom + revealPad
    if (over > 0) tree.scrollTop -= over
    else if (under > 0) tree.scrollTop += under
  }

  const isFolded = (row: Row): boolean => words.length === 0 && row.el.closest(".fb-closed") !== null

  const reveal = (id: string | undefined): void => {
    const row = id === undefined ? undefined : rows.get(id)
    if (row === undefined) return
    const closed = folds.findLast((fold) => state.folded.has(fold.key) && fold.el.contains(row.el))
    bring(words.length === 0 && closed !== undefined ? closed.head.el : row.el)
  }

  const setActive = (row: Row | null): void => {
    active?.el.classList.remove("fb-act")
    active = row
    if (row === null) return
    row.el.classList.add("fb-act")
    bring(row.el)
  }

  const paintFolds = (): void => {
    for (const fold of folds) {
      const closed = state.folded.has(fold.key)
      fold.el.classList.toggle("fb-closed", closed)
      fold.head.el.setAttribute("aria-expanded", String(words.length > 0 || !closed))
    }
  }

  const paintChosen = (): void => {
    chosen = place.chosen()
    for (const [id, row] of rows) {
      row.el.classList.toggle("fb-sel", chosen.has(id))
      row.el.setAttribute("aria-pressed", String(chosen.has(id)))
    }
    for (const fold of folds) fold.head.el.classList.toggle("fb-has", fold.ids.some((id) => chosen.has(id)))
  }

  const paintFrames = (): void => {
    for (const [id, row] of rows) {
      const view = app.frame(id)
      if (view === null) continue
      const size = sizeText(view)
      if (row.size.textContent !== size) row.size.textContent = size
      showFlag(row, flagOf(view))
    }
    for (const fold of folds) if (fold.kind === "screen") showFlag(fold.head, groupFlagOf(fold.ids.flatMap((id) => app.frame(id) ?? [])))
  }

  const release = (): void => {
    panel.style.minHeight = ""
  }

  const publish = (): void => place.filter(dock.mode === "closed" ? null : matches)

  const filter = (): void => {
    words = input.value.trim().toLowerCase().split(/\s+/).filter((word) => word !== "")
    panel.classList.toggle("fb-finding", words.length > 0)
    const found = new Set<string>()
    for (const [id, row] of rows) {
      const hit = words.every((word) => row.text.includes(word))
      if (hit) found.add(id)
      row.el.hidden = !hit
      mark(row.name, row.label, hit ? words : [])
    }
    for (const fold of folds) {
      const seen = fold.ids.flatMap((id) => (found.has(id) ? (rows.get(id) ?? []) : []))
      fold.el.hidden = seen.length === 0
      fold.count.textContent = String(seen.length)
      if (fold.kind === "section") continue
      mark(fold.head.name, fold.head.label, words)
      seen.forEach((row, i) => row.el.classList.toggle("fb-gap", i > 0 && seen[i - 1]?.run !== row.run))
    }
    none.hidden = found.size > 0 || rows.size === 0
    matches = words.length === 0 ? null : found
    paintFolds()
    release()
    tip.hide()
    setActive(words.length === 0 ? null : ([...rows.values()].find((row) => !row.el.hidden) ?? null))
    edges()
    publish()
  }

  const clearSearch = (): void => {
    if (input.value === "") return
    input.value = ""
    filter()
  }

  const sync = (): void => {
    const parts = outline(app)
    const next = shapeKey(parts)
    if (next !== built) {
      built = next
      build(parts)
      paintChosen()
      filter()
    }
    paintFrames()
  }

  const dock = makeDock(
    panel,
    toggle,
    {
      opening() {
        clearSearch()
        edges()
        reveal([...chosen].at(-1))
      },
      changed(mode) {
        if (mode === "closed") {
          release()
          tip.hide()
          state.setPeek(null)
        }
        publish()
        place.changed(mode)
      }
    },
    signal
  )

  tree.addEventListener("click", (event) => {
    if (event.detail > 0 && document.activeElement instanceof HTMLElement && tree.contains(document.activeElement)) document.activeElement.blur()
    const target = event.target
    const id = target instanceof Element ? target.closest<HTMLElement>("[data-id]")?.dataset["id"] : undefined
    if (id !== undefined) place.pick(id, event.shiftKey || event.metaKey || event.ctrlKey ? "toggle" : "replace")
  })
  tree.addEventListener("pointerover", (event) => {
    const target = event.target
    const line = target instanceof Element ? lines.get(target.closest("button") ?? tree) : undefined
    if (active !== null && words.length === 0) setActive(null)
    state.setPeek(line?.el.dataset["id"] ?? null)
    if (line === undefined) return tip.aim(null, 0, () => null)
    if (target instanceof Node && line.flag.contains(target)) return tip.aim(line.flag, flagWaitMs, () => line.shown?.lines ?? null)
    tip.aim(line.el, nameWaitMs, () => (line.name.scrollWidth > line.name.clientWidth ? [line.full] : null))
  })
  tree.addEventListener("pointerleave", () => {
    state.setPeek(null)
    tip.hide()
  })
  tree.addEventListener("pointerdown", tip.hide)
  tree.addEventListener(
    "scroll",
    () => {
      edges()
      tip.hide()
    },
    { passive: true }
  )
  panel.addEventListener("pointerleave", release)

  input.addEventListener("input", filter)
  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const seen = [...rows.values()].filter((row) => !row.el.hidden && !isFolded(row))
      const at = active === null ? -1 : seen.indexOf(active)
      const next = at + (event.key === "ArrowDown" ? 1 : -1)
      setActive(seen[Math.max(0, Math.min(seen.length - 1, next))] ?? null)
    } else if (event.key === "Enter") {
      const id = active?.el.dataset["id"]
      if (id !== undefined) place.pick(id, "replace")
    } else if (event.key === "Escape") {
      if (input.value !== "") clearSearch()
      else if (place.kind === "full") dock.close()
      else input.blur()
      event.stopPropagation()
    } else return
    event.preventDefault()
  })

  const pressedOutside = (event: PointerEvent): void => {
    const { target } = event
    if (place.kind === "board" && state.full !== null) return
    if (target instanceof Node && (panel.contains(target) || toggle.contains(target))) return
    dock.close()
  }
  const externalTookFocus = (): void => {
    const used = place.kind === "board" ? app.interacting() : (state.full?.id ?? null)
    if (document.activeElement instanceof HTMLIFrameElement && used !== null && app.frame(used)?.controllable === false) dock.close()
  }
  window.addEventListener("pointerdown", pressedOutside, { signal, capture: true })
  window.addEventListener("blur", () => window.setTimeout(externalTookFocus), { signal })

  watchSize(tree, signal, edges)
  watchSize(body, signal, edges)
  app.on("frames", sync)
  app.on("status", paintFrames)
  state.on("folds", paintFolds)
  state.on(place.kind === "board" ? "selection" : "full", () => {
    const before = chosen
    paintChosen()
    reveal([...chosen].findLast((id) => !before.has(id)))
  })
  sync()

  return {
    get mode() {
      return dock.mode
    },
    pin: dock.pin,
    close: dock.close,
    toggle: dock.toggle,
    search() {
      dock.pin()
      input.focus()
      input.select()
    }
  }
}
