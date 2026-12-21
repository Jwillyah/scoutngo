/*
 * THE WIND PAGE'S GROUND PICTURE, FROM MAP TILES (SIMPLE-8d-1e, Section 5).
 *
 * It was one Esri export with a box round the spot (5 decimals, round a
 * centre rounded to 3). It is now the web-mercator tiles that cover the same
 * square, `halfM` metres each way, at the zoom whose pixels come nearest to
 * `px` across it: the same tiles the map already asks, so Esri learns which
 * map tiles, nothing finer. Where each tile sits in the square is worked out
 * here; the picture is composed on the phone.
 */
import type { LatLon } from './geo.ts'

export const TILE_PX = 256
/** Metres a pixel at the equator, zoom 0, 256-pixel tiles (web mercator). */
const M_PER_PX_Z0 = 156_543.033_92

export interface GroundTile {
  z: number
  x: number
  y: number
  /** The tile's left and top edges and its side, as fractions of the square (0 to 1; the edge tiles run past it). */
  left: number
  top: number
  size: number
}

/** World pixel of (lat, lon) at zoom z. */
function worldPx(at: LatLon, z: number): { x: number; y: number } {
  const n = TILE_PX * 2 ** z
  const s = Math.sin((at.lat * Math.PI) / 180)
  return { x: ((at.lon + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n }
}

/** The zoom whose pixels across 2 × halfM come nearest to px. */
export function groundZoom(at: LatLon, halfM: number, px: number): number {
  const z = Math.log2((M_PER_PX_Z0 * Math.cos((at.lat * Math.PI) / 180) * px) / (2 * halfM))
  return Math.min(19, Math.max(3, Math.round(z)))
}

/** The tiles covering the square round `at`, each with its place in it. */
export function groundTiles(at: LatLon, halfM = 900, px = 512): GroundTile[] {
  const z = groundZoom(at, halfM, px)
  const c = worldPx(at, z)
  const half = halfM / ((M_PER_PX_Z0 * Math.cos((at.lat * Math.PI) / 180)) / 2 ** z)
  const span = 2 * half
  const last = 2 ** z - 1
  const out: GroundTile[] = []
  for (let ty = Math.floor((c.y - half) / TILE_PX); ty <= Math.floor((c.y + half) / TILE_PX); ty += 1) {
    for (let tx = Math.floor((c.x - half) / TILE_PX); tx <= Math.floor((c.x + half) / TILE_PX); tx += 1) {
      if (ty < 0 || ty > last) continue
      out.push({ z, x: ((tx % (last + 1)) + last + 1) % (last + 1), y: ty, left: (tx * TILE_PX - (c.x - half)) / span, top: (ty * TILE_PX - (c.y - half)) / span, size: TILE_PX / span })
    }
  }
  return out
}
