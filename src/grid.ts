export type Side = 1 | 2 | 3 | 4 | 5 | 6
export type Orientation = 'pointy' | 'flat'
export type MapShape = { orientation: Orientation } & (
  { layout: 'classic'; columns: number; rows: number } | { layout: 'flower'; radius: number }
)

export const SIDES: Side[] = [1, 2, 3, 4, 5, 6]

type Step = [dCol: number, dRow: number]

// Pointy: even rows sit half a hex to the right; sides NE, E, SE, SW, W, NW (as hexcrawl-core's hex-grid.ts).
// Flat: even columns sit half a hex down; sides N, NE, SE, S, SW, NW.
const STEPS: Record<Orientation, Record<'odd' | 'even', Record<Side, Step>>> = {
  pointy: {
    odd: { 1: [0, -1], 2: [1, 0], 3: [0, 1], 4: [-1, 1], 5: [-1, 0], 6: [-1, -1] },
    even: { 1: [1, -1], 2: [1, 0], 3: [1, 1], 4: [0, 1], 5: [-1, 0], 6: [0, -1] },
  },
  flat: {
    odd: { 1: [0, -1], 2: [1, -1], 3: [1, 0], 4: [0, 1], 5: [-1, 0], 6: [-1, -1] },
    even: { 1: [0, -1], 2: [1, 0], 3: [1, 1], 4: [0, 1], 5: [-1, 1], 6: [-1, 0] },
  },
}

export const pad = (n: number) => String(n).padStart(2, '0')
export const column = (id: string) => Number(id.slice(0, 2))
export const row = (id: string) => Number(id.slice(2))

export const opposite = (side: Side) => (((side + 2) % 6) + 1) as Side

// May lie off the map.
export function neighbour(id: string, side: Side, orientation: Orientation): string {
  const shifted = orientation === 'pointy' ? row(id) : column(id)
  const [dCol, dRow] = STEPS[orientation][shifted % 2 ? 'odd' : 'even'][side]
  return pad(column(id) + dCol) + pad(row(id) + dRow)
}

// `- 1`: ids are 1-based and the odd row (pointy) or column (flat) is the unshifted one; 0-based formulas break here.
function axial(id: string, orientation: Orientation): [number, number] {
  const [col, r] = [column(id), row(id)]
  return orientation === 'pointy' ? [col - Math.floor((r - 1) / 2), r] : [col, r - Math.floor((col - 1) / 2)]
}

export function distance(a: string, b: string, orientation: Orientation): number {
  const [aq, ar] = axial(a, orientation)
  const [bq, br] = axial(b, orientation)
  const [dq, dr] = [aq - bq, ar - br]
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2
}

export function onMap(map: MapShape, id: string): boolean {
  if (map.layout === 'flower') {
    const centre = pad(map.radius + 1) + pad(map.radius + 1)
    return distance(centre, id, map.orientation) <= map.radius
  }
  return column(id) >= 1 && column(id) <= map.columns && row(id) >= 1 && row(id) <= map.rows
}

export function mapIds(map: MapShape): string[] {
  const [columns, rows] = map.layout === 'flower' ? [2 * map.radius + 1, 2 * map.radius + 1] : [map.columns, map.rows]
  const ids = Array.from({ length: rows }, (_, r) => Array.from({ length: columns }, (_, c) => pad(c + 1) + pad(r + 1)))
  return ids.flat().filter((id) => onMap(map, id))
}

// Radians, y down.
export const sideAngle = (side: Side, orientation: Orientation) =>
  (((side - 1) * 60 - (orientation === 'pointy' ? 60 : 90)) * Math.PI) / 180

// In corner radii; 0101 touches the top and left edges.
export function centre(id: string, orientation: Orientation): [x: number, y: number] {
  const [col, r] = [column(id), row(id)]
  const across = Math.sqrt(3)
  if (orientation === 'pointy') return [across * (col - 0.5) + (r % 2 ? 0 : across / 2), 1 + 1.5 * (r - 1)]
  return [1 + 1.5 * (col - 1), across * (r - 0.5) + (col % 2 ? 0 : across / 2)]
}

// 0: the hex's middle.
export type Segment = [from: Side | 0, to: Side | 0]
type RouteStep = { id: string; enteredAt?: Side; previous?: RouteStep }

const route = (step: RouteStep | undefined): string[] => (step ? [...route(step.previous), step.id] : [])

// Paths only join in the middle: two paths crossing a hex side to side are separate.
function onward(segments: Segment[], directed: boolean, enteredAt: Side | 0): Side[] {
  const ends = segments.flatMap(([from, to]) => {
    if (from === enteredAt) return [to]
    return !directed && to === enteredAt ? [from] : []
  })
  const joined = enteredAt !== 0 && ends.includes(0) ? [...ends, ...onward(segments, directed, 0)] : ends
  return joined.filter((side): side is Side => side !== 0)
}

// Port of hexcrawl-core's hex-paths.ts.
// ponytail: shortest route only; add a `via` hex if a road loop needs the longer way round.
export function tracePath(
  segments: (id: string) => Segment[],
  directed: boolean,
  from: string,
  to: string,
  orientation: Orientation
): string[] | undefined {
  const seen = new Set<string>()
  const queue: RouteStep[] = [{ id: from }]
  for (const step of queue) {
    if (step.id === to) return route(step)
    const here = segments(step.id)
    const sides = step.enteredAt
      ? onward(here, directed, step.enteredAt)
      : [0 as const, ...SIDES].flatMap((side) => onward(here, directed, side))
    for (const side of sides) {
      const id = neighbour(step.id, side, orientation)
      const enteredAt = opposite(side)
      const key = `${id}:${enteredAt}`
      const continues = segments(id).some(([f, t]) => f === enteredAt || (!directed && t === enteredAt))
      if (seen.has(key) || !continues) continue
      seen.add(key)
      queue.push({ id, enteredAt, previous: step })
    }
  }
  return undefined
}
