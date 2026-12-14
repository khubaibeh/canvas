export type Topic = "selection" | "search" | "peek" | "panels" | "full"
export type Pick = "replace" | "toggle" | "add"

export interface Full {
  readonly id: string
  readonly list: ReadonlyArray<string>
}

export class UiState {
  private readonly listeners = new Map<Topic, Set<() => void>>()
  private chosen: ReadonlySet<string> = new Set()
  private found: ReadonlySet<string> | null = null
  private term = ""
  private peeked: string | null = null
  private sideOpen = true
  private inspectorOpen = false
  private fullView: Full | null = null

  get selection(): ReadonlySet<string> {
    return this.chosen
  }

  get matches(): ReadonlySet<string> | null {
    return this.found
  }

  get query(): string {
    return this.term
  }

  get peek(): string | null {
    return this.peeked
  }

  get side(): boolean {
    return this.sideOpen
  }

  get inspector(): boolean {
    return this.inspectorOpen
  }

  get full(): Full | null {
    return this.fullView
  }

  select(ids: ReadonlyArray<string>, pick: Pick): void {
    const next = new Set(pick === "replace" ? [] : this.chosen)
    for (const id of ids) {
      if (pick === "toggle" && next.has(id)) next.delete(id)
      else next.add(id)
    }
    this.setSelection(next)
  }

  setSelection(ids: ReadonlySet<string>): void {
    if (ids.size === this.chosen.size && [...ids].every((id) => this.chosen.has(id))) return
    this.chosen = ids
    this.emit("selection")
  }

  clear(): void {
    this.setSelection(new Set())
  }

  search(query: string, matches: ReadonlySet<string> | null): void {
    this.term = query
    this.found = matches
    this.emit("search")
  }

  setPeek(id: string | null): void {
    if (id === this.peeked) return
    this.peeked = id
    this.emit("peek")
  }

  setSide(open: boolean): void {
    if (open === this.sideOpen) return
    this.sideOpen = open
    this.emit("panels")
  }

  setInspector(open: boolean): void {
    if (open === this.inspectorOpen) return
    this.inspectorOpen = open
    this.emit("panels")
  }

  setFull(full: Full | null): void {
    this.fullView = full
    this.emit("full")
  }

  on(topic: Topic, listener: () => void): () => void {
    const set = this.listeners.get(topic) ?? new Set()
    set.add(listener)
    this.listeners.set(topic, set)
    return () => set.delete(listener)
  }

  private emit(topic: Topic): void {
    for (const listener of this.listeners.get(topic) ?? []) listener()
  }
}
