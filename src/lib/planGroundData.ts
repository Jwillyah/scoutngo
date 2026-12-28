/*
 * THE GROUND AROUND A PLAN'S SPOT, FROM THE MAP'S VECTOR TILES (PLAN A SHOOT
 * v2, 3; patch plan2-34): the sea, the sand, the buildings and the piers
 * (src/core/planGround.ts says which layer is which). The zoom 14 tiles over
 * GROUND_RADIUS_M around the spot, read through src/lib/vectorTiles.ts (the
 * copy on the phone first, the same cache as the photograph). What goes out
 * is tile numbers, as for every map tile; the spot does not.
 *
 * All or nothing: a tile missing is 'unavailable', because a pier or a beach
 * half drawn is a position put in the sea.
 */
import { classifyRings, type VectorTile } from '@mapbox/vector-tile'
import type { LatLon, Position } from '../core/geo.ts'
import type { GroundPolygon, PlanGround } from '../core/planGround.ts'
import { tilePointLonLat, type TileAddress } from '../core/seaTile.ts'
import { boxAround, tilesInBox } from './tileRange.ts'

/** The ground read around a spot: the pier, the beach either side and the line-up's reach. */
export const GROUND_RADIUS_M = 800
export const GROUND_ZOOM = 14

type Pt = { x: number; y: number }

/** One decoded tile's ground, in [lon, lat]. Pure: the tests feed it a recorded tile. */
export function groundFromTile(tile: VectorTile, at: TileAddress): PlanGround {
  const out: PlanGround = { sea: [], sand: [], buildings: [], piers: { polygons: [], lines: [] } }
  const ring = (pts: Pt[], extent: number): Position[] =>
    pts.map((q) => {
      const ll = tilePointLonLat(at, q.x / extent, q.y / extent)
      return [ll.lon, ll.lat] as Position
    })
  const polygons = (name: string, keep: (props: Record<string, unknown>) => boolean, into: GroundPolygon[]) => {
    const layer = tile.layers[name]
    if (layer === undefined) return
    for (let i = 0; i < layer.length; i += 1) {
      const f = layer.feature(i)
      if (f.type !== 3 || !keep(f.properties as Record<string, unknown>)) continue
      for (const rings of classifyRings(f.loadGeometry())) into.push(rings.map((r) => ring(r, layer.extent)))
    }
  }
  polygons('water', (p) => p.class === 'ocean', out.sea)
  polygons('landcover', (p) => p.class === 'sand', out.sand)
  polygons('building', () => true, out.buildings)
  polygons('transportation', (p) => p.class === 'pier', out.piers.polygons)
  const tr = tile.layers.transportation
  if (tr !== undefined) {
    for (let i = 0; i < tr.length; i += 1) {
      const f = tr.feature(i)
      if (f.type === 2 && f.properties.class === 'pier') for (const line of f.loadGeometry()) out.piers.lines.push(ring(line, tr.extent))
    }
  }
  return out
}

export function mergeGround(parts: readonly PlanGround[]): PlanGround {
  return {
    sea: parts.flatMap((p) => p.sea),
    sand: parts.flatMap((p) => p.sand),
    buildings: parts.flatMap((p) => p.buildings),
    piers: { polygons: parts.flatMap((p) => p.piers.polygons), lines: parts.flatMap((p) => p.piers.lines) },
  }
}

/** The ground around a spot, or 'unavailable' when any of its tiles cannot be had. */
export async function loadPlanGround(spot: LatLon): Promise<PlanGround | 'unavailable'> {
  const { loadVectorTile } = await import('./vectorTiles.ts')
  const ids = tilesInBox(boxAround(spot, GROUND_RADIUS_M), GROUND_ZOOM)
  const tiles = await Promise.all(ids.map((id) => loadVectorTile({ z: GROUND_ZOOM, x: id.x, y: id.y })))
  if (tiles.some((t) => t === null)) return 'unavailable'
  return mergeGround(tiles.map((t, i) => groundFromTile(t as VectorTile, { z: GROUND_ZOOM, x: ids[i].x, y: ids[i].y })))
}
