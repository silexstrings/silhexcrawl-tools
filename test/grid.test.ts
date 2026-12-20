import { describe, expect, it } from 'vitest'
import {
  SIDES,
  centre,
  distance,
  mapIds,
  neighbour,
  onMap,
  opposite,
  pad,
  sideAngle,
  type MapShape,
  type Orientation,
} from '../src/grid'

const ORIENTATIONS: Orientation[] = ['pointy', 'flat']
const sixNeighbours = (id: string, orientation: Orientation) => SIDES.map((side) => neighbour(id, side, orientation))

describe('neighbour', () => {
  it('matches hexcrawl-core on an odd pointy row', () => {
    expect(sixNeighbours('0303', 'pointy')).toEqual(['0302', '0403', '0304', '0204', '0203', '0202'])
  })

  it('matches hexcrawl-core on an even pointy row', () => {
    expect(sixNeighbours('0304', 'pointy')).toEqual(['0403', '0404', '0405', '0305', '0204', '0303'])
  })

  it('steps N, NE, SE, S, SW, NW from an odd flat column', () => {
    expect(sixNeighbours('0303', 'flat')).toEqual(['0302', '0402', '0403', '0304', '0203', '0202'])
  })

  it('steps N, NE, SE, S, SW, NW from an even flat column', () => {
    expect(sixNeighbours('0403', 'flat')).toEqual(['0402', '0503', '0504', '0404', '0304', '0303'])
  })

  it.each(ORIENTATIONS)('comes back through the opposite side (%s)', (orientation) => {
    for (const id of ['0303', '0304', '0403', '0404'])
      for (const side of SIDES)
        expect(neighbour(neighbour(id, side, orientation), opposite(side), orientation)).toBe(id)
  })
})

describe('distance', () => {
  it.each(ORIENTATIONS)('is 1 to every neighbour (%s)', (orientation) => {
    for (const id of ['0303', '0304', '0403', '0404'])
      for (const n of sixNeighbours(id, orientation)) expect(distance(id, n, orientation)).toBe(1)
  })

  it('counts steps along a straight line and across a corner', () => {
    expect(distance('0101', '0601', 'pointy')).toBe(5)
    expect(distance('0101', '0106', 'pointy')).toBe(5)
    expect(distance('0101', '0101', 'flat')).toBe(0)
    expect(distance('0101', '0106', 'flat')).toBe(5)
    expect(distance('0101', '0601', 'flat')).toBe(5)
  })
})

describe('onMap', () => {
  const grid = (size: number) =>
    Array.from({ length: size * size }, (_, i) => pad((i % size) + 1) + pad(Math.floor(i / size) + 1))

  it.each(ORIENTATIONS)('holds 37 hexes in a radius-3 flower, corners excluded (%s)', (orientation) => {
    const flower: MapShape = { layout: 'flower', orientation, radius: 3 }
    expect(grid(9).filter((id) => onMap(flower, id))).toHaveLength(37)
    for (const corner of ['0101', '0701', '0107', '0707']) expect(onMap(flower, corner)).toBe(false)
    expect(onMap(flower, '0404')).toBe(true)
  })

  it('bounds a classic map by its columns and rows', () => {
    const classic: MapShape = { layout: 'classic', orientation: 'pointy', columns: 12, rows: 10 }
    expect(['0101', '1210'].every((id) => onMap(classic, id))).toBe(true)
    expect(['0001', '1301', '0111', '0100'].some((id) => onMap(classic, id))).toBe(false)
  })
})

describe('mapIds', () => {
  it('lists every hex of a classic map and of a flower', () => {
    expect(mapIds({ layout: 'classic', orientation: 'pointy', columns: 12, rows: 10 })).toHaveLength(120)
    expect(mapIds({ layout: 'flower', orientation: 'flat', radius: 3 })).toHaveLength(37)
  })
})

describe('centre', () => {
  it.each(ORIENTATIONS)('puts each neighbour one hex across, through its side (%s)', (orientation) => {
    for (const id of ['0303', '0304', '0403', '0404'])
      for (const side of SIDES) {
        const [x, y] = centre(id, orientation)
        const [nx, ny] = centre(neighbour(id, side, orientation), orientation)
        expect(Math.hypot(nx - x, ny - y)).toBeCloseTo(Math.sqrt(3))
        expect(Math.cos(Math.atan2(ny - y, nx - x) - sideAngle(side, orientation))).toBeCloseTo(1)
      }
  })
})
