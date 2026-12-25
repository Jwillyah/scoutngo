/*
 * THE EOT20 TIDE TILE (TIDES-1 1 and 2). EOT20 (DGFI-TUM, CC BY 4.0) is an
 * ocean tide atlas: per 1/8 degree node, the amplitude and Greenwich phase lag
 * of 17 constituents. scripts/tides/build-eot20-tiles.py keeps the sea nodes
 * within 50 km of a coast and writes one 5 x 5 degree tile per box
 * (public/tides/eot20/, listed in src/data/eot20Tiles.ts); its header says the
 * byte layout read here.
 *
 * The phone asks for the tile by its box, a 5 degree square, never the spot;
 * the node is chosen and the tide is summed here (src/core/tidePredict.ts).
 *
 * THE NODE, the surf handoff's rule (src/core/surfHandoff.ts) on the tide
 * grid, all computed here:
 *   facing known   walk the beach's normal out to EOT20_WALK_KM; the first
 *                  node on the line that is sea, whose shoreward neighbour on
 *                  the line is sea too (off the coast, not half on land), and
 *                  with no land between it and the beach (not behind an
 *                  island)
 *   else, or none  the nearest open node within EOT20_NEAR_KM: sea on at
 *                  least EOT20_OPEN_OF of its 8 neighbours (not up a lagoon)
 *   none           null: the tile has no node for this spot
 */
import { destinationPoint, distanceMeters, type LatLon } from './geo.ts'
import { EOT20_TILE_DEG, EOT20_TILES } from '../data/eot20Tiles.ts'
import type { Constituent } from './tidePredict.ts'

export const EOT20_WALK_KM = [2, 4, 6, 8, 10, 12, 15, 20, 25, 30, 35, 40] as const
export const EOT20_NEAR_KM = 40
export const EOT20_OPEN_OF = 5

export interface Eot20Tile {
  south: number
  west: number
  deg: number
  perDeg: number
  names: string[]
  /** Node index (row * side + column, from the south-west) to its constituents. */
  nodes: Map<number, Constituent[]>
}

/** The tile's name for a box's south-west corner, for example n35w080. */
export function eot20TileName(south: number, west: number): string {
  const ns = `${south >= 0 ? 'n' : 's'}${String(Math.abs(south)).padStart(2, '0')}`
  return `${ns}${west >= 0 ? 'e' : 'w'}${String(Math.abs(west)).padStart(3, '0')}`
}

/** The box a point is in: its south-west corner, degrees. */
export function eot20Box(at: LatLon): { south: number; west: number } {
  return { south: Math.floor(at.lat / EOT20_TILE_DEG) * EOT20_TILE_DEG, west: Math.floor(at.lon / EOT20_TILE_DEG) * EOT20_TILE_DEG }
}

/** The tiles a spot's node may be in: its own box and the boxes within EOT20_NEAR_KM, only those that exist. */
export function eot20TilesFor(at: LatLon): string[] {
  const out = new Set<string>()
  const reach = EOT20_NEAR_KM * 1000
  for (const bearing of [0, 45, 90, 135, 180, 225, 270, 315, -1]) {
    const p = bearing < 0 ? at : destinationPoint(at, bearing, reach)
    const b = eot20Box(p)
    const name = eot20TileName(b.south, b.west)
    if (EOT20_TILES.has(name)) out.add(name)
  }
  return [...out].sort()
}

export const eot20Covers = (at: LatLon): boolean => eot20TilesFor(at).length > 0

