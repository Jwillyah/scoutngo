/*
 * THE GROUND A PLAN STANDS ON (PLAN A SHOOT v2, 3; patch plan2-34): where
 * the sea is, where the sand is, where the buildings are and where the pier
 * is, around a spot. All of it from the map's own vector tiles (OpenFreeMap,
 * OpenMapTiles schema; src/lib/planGroundData.ts reads them through the
 * cache the photograph and the beach facing already use): the `water` layer's
 * class ocean, the `landcover` layer's class sand (OSM natural=beach), the
 * `building` layer and the `transportation` layer's class pier (OSM
 * man_made=pier, a deck drawn as an area or a line). No new host; the spot
 * never leaves the phone (tile numbers do, as for the photograph).
 *
 * Pure: polygons in, answers out. Rings are [lon, lat], GeoJSON's order.
 * The tests (@turf/boolean-point-in-polygon) are the siting checks' own
 * (src/core/siting.ts), each polygon's box tested first.
 */
import booleanPointInPolygon from '@turf/boolean-point-in-polygon'
import { point, polygon } from '@turf/helpers'
import { distanceMeters, type LatLon, type Position } from './geo.ts'

/** One polygon: its outer ring, then any holes. */
export type GroundPolygon = Position[][]

export interface PlanGround {
  sea: GroundPolygon[]
  /** OSM natural=beach (OpenMapTiles landcover class sand). */
  sand: GroundPolygon[]
  buildings: GroundPolygon[]
  piers: { polygons: GroundPolygon[]; lines: Position[][] }
}

export const EMPTY_GROUND: PlanGround = { sea: [], sand: [], buildings: [], piers: { polygons: [], lines: [] } }

interface Indexed {
  box: [number, number, number, number]
  feature: ReturnType<typeof polygon>
}

const closed = (ring: Position[]): Position[] => {
  if (ring.length === 0) return ring
  const [a, b] = [ring[0], ring[ring.length - 1]]
  return a[0] === b[0] && a[1] === b[1] ? ring : [...ring, a]
}

function index(polys: readonly GroundPolygon[]): Indexed[] {
  const out: Indexed[] = []
  for (const p of polys) {
    const rings = p.map(closed).filter((r) => r.length >= 4)
    if (rings.length === 0) continue
    let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity]
    for (const [lon, lat] of rings[0]) {
      w = Math.min(w, lon)
      e = Math.max(e, lon)
      s = Math.min(s, lat)
      n = Math.max(n, lat)
    }
    out.push({ box: [w, s, e, n], feature: polygon(rings) })
  }
  return out
}

const inAny = (list: readonly Indexed[], at: LatLon): boolean => {
  const pt = point([at.lon, at.lat])
  return list.some((x) => at.lon >= x.box[0] && at.lon <= x.box[2] && at.lat >= x.box[1] && at.lat <= x.box[3] && booleanPointInPolygon(pt, x.feature))
}

/** The ground as tests: in the sea, on the sand, in a building. Built once per ground. */
export interface GroundTests {
  sea: (at: LatLon) => boolean
  sand: (at: LatLon) => boolean
  building: (at: LatLon) => boolean
  /** Whether the map has any sand here at all: without it, "on the beach" can only be "just up from the sea". */
  hasSand: boolean
}

export function groundTests(g: PlanGround): GroundTests {
  const sea = index(g.sea)
  const sand = index(g.sand)
  const buildings = index(g.buildings)
  return { sea: (at) => inAny(sea, at), sand: (at) => inAny(sand, at), building: (at) => inAny(buildings, at), hasSand: sand.length > 0 }
}

/** A pier as the map draws it: its two ends, the one out in the sea first. */
export interface Pier {
  /** The end out over the water: the line-up's target. */
  end: LatLon
  /** The end on the beach. */
  base: LatLon
  lengthM: number
}

/** How far from the spot a pier may be and still be the spot's. */
export const PIER_NEAR_M = 400

/**
 * THE SPOT'S PIER: of the piers the map has, the one nearest the spot within
 * PIER_NEAR_M. Its ends are the two points of its outline farthest apart (a
 * deck is long and narrow; a T at the end does not move them much), and the
 * end in the sea is the target. Both ends in the sea, or both on land: the
 * one farther from the spot's beach, read along the beach's facing. Null
 * with no pier near, never a pier made up.
 */
export function spotPier(spot: LatLon, g: PlanGround, sea: (at: LatLon) => boolean, facing: number | null): Pier | null {
  const shapes: Position[][] = [...g.piers.polygons.map((p) => p[0] ?? []), ...g.piers.lines].filter((r) => r.length >= 2)
  let best: { pts: Position[]; d: number } | null = null
  for (const pts of shapes) {
    const d = Math.min(...pts.map(([lon, lat]) => distanceMeters(spot, { lat, lon })))
    if (d <= PIER_NEAR_M && (best === null || d < best.d)) best = { pts, d }
  }
  if (best === null) return null
  let pair: [LatLon, LatLon] | null = null
  let far = -1
  const ll = best.pts.map(([lon, lat]) => ({ lat, lon }))
  for (let i = 0; i < ll.length; i += 1) {
    for (let j = i + 1; j < ll.length; j += 1) {
      const d = distanceMeters(ll[i], ll[j])
      if (d > far) {
        far = d
        pair = [ll[i], ll[j]]
      }
    }
  }
  if (pair === null || far < 10) return null
  const [a, b] = pair
  const wetA = sea(a)
  const wetB = sea(b)
  let end = a
  let base = b
  if (wetB && !wetA) [end, base] = [b, a]
  else if (wetA === wetB && facing !== null) {
    /* Along the facing: the end farther out to sea. */
    const f = (facing * Math.PI) / 180
    const out = (p: LatLon) => Math.sin(f) * p.lon * Math.cos((p.lat * Math.PI) / 180) + Math.cos(f) * p.lat
    if (out(b) > out(a)) [end, base] = [b, a]
  }
  return { end, base, lengthM: far }
}
