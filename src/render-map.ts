import { Keymap, Menu, setIcon, type App, type PaneType } from 'obsidian'
import { centre, mapIds, neighbour, onMap, sideAngle, SIDES, type Orientation, type Side } from './grid'
import { newHex, NOTE_KINDS } from './new-note'
import { mapFolder, readMap, type Hex, type HexMap, type HexPath, type PathType } from './vault-map'

// Corner radius in px: 69 px across clears the 64 px tap target.
const RADIUS = 40
const APOTHEM = (Math.sqrt(3) / 2) * RADIUS
const LANE_WIDTH = 6

// Unique per <svg>: the sidebar and a code block can be on screen together.
let svgCount = 0

const cornerPoints = (orientation: Orientation) =>
  SIDES.map((side) => sideAngle(side, orientation) - Math.PI / 6).map(
    (angle) => `${RADIUS * Math.cos(angle)},${RADIUS * Math.sin(angle)}`
  )

export function renderNote(parent: HTMLElement, app: App, path: string): { hex: Hex; map: HexMap } | undefined {
  const folder = mapFolder(path)
  const map = folder === undefined ? undefined : readMap(app, folder)
  const hex = map && [...map.hexes.values()].find((h) => h.file.path === path)
  if (!map || (!hex && map.file.path !== path)) {
    parent.createDiv({ cls: 'hexcrawl-empty', text: 'Not a hex note' })
    return undefined
  }
  const { orientation } = map.shape
  const ids = hex
    ? [hex.id, ...SIDES.map((side) => neighbour(hex.id, side, orientation)).filter((id) => onMap(map.shape, id))]
    : mapIds(map.shape)
  if (!hex) renderToolbar(parent, app, map.folder)
  drawMap(parent.createDiv({ cls: 'hexcrawl-map' }), app, map, ids, hex?.id)
  renderWarnings(parent, map.warnings)
  return hex && { hex, map }
}

function drawMap(parent: HTMLElement, app: App, map: HexMap, ids: string[], current: string | undefined) {
  const { orientation } = map.shape
  const centres = new Map(ids.map((id) => [id, centre(id, orientation).map((v) => v * RADIUS)] as const))
  const xs = [...centres.values()].map(([x = 0]) => x)
  const ys = [...centres.values()].map(([, y = 0]) => y)
  const [left, top] = [Math.min(...xs) - RADIUS, Math.min(...ys) - RADIUS]
  const [width, height] = [Math.max(...xs) + RADIUS - left, Math.max(...ys) + RADIUS - top]
  const svg = parent.createSvg('svg', { attr: { viewBox: `${left} ${top} ${width} ${height}`, width, height } })
  const corners = cornerPoints(orientation)
  const points = corners.join(' ')
  const clipId = `hexcrawl-clip-${++svgCount}`
  svg.createSvg('clipPath', { attr: { id: clipId } }).createSvg('polygon', { attr: { points } })
  const at = (id: string) => {
    const [x, y] = centres.get(id) ?? []
    return svg.createSvg('g', { attr: { transform: `translate(${x} ${y})` } })
  }
  const drawn = new Set(ids)
  for (const id of ids) drawHex(at(id), app, map.hexes.get(id), id, points, clipId)
  // Each pass after the last, so no neighbour's fill covers a line, a border or the focus ring.
  for (const id of ids) drawFeatures(at(id), map, id)
  for (const id of ids) drawRegionBorders(at(id), map, id, drawn, corners)
  if (current) at(current).createSvg('polygon', { cls: 'hexcrawl-current', attr: { points } })
  for (const id of ids) drawTarget(at(id), app, map, id, points)
}

function drawHex(g: SVGGElement, app: App, hex: Hex | undefined, id: string, points: string, clipId: string) {
  g.createSvg('polygon', { cls: 'hexcrawl-hex-shape', attr: { points } })
  const colour = hex?.terrain?.colour
  if (colour) g.createSvg('polygon', { cls: 'hexcrawl-terrain', attr: { points, fill: colour } })
  const { icon, image } = hex?.art ?? {}
  if (image) {
    const size = { x: -RADIUS, y: -RADIUS, width: 2 * RADIUS, height: 2 * RADIUS }
    const href = app.vault.getResourcePath(image)
    const clip = { preserveAspectRatio: 'xMidYMid slice', 'clip-path': `url(#${clipId})` }
    g.createSvg('image', { attr: { href, ...size, ...clip } })
  }
  if (icon) g.createSvg('text', { cls: 'hexcrawl-icon', attr: { y: 4 } }).textContent = icon
  g.createSvg('text', { cls: 'hexcrawl-id', attr: { y: -0.55 * RADIUS } }).textContent = id
}

