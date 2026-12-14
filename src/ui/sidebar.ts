import type { App, FrameView, Status } from "../api.ts"
import { el } from "./dom.ts"
import { icons } from "./icons.ts"
import { frameLabel, showsSize, variantLabel } from "./label.ts"
import { loadSaved, store } from "./persist.ts"
import type { UiState } from "./state.ts"

export interface SidebarActions {
  focus(ids: ReadonlyArray<string>): void
}

export interface Sidebar {
  focusSearch(): void
}

interface Row {
  readonly el: HTMLElement
  readonly dot: HTMLElement
  readonly name: HTMLElement
  readonly label: string
  readonly text: string
  status: Status
}

interface Group {
  readonly el: HTMLElement
  readonly ids: ReadonlyArray<string>
  readonly name: HTMLElement | null
  readonly label: string
}

interface Section {
  readonly el: HTMLElement
  readonly groups: ReadonlyArray<Group>
}

const statusText: { readonly [K in Status]: string } = {
  idle: "",
  tiles: "",
  queued: "Waiting for a live slot",
  loading: "Loading",
  live: "Live",
  changed: "File changed, reload to see it",
  error: "Failed to load"
}

const paintDot = (dot: HTMLElement, status: Status): void => {
  dot.className = `fb-dot fb-${status}`
  dot.title = statusText[status]
}


const mark = (node: HTMLElement, label: string, query: string): void => {
  const at = query === "" ? -1 : label.toLowerCase().indexOf(query)
  if (at < 0) {
    node.textContent = label
    return
  }
  const hit = el("mark", "")
  hit.textContent = label.slice(at, at + query.length)
  node.replaceChildren(label.slice(0, at), hit, label.slice(at + query.length))
}

