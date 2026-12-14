export interface Design {
  readonly file: string
  readonly title: string
  readonly hash: string
  readonly width: number
  readonly height: number
}

export interface DesignIndex {
  readonly dir: string | null
  readonly designs: ReadonlyMap<string, Design>
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null

const parseDesign = (value: unknown): Design => {
  if (!isRecord(value)) throw new Error("design entry is not an object")
  const { file, title, hash, width, height } = value
  if (typeof file !== "string" || typeof title !== "string" || typeof hash !== "string") throw new Error("design entry has bad names")
  if (typeof width !== "number" || typeof height !== "number" || !(width > 0) || !(height > 0)) throw new Error(`design ${file} has a bad size`)
  return { file, title, hash, width, height }
}

const parseIndex = (value: unknown): DesignIndex => {
  if (!isRecord(value) || !Array.isArray(value.designs)) throw new Error("design index has no designs")
  const dir = typeof value.dir === "string" ? value.dir : null
  return { dir, designs: new Map(value.designs.map(parseDesign).map((design) => [design.file, design])) }
}

export const fetchDesigns = async (server: string): Promise<DesignIndex> => {
  const response = await fetch(`${server}/_designs/index.json`, { cache: "no-store" })
  if (!response.ok) throw new Error(`design index failed with ${response.status}`)
  if (!(response.headers.get("content-type") ?? "").includes("json")) throw new Error("design index is not json")
  return parseIndex(await response.json())
}
