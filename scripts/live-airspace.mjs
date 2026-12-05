/*
 * LIVE SMOKE CHECK: THE BAKED FAA DATA AGAINST THE FAA'S OWN SERVICE
 * (Batch SIMPLE-5, Section 3). NOT IN THE GATE: it reaches a live host. The
 * orchestrator runs it before a push.
 *
 * Usage:  node scripts/live-airspace.mjs
 * Exits:  0 every point agrees (or offline: a loud warning, nothing checked);
 *         1 a point disagrees.
 *
 * For each fixture point (src/core/airspaceFixtures.ts: the Coach House in
 * Norfolk, the Virginia Beach oceanfront, Sandbridge, and the brief's Norfolk
 * and Virginia Beach points) it asks the FAA's ArcGIS services, at the point,
 *
 *   Class_Airspace            the shapes whose floor is the surface
 *                             (LOWER_VAL 0 and LOWER_CODE SFC)
 *   FAA_UAS_FacilityMap_Data  the grid square's ceiling and its LAANC routes
 *
 * and compares them with what the app reads from its baked extract: the
 * surface classes, the ceiling and the route. It also prints the shelves
 * (floors above the surface) so a "Class C" over a point can be read for
 * what it is.
 *
 * WHAT LEAVES THE MACHINE: the fixture points (public places, none of them
 * anybody's position) to the FAA's ArcGIS organisation, and the project's
 * identification and nothing else (CLAUDE.md, Privacy).
 */
import { AIRSPACE_FIXTURES } from '../src/core/airspaceFixtures.ts'
import { airspaceAt, decodeShape } from '../src/core/airspaceLookup.ts'
import { decodeGrid, lookupCell } from '../src/core/faaGrid.ts'
import { laancPath } from '../src/core/laanc.ts'
import { AIRSPACE_COORD_PRECISION, AIRSPACE_SHAPES } from '../src/data/airspace.ts'
import { UASFM_CELLS_PER_DEGREE, UASFM_GRID, UASFM_PROFILES } from '../src/data/uasfm.ts'

const UA = 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)'
const ORG = 'https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/arcgis/rest/services'
const YELLOW = '\x1b[33m', RED = '\x1b[31m', GREEN = '\x1b[32m', OFF = '\x1b[0m'

async function at(layer, lat, lon, outFields) {
  const q = new URLSearchParams({ f: 'json', geometry: `${lon},${lat}`, geometryType: 'esriGeometryPoint', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', outFields, returnGeometry: 'false' })
  const r = await fetch(`${ORG}/${layer}/FeatureServer/0/query?${q}`, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(15_000) })
  if (!r.ok) throw new Error(`${layer}: HTTP ${r.status}`)
  const body = await r.json()
  if (body.error !== undefined) throw new Error(`${layer}: ${JSON.stringify(body.error)}`)
  return (body.features ?? []).map((f) => f.attributes)
}

try {
  await at('Class_Airspace', 36.85, -75.98, 'OBJECTID')
} catch (e) {
  console.log(`${YELLOW}⚠ LIVE AIRSPACE CHECK SKIPPED: the FAA's ArcGIS service did not answer (${e instanceof Error ? e.message : String(e)}). Offline? Nothing was checked.${OFF}`)
  process.exit(0)
}

const shapes = AIRSPACE_SHAPES.map((s) => decodeShape(s, AIRSPACE_COORD_PRECISION))
const grid = decodeGrid(UASFM_GRID, UASFM_PROFILES, UASFM_CELLS_PER_DEGREE)
let problems = 0
let checked = 0
for (const p of AIRSPACE_FIXTURES) {
  const live = await at('Class_Airspace', p.lat, p.lon, 'CLASS,LOCAL_TYPE,NAME,LOWER_VAL,LOWER_CODE,UPPER_VAL')
  const surface = live.filter((a) => a.LOWER_VAL === 0 && a.LOWER_CODE === 'SFC' && ['B', 'C', 'D', 'E'].includes(a.CLASS))
  const shelves = live.filter((a) => !(a.LOWER_VAL === 0 && a.LOWER_CODE === 'SFC') && ['B', 'C', 'D'].includes(a.CLASS))
  const cells = await at('FAA_UAS_FacilityMap_Data', p.lat, p.lon, 'CEILING,APT1_ICAO,APT1_NAME,APT1_Enabled,MAP_EFF')
  const liveCls = [...new Set(surface.map((a) => a.CLASS))].sort().join('')
  const bakedCls = [...new Set(airspaceAt(shapes, { lat: p.lat, lon: p.lon }).map((s) => s.cls))].sort().join('')
  const cell = lookupCell(grid, p.lat, p.lon)
  const liveCeiling = cells[0]?.CEILING ?? null
  const route = laancPath(cell, 200).route
  checked += 1
  console.log(`\n${p.name} (${p.lat}, ${p.lon}) · ${p.source}`)
  console.log(`  surface, live:  ${surface.map((a) => `${a.NAME} (${a.LOWER_VAL} ${a.LOWER_CODE})`).join(' · ') || 'none'}`)
  console.log(`  shelves, live:  ${shelves.map((a) => `${a.NAME} from ${a.LOWER_VAL} ${a.LOWER_CODE}`).join(' · ') || 'none'}`)
  console.log(`  grid, live:     ${cells.map((c) => `${c.CEILING} ft · ${c.APT1_ICAO} ${c.APT1_NAME} · ${c.APT1_Enabled} · ${c.MAP_EFF}`).join(' | ') || 'no grid square'}`)
  console.log(`  the app reads:  class ${bakedCls || 'none'} · grid ${cell === null ? 'none' : `${cell.ceilingFeet} ft ${cell.icao}`} · at 200 ft: ${route}`)
  const bad = (why) => {
    console.log(`  ${RED}PROBLEM: ${why}${OFF}`)
    problems += 1
  }
  if (liveCls !== bakedCls) bad(`the FAA says surface class "${liveCls || 'none'}", the app reads "${bakedCls || 'none'}"`)
  if ((liveCeiling === null) !== (cell === null) || (cell !== null && liveCeiling !== cell.ceilingFeet)) bad(`the FAA's grid says ${liveCeiling ?? 'none'}, the app reads ${cell?.ceilingFeet ?? 'none'}`)
  if (p.expect.surfaceClasses !== liveCls) bad(`the fixture expects surface class "${p.expect.surfaceClasses || 'none'}", the FAA now says "${liveCls || 'none'}": the fixture needs looking at`)
  if (p.expect.gridFeet !== liveCeiling) bad(`the fixture expects a ${p.expect.gridFeet ?? 'no'} ft grid, the FAA now says ${liveCeiling ?? 'none'}`)
}

if (checked === 0) {
  console.log(`${RED}=== LIVE AIRSPACE ABORTED: no point checked ===${OFF}`)
  process.exit(1)
}
console.log(`\n${problems === 0 ? GREEN : RED}=== LIVE AIRSPACE PROBLEMS: ${problems} (${checked} points) ===${OFF}`)
process.exit(problems === 0 ? 0 : 1)
