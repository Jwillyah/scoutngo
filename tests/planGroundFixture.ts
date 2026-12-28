/*
 * THE VB PIER'S GROUND FOR THE PLAN'S TESTS (PLAN A SHOOT v2, 3; patch
 * plan2-34): the gate's own recorded OpenFreeMap tiles
 * (scripts/gate/tiles/openfreemap/14/4734/6385 and 6386, recorded by
 * scripts/gate/record-tiles.mjs), the same tiles the browser audits are
 * served, read the way the app reads them (src/lib/planGroundData.ts).
 */
import { readFileSync } from 'node:fs'
import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import type { PlanGround } from '../src/core/planGround.ts'
import { GROUND_RADIUS_M, GROUND_ZOOM, groundFromTile, mergeGround } from '../src/lib/planGroundData.ts'
import { boxAround, tilesInBox } from '../src/lib/tileRange.ts'

export const TZ = 'America/New_York'
export const PIER = { name: 'VB Pier', lat: 36.8436, lon: -75.9713 }

export function vbGround(): PlanGround {
  const ids = tilesInBox(boxAround(PIER, GROUND_RADIUS_M), GROUND_ZOOM)
  return mergeGround(
    ids.map((id) => {
      const bytes = readFileSync(`scripts/gate/tiles/openfreemap/${GROUND_ZOOM}/${id.x}/${id.y}.pbf`)
      return groundFromTile(new VectorTile(new PbfReader(new Uint8Array(bytes))), { x: id.x, y: id.y, z: GROUND_ZOOM })
    }),
  )
}

