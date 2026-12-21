import { getLinkpath, TFile, Vault, type App, type Component, type TFolder } from 'obsidian'
import { onMap, tracePath, type MapShape, type Segment, type Side } from './grid'

export type Art = { icon?: string; image?: TFile }
export type Terrain = { name: string; colour?: string; art: Art }
export type PathType = { name: string; colour: string; directed: boolean }
export type HexPath = { type: PathType; from: Side | 0; to: Side | 0 }
export type Poi = { name: string; type: string; obvious: boolean }
export type Table = { category: string; file: TFile; block?: string }
export type Hex = {
  id: string
  file: TFile
  terrain?: Terrain
  art: Art
  region?: TFile
  paths: HexPath[]
  namedPaths: TFile[]
  pois: Poi[]
  tables: Table[]
}
export type HexMap = { folder: string; file: TFile; shape: MapShape; hexes: Map<string, Hex>; warnings: string[] }

const DEFAULT_PATH_COLOUR = '#6b7280'
const HEX_ID = /^\d{4}$/
const LINK = /^\[\[([^|\]]+)(?:\|[^\]]*)?\]\]$/
const HEX_PATH = /^(\[\[[^\]]+\]\])\s+([0-6])>([0-6])$/

export function mapFolder(path: string): string | undefined {
  const parts = path.split('/')
  const hexes = parts.lastIndexOf('hexes')
  if (hexes > 0 && hexes < parts.length - 1) return parts.slice(0, hexes).join('/')
  if (parts.length >= 2 && parts.at(-1) === `${parts.at(-2)}.md`) return parts.slice(0, -1).join('/')
  return undefined
}

export function mapNotes(app: App, folder: string): { file: TFile; hexesFolder: TFolder } | undefined {
  const file = app.vault.getFileByPath(`${folder}/${folder.split('/').pop()}.md`)
  const hexesFolder = app.vault.getFolderByPath(`${folder}/hexes`)
  return file && hexesFolder ? { file, hexesFolder } : undefined
}

export function readMap(app: App, folder: string): HexMap | undefined {
  const notes = mapNotes(app, folder)
  if (!notes) return undefined
  const { file, hexesFolder } = notes
  const reader = new MapReader(app, folder)
  const shape = reader.shape(file)
  const mapTables = reader.tables(file)
  const hexes = new Map<string, Hex>()
  Vault.recurseChildren(hexesFolder, (hexFile) => {
    if (!(hexFile instanceof TFile) || hexFile.extension !== 'md') return
    const kept = hexes.get(hexFile.basename)
    if (!HEX_ID.test(hexFile.basename))
      reader.warn(`${hexFile.path}: a note in hexes/ needs a CCRR name like 0304; skipped`)
    else if (kept) reader.warn(`${hexFile.path}: ${kept.file.path} has the same id; keeping that one`)
    else if (!onMap(shape, hexFile.basename))
      reader.warn(`${hexFile.path}: ${hexFile.basename} is off the map; skipped`)
    else hexes.set(hexFile.basename, reader.hex(hexFile, mapTables))
  })
  const namedPathsFolder = app.vault.getFolderByPath(`${folder}/named-paths`)
  if (namedPathsFolder)
    Vault.recurseChildren(namedPathsFolder, (pathFile) => {
      if (!(pathFile instanceof TFile) || pathFile.extension !== 'md') return
      for (const id of reader.namedPath(pathFile, hexes, shape)) hexes.get(id)?.namedPaths.push(pathFile)
    })
  return { folder, file, shape, hexes, warnings: reader.warnings }
}

export function watchMap(component: Component & { path: string | undefined }, app: App, render: () => void) {
  const inMap = (path: string) => {
    const folder = component.path && mapFolder(component.path)
    return !!folder && path.startsWith(`${folder}/`)
  }
  const { metadataCache, vault } = app
  component.registerEvent(metadataCache.on('changed', (file) => inMap(file.path) && render()))
  component.registerEvent(metadataCache.on('deleted', (file) => inMap(file.path) && render()))
  component.registerEvent(
    vault.on('rename', (file, oldPath) => {
      const { path } = component
      if (path === oldPath || path?.startsWith(`${oldPath}/`)) component.path = file.path + path.slice(oldPath.length)
      if (inMap(file.path) || inMap(oldPath)) render()
    })
  )
  // Restored leaves render before the cache is indexed.
  let indexed = false
  component.registerEvent(
    metadataCache.on('resolved', () => {
      if (indexed) return
      indexed = true
      render()
    })
  )
}