export const mountSidebar = (ui: HTMLElement, app: App, state: UiState, actions: SidebarActions): Sidebar => {
  const side = el("aside", "fb-side fb-panel")
  side.setAttribute("aria-label", "Frames")
  const search = el("label", "fb-search", icons.search)
  const input = el("input", "")
  input.placeholder = "Search frames"
  input.autocomplete = "off"
  input.spellcheck = false
  input.setAttribute("aria-label", "Search frames")
  search.append(input, el("kbd", "", "/"))
  const tree = el("div", "fb-tree")
  const none = el("div", "fb-none", "No frame matches.")
  none.hidden = true
  side.append(search, tree)
  ui.append(side)

  const collapsed = new Set(loadSaved().collapsed)
  let rows = new Map<string, Row>()
  let sections: Section[] = []

  const narrow = (): boolean => ui.classList.contains("fb-side-over")

  const makeRow = (view: FrameView, label: string, sub: "sub" | "top"): Row => {
    const row = el("div", sub === "sub" ? "fb-row fb-sub" : "fb-row")
    row.dataset["id"] = view.id
    const check = el("button", "fb-ck", icons.check)
    check.type = "button"
    check.setAttribute("aria-label", `Select ${frameLabel(view)}`)
    check.dataset["check"] = ""
    const dot = el("i", "")
    paintDot(dot, view.status)
    const slot = el("span", "fb-slot")
    slot.append(dot, check)
    const name = el("span", "fb-nm")
    name.textContent = label
    const meta = el("span", "fb-mt")
    meta.textContent = `${view.width}\u202f×\u202f${view.height}`
    row.append(slot, name)
    if (sub === "top" || !showsSize(view)) row.append(meta)
    return { el: row, dot, name, label, text: `${frameLabel(view)} ${view.section}`.toLowerCase(), status: view.status }
  }

  const build = (): void => {
    const views = new Map(app.frames().map((view) => [view.id, view]))
    rows = new Map()
    sections = app.sections().map((section) => {
      const node = el("div", collapsed.has(section.id) ? "fb-sec fb-closed" : "fb-sec")
      const head = el("button", "fb-sh", icons.caret)
      head.type = "button"
      const title = el("span", "")
      title.textContent = section.title
      head.append(title, el("span", "fb-n", String(section.frames.length)))
      head.setAttribute("aria-expanded", String(!collapsed.has(section.id)))
      head.addEventListener("click", () => {
        const closed = node.classList.toggle("fb-closed")
        head.setAttribute("aria-expanded", String(!closed))
        if (closed) collapsed.add(section.id)
        else collapsed.delete(section.id)
        store({ collapsed: [...collapsed] })
      })
      const body = el("div", "fb-rows")
      const bySource = new Map<string, FrameView[]>()
      for (const id of section.frames) {
        const view = views.get(id)
        if (view === undefined) continue
        const list = bySource.get(view.source) ?? []
        list.push(view)
        bySource.set(view.source, list)
      }
      const groups: Group[] = []
      for (const list of bySource.values()) {
        const first = list[0]
        if (first === undefined) continue
        if (list.length === 1 && first.variant === null) {
          const row = makeRow(first, first.title, "top")
          rows.set(first.id, row)
          body.append(row.el)
          groups.push({ el: row.el, ids: [first.id], name: null, label: first.title })
          continue
        }
        const group = el("div", "fb-grp")
        const label = first.title
        const top = el("div", "fb-row fb-src")
        top.dataset["source"] = first.source
        const name = el("span", "fb-nm")
        name.textContent = label
        top.append(el("span", "fb-slot"), name, el("span", "fb-mt", String(list.length)))
        group.append(top)
        for (const view of list) {
          const row = makeRow(view, variantLabel(view) || view.title, "sub")
          rows.set(view.id, row)
          group.append(row.el)
        }
        body.append(group)
        groups.push({ el: group, ids: list.map((view) => view.id), name, label })
      }
      node.append(head, body)
      return { el: node, groups }
    })
    tree.replaceChildren(...sections.map((section) => section.el), none)
    paintStatus()
    paintSelection()
    filter()
  }

  const paintStatus = (): void => {
    for (const view of app.frames()) {
      const row = rows.get(view.id)
      if (row === undefined || row.status === view.status) continue
      row.status = view.status
      paintDot(row.dot, view.status)
    }
  }

  const paintSelection = (): void => {
    const chosen = state.selection
    for (const [id, row] of rows) row.el.classList.toggle("fb-sel", chosen.has(id))
    ui.classList.toggle("fb-anysel", chosen.size > 0)
  }

  const filter = (): void => {
    const query = input.value.trim().toLowerCase()
    const matches = new Set<string>()
    for (const [id, row] of rows) {
      const hit = query === "" || row.text.includes(query)
      if (hit) matches.add(id)
      row.el.hidden = !hit
      mark(row.name, row.label, hit ? query : "")
    }
    for (const section of sections) {
      let any = false
      for (const group of section.groups) {
        const hit = group.ids.some((id) => matches.has(id))
        group.el.hidden = !hit
        any ||= hit
        if (group.name !== null) mark(group.name, group.label, query)
      }
      section.el.hidden = !any
    }
    none.hidden = matches.size > 0 || rows.size === 0
    state.search(query, query === "" ? null : matches)
  }

  const clearSearch = (): void => {
    input.value = ""
    filter()
  }

  tree.addEventListener("click", (event) => {
    const target = event.target
    if (!(target instanceof Element)) return
    const toggle = event.shiftKey || event.metaKey || event.ctrlKey || target.closest("[data-check]") !== null
    const source = target.closest<HTMLElement>(".fb-row.fb-src")
    const row = target.closest<HTMLElement>(".fb-row[data-id]")
    const ids =
      source !== null
        ? [...rows.keys()].filter((id) => app.frame(id)?.source === source.dataset["source"] && rows.get(id)?.el.hidden === false)
        : row?.dataset["id"] !== undefined
          ? [row.dataset["id"]]
          : []
    if (ids.length === 0) return
    if (toggle) return state.select(ids, "toggle")
    state.select(ids, "replace")
    actions.focus(ids)
    if (narrow()) state.setSide(false)
  })
  tree.addEventListener("pointerover", (event) => {
    const target = event.target
    const row = target instanceof Element ? target.closest<HTMLElement>(".fb-row[data-id]") : null
    state.setPeek(row?.dataset["id"] ?? null)
  })
  tree.addEventListener("pointerleave", () => state.setPeek(null))

  input.addEventListener("input", filter)
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.stopPropagation()
      clearSearch()
      input.blur()
    } else if (event.key === "Enter") {
      const first = [...rows.entries()].find(([, row]) => !row.el.hidden)
      if (first === undefined) return
      state.select([first[0]], "replace")
      actions.focus([first[0]])
      input.blur()
      if (narrow()) state.setSide(false)
    }
  })

  app.on("frames", build)
  app.on("status", paintStatus)
  state.on("selection", paintSelection)
  build()

  return {
    focusSearch() {
      state.setSide(true)
      input.focus()
      input.select()
    }
  }
}
