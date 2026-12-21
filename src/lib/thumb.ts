/*
 * A still satellite picture of the venue: the Wind page's dial over the real
 * coastline (Batch Flow, Section 6).
 *
 * SIMPLE-8d-1e, Section 5: from Esri World Imagery's map TILES, the same
 * tiles the live map streams (src/lib/offlineSources.ts), composed on the
 * phone (src/core/groundTiles.ts). It was Esri's export endpoint with a box
 * round the spot to 5 decimals; a tile request tells Esri which map tiles,
 * the disclosure the map already makes ("map-tiles" in the location gate's
 * SERVICES).
 */
import type { LatLon } from '../core/geo.ts'
import { groundTiles } from '../core/groundTiles.ts'

export const ESRI_TILE = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile'

export interface GroundPicture {
  /** One name for the picture, for its loaded state. */
  key: string
  tiles: { href: string; left: number; top: number; size: number }[]
}

/**
 * A square picture of the ground round a point, `halfM` metres each way,
 * north up, about `px` pixels across, as the tiles that cover it.
 */
export function squareThumb(at: LatLon, px = 512, halfM = 900): GroundPicture {
  const tiles = groundTiles(at, halfM, px).map((t) => ({ href: `${ESRI_TILE}/${t.z}/${t.y}/${t.x}`, left: t.left, top: t.top, size: t.size }))
  return { key: tiles.map((t) => `${t.href}@${t.left.toFixed(4)},${t.top.toFixed(4)}`).join(' '), tiles }
}