function byCategory(tables: Table[]): Table[] {
  const groups = new Map<string, Map<string, Table>>()
  for (const table of tables) {
    const group = groups.get(table.category) ?? new Map<string, Table>()
    if (!group.has(table.file.path)) group.set(table.file.path, table)
    groups.set(table.category, group)
  }
  return [...groups.values()].flatMap((group) => [...group.values()])
}

class MapReader {
  readonly warnings: string[] = []
  private readonly terrains = new Map<string, Terrain>()
  private readonly pathTypes = new Map<string, PathType>()
  private readonly tableNotes = new Map<string, Table | undefined>()
  private readonly tableLists = new Map<string, Table[]>()

  constructor(
    private readonly app: App,
    private readonly folder: string
  ) {}

  warn(message: string) {
    this.warnings.push(message)
  }

  shape(file: TFile): MapShape {
    const data = this.frontmatter(file)
    const orientation = this.oneOf(file, data, 'orientation', ['pointy', 'flat'])
    if (this.oneOf(file, data, 'layout', ['classic', 'flower']) === 'flower')
      return { layout: 'flower', orientation, radius: this.size(file, data, 'radius', 3, 10) }
    return {
      layout: 'classic',
      orientation,
      columns: this.size(file, data, 'columns', 12, 99),
      rows: this.size(file, data, 'rows', 10, 99),
    }
  }

  // `== null`: a blank YAML key is null.
  hex(file: TFile, mapTables: Table[]): Hex {
    const data = this.frontmatter(file)
    const terrain = data.terrain == null ? undefined : this.link(file, data.terrain, 'terrains')
    const region = data.region == null ? undefined : this.link(file, data.region, 'regions')
    const ownArt = this.art(file, data)
    const terrainNote = terrain && this.terrain(terrain)
    return {
      id: file.basename,
      file,
      ...(terrainNote ? { terrain: terrainNote } : {}),
      // Both, so a terrain icon isn't drawn over the hex's image.
      art: ownArt.icon || ownArt.image ? ownArt : (terrainNote?.art ?? {}),
      ...(region ? { region } : {}),
      paths: [data.paths ?? []].flat().flatMap((value: unknown) => this.hexPath(file, value) ?? []),
      namedPaths: [],
      pois: this.pois(file),
      tables: byCategory([...this.tables(file), ...(region ? this.tables(region) : []), ...mapTables]),
    }
  }

  namedPath(file: TFile, hexes: Map<string, Hex>, shape: MapShape): string[] {
    const data = this.frontmatter(file)
    const required = (key: string, folder: string, example: string) => {
      if (data[key] == null) this.warn(`${file.path}: no ${key}; link a note in ${folder}/: ${key}: "[[${example}]]"`)
      return data[key] == null ? undefined : this.link(file, data[key], folder)
    }
    const end = (key: 'from' | 'to') => {
      const id = required(key, 'hexes', '0304')?.basename
      return id && hexes.has(id) ? id : undefined // readMap warned about skipped hexes
    }
    const typeFile = required('type', 'paths', 'River')
    const [from, to] = [end('from'), end('to')]
    if (!typeFile || !from || !to) return []
    const type = this.pathType(typeFile)
    const segments = (id: string): Segment[] =>
      (hexes.get(id)?.paths ?? []).filter((path) => path.type === type).map((path) => [path.from, path.to])
    const route = tracePath(segments, type.directed, from, to, shape.orientation)
    if (!route) this.warn(`${file.path}: no ${type.name} runs from ${from} to ${to}`)
    return [...new Set(route)]
  }

  tables(file: TFile): Table[] {
    const cached = this.tableLists.get(file.path)
    if (cached) return cached
    const data = this.frontmatter(file)
    const links = [data.tables ?? []].flat().flatMap((value: unknown) => this.link(file, value, 'tables') ?? [])
    const tables = links.flatMap((link) => this.table(link) ?? [])
    this.tableLists.set(file.path, tables)
    return tables
  }