/** Reads a tile's bytes (the layout in scripts/tides/build-eot20-tiles.py). Throws on anything else. */
export function parseEot20Tile(buf: ArrayBuffer): Eot20Tile {
  const v = new DataView(buf)
  const magic = String.fromCharCode(v.getUint8(0), v.getUint8(1), v.getUint8(2), v.getUint8(3))
  if (magic !== 'EOT1') throw new Error('not an EOT20 tile')
  const south = v.getInt16(4, true)
  const west = v.getInt16(6, true)
  const deg = v.getUint8(8)
  const perDeg = v.getUint8(9)
  const count = v.getUint8(10)
  const names: string[] = []
  let o = 11
  for (let k = 0; k < count; k += 1, o += 4) names.push(String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3)).trim())
  const side = deg * perDeg
  const maskBytes = Math.ceil((side * side) / 8)
  const maskAt = o
  o += maskBytes
  const nodes = new Map<number, Constituent[]>()
  for (let n = 0; n < side * side; n += 1) {
    if ((v.getUint8(maskAt + (n >> 3)) & (0x80 >> (n & 7))) === 0) continue
    const cs: Constituent[] = []
    for (let k = 0; k < count; k += 1, o += 4) cs.push({ name: names[k], amp: v.getUint16(o, true) / 1000, phase: v.getUint16(o + 2, true) / 100 })
    nodes.set(n, cs)
  }
  if (o !== buf.byteLength) throw new Error('EOT20 tile length does not match its mask')
  return { south, west, deg, perDeg, names, nodes }
}

/** One node of the grid, in any of the tiles given. */
export interface Eot20Node {
  at: LatLon
  constituents: Constituent[]
}

/** The tiles as one grid: a node by its global row and column (lat * perDeg, lon * perDeg). */
export class Eot20Grid {
  readonly perDeg: number
  private readonly tiles: readonly Eot20Tile[]
  constructor(tiles: readonly Eot20Tile[]) {
    this.tiles = tiles
    this.perDeg = tiles[0]?.perDeg ?? 8
  }
  node(row: number, col: number): Constituent[] | null {
    for (const t of this.tiles) {
      const r = row - t.south * t.perDeg
      const c = col - t.west * t.perDeg
      const side = t.deg * t.perDeg
      if (r < 0 || c < 0 || r >= side || c >= side) continue
      return t.nodes.get(r * side + c) ?? null
    }
    return null
  }
  /** The node nearest a point: its row and column. */
  cellOf(at: LatLon): { row: number; col: number } {
    return { row: Math.round(at.lat * this.perDeg), col: Math.round(at.lon * this.perDeg) }
  }
  centre(row: number, col: number): LatLon {
    return { lat: row / this.perDeg, lon: col / this.perDeg }
  }
  open(row: number, col: number): boolean {
    let sea = 0
    for (let dr = -1; dr <= 1; dr += 1) for (let dc = -1; dc <= 1; dc += 1) if ((dr !== 0 || dc !== 0) && this.node(row + dr, col + dc) !== null) sea += 1
    return sea >= EOT20_OPEN_OF
  }
}

/** The spot's node (the rule in the header), with how it was found; null when the tiles have none for it. */
export function eot20NodeFor(grid: Eot20Grid, spot: LatLon, facingDeg: number | null): (Eot20Node & { why: 'normal' | 'nearest open'; km: number }) | null {
  if (facingDeg !== null && Number.isFinite(facingDeg)) {
    let seenSea = false
    let last: string | null = null
    let lastSea = false
    for (const km of EOT20_WALK_KM) {
      const { row, col } = grid.cellOf(destinationPoint(spot, facingDeg, km * 1000))
      const key = `${row},${col}`
      if (key === last) continue
      last = key
      const cs = grid.node(row, col)
      if (cs === null) {
        /* Land after sea: an island or a headland on the line, nothing past it sees the beach. */
        if (seenSea) break
        lastSea = false
        continue
      }
      if (lastSea) return { at: grid.centre(row, col), constituents: cs, why: 'normal', km: distanceMeters(spot, grid.centre(row, col)) / 1000 }
      seenSea = true
      lastSea = true
    }
  }
  const home = grid.cellOf(spot)
  const reach = Math.ceil((EOT20_NEAR_KM / 111) * grid.perDeg) + 1
  let best: (Eot20Node & { why: 'nearest open'; km: number }) | null = null
  for (let dr = -reach; dr <= reach; dr += 1) {
    for (let dc = -reach * 2; dc <= reach * 2; dc += 1) {
      const row = home.row + dr
      const col = home.col + dc
      const cs = grid.node(row, col)
      if (cs === null || !grid.open(row, col)) continue
      const at = grid.centre(row, col)
      const km = distanceMeters(spot, at) / 1000
      if (km > EOT20_NEAR_KM || (best !== null && km >= best.km)) continue
      best = { at, constituents: cs, why: 'nearest open', km }
    }
  }
  return best
}
