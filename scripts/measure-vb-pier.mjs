/*
 * MEASURE THE VIRGINIA BEACH FISHING PIER ON THE MAP (PLAN A SHOOT v2, section 5).
 *
 * Usage:   node scripts/measure-vb-pier.mjs
 * Writes:  measurements/<today>-vb-pier.md
 *
 * The line-up's pier is the map's own (src/core/planGround.ts spotPier, the
 * OpenFreeMap vector tiles' transportation class pier, from OSM
 * man_made=pier), not the 1,300 ft the earlier table guessed. This reads the
 * gate's recorded tiles (scripts/gate/tiles/openfreemap/14), the same the
 * tests read, the way the app reads them, and says how long the pier is,
 * which way it points, and how far its end stands past the map's waterline
 * (src/core/planPositions.ts landfall walked back down the pier). Nothing is
 * fetched.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { bearingBetween, distanceMeters } from '../src/core/geo.ts'
import { groundTests, spotPier } from '../src/core/planGround.ts'
import { landfall } from '../src/core/planPositions.ts'
import { GROUND_RADIUS_M, GROUND_ZOOM, groundFromTile, mergeGround } from '../src/lib/planGroundData.ts'
import { boxAround, tilesInBox } from '../src/lib/tileRange.ts'

/* The pier's beach end as src/data/surfSpots.ts has it (vb-fishing-pier), and its facing there. */
const SPOT = { lat: 36.8436, lon: -75.9713 }
const FACING = 100
const FT = 0.3048

const ids = tilesInBox(boxAround(SPOT, GROUND_RADIUS_M), GROUND_ZOOM)
const files = ids.map((id) => `scripts/gate/tiles/openfreemap/${GROUND_ZOOM}/${id.x}/${id.y}.pbf`)
const ground = mergeGround(ids.map((id, i) => groundFromTile(new VectorTile(new PbfReader(new Uint8Array(readFileSync(files[i])))), { z: GROUND_ZOOM, x: id.x, y: id.y })))
const t = groundTests(ground)
const pier = spotPier(SPOT, ground, t.sea, FACING)
if (pier === null) throw new Error('No pier on the recorded tiles near the spot.')
const axis = bearingBetween(pier.base, pier.end)
const fall = landfall(pier.end, (axis + 180) % 360, t)
const past = fall === null ? null : distanceMeters(pier.end, fall.at)

const today = new Date().toISOString().slice(0, 10)
const r5 = (v) => v.toFixed(5)
const lines = [
  `# The Virginia Beach Fishing Pier, on the map's tiles (${today})`,
  '',
  'Run: `node scripts/measure-vb-pier.mjs`. Read, no network: the recorded OpenFreeMap tiles',
  ...files.map((f) => `- ${f}`),
  `around ${SPOT.lat}, ${SPOT.lon} (radius ${GROUND_RADIUS_M} m, zoom ${GROUND_ZOOM}), beach facing ${FACING}, through`,
  'src/lib/planGroundData.ts groundFromTile and src/core/planGround.ts spotPier.',
  '',
  `Pier polygons on the tiles: ${ground.piers.polygons.length}; pier lines: ${ground.piers.lines.length}.`,
  '',
  `End to end (the two points of its outline farthest apart, turf distance): ${pier.lengthM.toFixed(1)} m, ${Math.round(pier.lengthM / FT)} ft.`,
  `Base ${r5(pier.base.lat)}, ${r5(pier.base.lon)}; end ${r5(pier.end.lat)}, ${r5(pier.end.lon)}; base to end bearing ${axis.toFixed(1)} degrees.`,
  past === null
    ? 'Walking back down the pier from its end, no landfall was found.'
    : `Walking back down the pier from its end, landfall (${fall.ground}) ${past.toFixed(1)} m, ${Math.round(past / FT)} ft, from the end.`,
  '',
  'Map data (c) OpenStreetMap contributors (ODbL), served by OpenFreeMap.',
  '',
]
mkdirSync('measurements', { recursive: true })
writeFileSync(`measurements/${today}-vb-pier.md`, lines.join('\n'))
console.log(lines.join('\n'))