  private table(file: TFile): Table | undefined {
    if (this.tableNotes.has(file.path)) return this.tableNotes.get(file.path)
    const { category } = this.frontmatter(file)
    const block = Object.keys(this.app.metadataCache.getFileCache(file)?.blocks ?? {})[0]
    const table =
      typeof category === 'string' && category.trim()
        ? { category: category.trim().toLowerCase(), file, ...(block ? { block } : {}) }
        : undefined
    if (!table) this.warn(`${file.path}: no category; table skipped`)
    this.tableNotes.set(file.path, table)
    return table
  }

  private terrain(file: TFile): Terrain {
    const cached = this.terrains.get(file.path)
    if (cached) return cached
    const data = this.frontmatter(file)
    const colour = this.colour(file, data)
    const terrain: Terrain = { name: file.basename, ...(colour ? { colour } : {}), art: this.art(file, data) }
    this.terrains.set(file.path, terrain)
    return terrain
  }

  private art(file: TFile, data: Record<string, unknown>): Art {
    const image = data.image == null ? undefined : this.link(file, data.image)
    return {
      ...(typeof data.icon === 'string' ? { icon: data.icon } : {}),
      ...(image ? { image } : {}),
    }
  }

  private hexPath(file: TFile, value: unknown): HexPath | undefined {
    const [, link, from, to] = HEX_PATH.exec(String(value)) ?? []
    const typeFile = link && this.link(file, link, 'paths')
    if (!link) this.warn(`${file.path}: ${String(value)} in paths isn't a path like "[[Road]] 2>5"`)
    if (!typeFile) return undefined
    return { type: this.pathType(typeFile), from: Number(from) as Side | 0, to: Number(to) as Side | 0 }
  }

  private pathType(file: TFile): PathType {
    const cached = this.pathTypes.get(file.path)
    if (cached) return cached
    const data = this.frontmatter(file)
    const pathType = {
      name: file.basename,
      colour: this.colour(file, data) ?? DEFAULT_PATH_COLOUR,
      directed: data.directed === true,
    }
    this.pathTypes.set(file.path, pathType)
    return pathType
  }

  private pois(file: TFile): Poi[] {
    const cache = this.app.metadataCache.getFileCache(file)
    const headings = cache?.headings ?? []
    return headings.flatMap((heading, i) => {
      if (heading.level !== 2) return []
      const start = heading.position.start.line
      const end = headings[i + 1]?.position.start.line ?? Infinity
      const tags = (cache?.tags ?? []).filter((t) => t.position.start.line > start && t.position.start.line < end)
      const type = tags.find((t) => t.tag.startsWith('#poi/'))?.tag.slice('#poi/'.length) ?? 'other'
      return [{ name: heading.heading, type, obvious: tags.some((t) => t.tag === '#obvious') }]
    })
  }

  private link(file: TFile, value: unknown, within?: string): TFile | undefined {
    const linkpath = LINK.exec(String(value).trim())?.[1]
    const target = linkpath && this.app.metadataCache.getFirstLinkpathDest(getLinkpath(linkpath), file.path)
    if (target && (!within || target.path.startsWith(`${this.folder}/${within}/`))) return target
    const kind = within ? `a note in ${within}/` : 'a vault file'
    this.warn(`${file.path}: ${String(value)} isn't a link to ${kind}; quote it: "[[Name]]"`)
    return undefined
  }

  private colour(file: TFile, data: Record<string, unknown>): string | undefined {
    if (data.colour === null)
      this.warn(`${file.path}: colour is empty; a # starts a YAML comment, so quote it: "#4a7c3a"`)
    return typeof data.colour === 'string' ? data.colour : undefined
  }

  private frontmatter(file: TFile): Record<string, unknown> {
    return this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
  }

  private oneOf<T extends string>(file: TFile, data: Record<string, unknown>, key: string, values: [T, ...T[]]): T {
    const value = values.find((v) => v === data[key])
    if (data[key] !== undefined && !value) this.warn(`${file.path}: ${key} must be ${values.join(' or ')}`)
    return value ?? values[0]
  }

  private size(file: TFile, data: Record<string, unknown>, key: string, fallback: number, max: number): number {
    const value = data[key]
    if (typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= max) return value
    if (value !== undefined) this.warn(`${file.path}: ${key} must be a whole number from 1 to ${max}`)
    return fallback
  }
}
