import type { Rect } from "../api.ts"

export type SectionLayout = "row" | "grid" | "column"

export const frameGap = 80
export const sectionGap = 480
export const titleRoom = 40

export interface Box {
  readonly id: string
  readonly width: number
  readonly height: number
}

export interface SectionBox {
  readonly id: string
  readonly layout: SectionLayout
  readonly frames: ReadonlyArray<Box>
}

export interface Placement {
  readonly frames: ReadonlyMap<string, Rect>
  readonly sections: ReadonlyMap<string, Rect>
}

const rowsOf = (section: SectionBox): ReadonlyArray<ReadonlyArray<Box>> => {
  switch (section.layout) {
    case "row":
      return [section.frames]
    case "column":
      return section.frames.map((box) => [box])
    case "grid": {
      const columns = Math.max(1, Math.ceil(Math.sqrt(section.frames.length)))
      const rows: Array<ReadonlyArray<Box>> = []
      for (let i = 0; i < section.frames.length; i += columns) rows.push(section.frames.slice(i, i + columns))
      return rows
    }
  }
}

export const placeSections = (sections: ReadonlyArray<SectionBox>): Placement => {
  const frames = new Map<string, Rect>()
  const placed = new Map<string, Rect>()
  let top = 0
  for (const section of sections) {
    let y = top
    let right = 0
    for (const row of rowsOf(section)) {
      let x = 0
      let tallest = 0
      for (const box of row) {
        frames.set(box.id, { x, y: y + titleRoom, width: box.width, height: box.height })
        x += box.width + frameGap
        tallest = Math.max(tallest, box.height)
      }
      right = Math.max(right, x - frameGap)
      y += titleRoom + tallest + frameGap
    }
    const bottom = section.frames.length === 0 ? top : y - frameGap
    placed.set(section.id, { x: 0, y: top + titleRoom, width: Math.max(0, right), height: Math.max(0, bottom - top - titleRoom) })
    if (section.frames.length > 0) top = bottom + sectionGap
  }
  return { frames, sections: placed }
}