function drawTarget(g: SVGGElement, app: App, map: HexMap, id: string, points: string) {
  const hex = map.hexes.get(id)
  const attr = { points, role: 'button', tabindex: 0, 'aria-label': id }
  const target = g.createSvg('polygon', { cls: 'hexcrawl-hex', attr })
  const tooltip = [
    hex?.region?.basename,
    ...(hex?.namedPaths ?? []).map((path) => path.basename),
    ...(hex?.pois ?? []).map((poi) => poi.name),
  ]
    .filter(Boolean)
    .join('\n')
  if (tooltip) target.createSvg('title').textContent = tooltip
  const open = (evt: MouseEvent | KeyboardEvent) => openHex(app, map, id, Keymap.isModEvent(evt))
  target.addEventListener('click', open)
  target.addEventListener('keydown', (evt) => {
    if (evt.key !== 'Enter' && evt.key !== ' ') return
    evt.preventDefault()
    open(evt)
  })
  if (hex) target.addEventListener('contextmenu', (evt) => showDetails(evt, app, hex)) // and long-press on Android
}

function openHex(app: App, map: HexMap, id: string, newLeaf: PaneType | boolean) {
  const file = map.hexes.get(id)?.file ?? app.vault.getFileByPath(`${map.folder}/hexes/${id}.md`)
  if (file) void app.workspace.getLeaf(newLeaf).openFile(file)
  else newHex(app, map, id, newLeaf)
}

function renderToolbar(parent: HTMLElement, app: App, folder: string) {
  const toolbar = parent.createDiv({ cls: 'hexcrawl-toolbar' })
  for (const kind of NOTE_KINDS) {
    const button = toolbar.createEl('button', { attr: { 'aria-label': kind.name } })
    setIcon(button.createSpan(), kind.icon)
    button.createSpan({ text: kind.label })
    button.addEventListener('click', () => kind.open(app, folder))
  }
}

function showDetails(evt: MouseEvent, app: App, hex: Hex) {
  evt.preventDefault()
  const menu = new Menu()
  const item = (title: string, linktext: string) =>
    menu.addItem((menuItem) =>
      menuItem.setTitle(title).onClick(() => void app.workspace.openLinkText(linktext, hex.file.path))
    )
  item(hex.id, hex.file.path)
  if (hex.region) item(`Region: ${hex.region.basename}`, hex.region.path)
  for (const path of hex.namedPaths) item(path.basename, path.path)
  for (const poi of hex.pois) item(poi.name, `${hex.file.path}#${poi.name}`)
  menu.showAtMouseEvent(evt)
}

function drawFeatures(g: SVGGElement, map: HexMap, id: string) {
  const hex = map.hexes.get(id)
  if (!hex) return
  g.addClass('hexcrawl-features')
  const spoke = (type: PathType, side: Side | 0): string[] => {
    if (side === 0) return ['0,0']
    const angle = sideAngle(side, map.shape.orientation)
    const offset = lane(type, side, hex.paths) * LANE_WIDTH
    const [dx, dy] = [offset * Math.cos(angle + Math.PI / 2), offset * Math.sin(angle + Math.PI / 2)]
    return [`${dx},${dy}`, `${APOTHEM * Math.cos(angle) + dx},${APOTHEM * Math.sin(angle) + dy}`]
  }
  for (const { type, from, to } of hex.paths) {
    const points = [...spoke(type, from).reverse(), ...spoke(type, to)].join(' ')
    g.createSvg('polyline', { cls: type.directed ? 'hexcrawl-directed' : [], attr: { points, stroke: type.colour } })
  }
  if (hex.pois.length === 0) return
  const cls = hex.pois.some((poi) => poi.obvious) ? ['hexcrawl-poi', 'hexcrawl-poi-obvious'] : 'hexcrawl-poi'
  g.createSvg('circle', { cls, attr: { cx: 0.5 * RADIUS, cy: -0.2 * RADIUS, r: 6 } })
}

function lane(type: PathType, side: Side, paths: HexPath[]): number {
  const types = [...new Set(paths.filter(({ from, to }) => from === side || to === side).map((path) => path.type.name))]
  types.sort() // so both hexes of an edge agree, whatever order their notes list the paths in
  const spread = types.length - 1 - 2 * types.indexOf(type.name)
  return side <= 3 ? spread : -spread // flips on 4–6 so the hex across the edge agrees
}

function drawRegionBorders(g: SVGGElement, map: HexMap, id: string, drawn: Set<string>, corners: string[]) {
  const region = map.hexes.get(id)?.region
  const sides = SIDES.filter((side) => {
    const other = neighbour(id, side, map.shape.orientation)
    // One hex of a drawn pair draws their side, or the dashes overlap into a solid line.
    return onMap(map.shape, other) && map.hexes.get(other)?.region !== region && (side <= 3 || !drawn.has(other))
  })
  if (sides.length === 0) return
  const d = sides.map((side) => `M${corners[side - 1]}L${corners[side % 6]}`).join('')
  g.createSvg('path', { cls: 'hexcrawl-region-border', attr: { d } })
}

function renderWarnings(parent: HTMLElement, warnings: string[]) {
  if (warnings.length === 0) return
  const details = parent.createEl('details', { cls: 'hexcrawl-warnings' })
  details.createEl('summary', { text: `${warnings.length} problem(s) in the map's notes` })
  const list = details.createEl('ul')
  for (const warning of warnings) list.createEl('li', { text: warning })
}
