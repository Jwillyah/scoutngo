import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
// @ts-expect-error a .mjs script without types
import { fakeAnswer } from '../scripts/openMeteoFake.mjs'
import { distanceMeters } from '../src/core/geo.ts'
import { MODEL_TIDE_KM, MODEL_TIDE_SHORT, modelTideTurns, modelTideWanted, modelTideWords, nearestStationKm } from '../src/core/modelTide.ts'
import type { TideStation } from '../src/core/tide.ts'
import { stationLabel, TIDE_STATION_MAX, tideStationShort } from '../src/core/tideWater.ts'
import { tideStationLine } from '../src/lib/planChips.ts'
import { modelTideUrl } from '../src/lib/tideSheetData.ts'
import type { TideInfo } from '../src/lib/useTide.ts'
import { edgeUrl } from '../src/lib/weatherStore.ts'

const src = (f: string): string => readFileSync(f, 'utf8')
const PLAN_SRC = src('src/components/PlanMode.tsx')
const TILE_SRC = src('src/components/TileHome.tsx')
const TIDEPAGE_SRC = src('src/lib/tidePage.ts')
const USETIDE_SRC = src('src/lib/useTide.ts')
const SHEET_SRC = src('src/lib/tideSheetData.ts')

/*
 * SIMPLE-8d-1e 4 (Jwilly, 20 Dec), items 3 and 4.
 *
 * 3. The plan strip's tide line named "Chesapeake Bay Bridge Tunnel" whole and
 *    ran off at 390 px. One function (src/core/tideWater.ts tideStationShort)
 *    makes it fit; the whole name is on the Tide page the chip opens.
 * 4. Where no NOAA station is within 50 km of the spot, the turns are
 *    Open-Meteo Marine's sea_level_height_msl, said "model tide · approx",
 *    asked through this app's forecast function. Within 50 km, never the model.
 */

/* Real NOAA tide-prediction station names, as the repo has them (src/lib/noaa.ts, measurements/, src/core/tideWater.ts, scripts/gate/fixtures.mjs). */
const REAL: [string, string][] = [
  ['Chesapeake Bay Bridge Tunnel', 'Bay Bridge Tunnel'],
  ['Lynnhaven Inlet, Virginia Pilots Dock', 'Lynnhaven Inlet'],
  ['Rudee Inlet, interior channel', 'Rudee Inlet'],
  ['Rudee Heights, Lake Wesley', 'Rudee Heights'],
  ['Lake Rudee, south end', 'Lake Rudee'],
  ['Rudee Inlet entrance', 'Rudee Inlet entrance'],
  ['Kitty Hawk (ocean)', 'Kitty Hawk (ocean)'],
  ['CBBT, Chesapeake Channel', 'CBBT'],
  ['Wrightsville Beach', 'Wrightsville Beach'],
  ['Sewells Point', 'Sewells Point'],
  ['Virginia Beach', 'Virginia Beach'],
  ['Cape Henry', 'Cape Henry'],
  ['Duck', 'Duck'],
]

describe('the tide chip names a short station (item 3)', () => {
  it('each real name, cut by the rules, fits', () => {
    for (const [name, want] of REAL) {
      const got = tideStationShort(name)
      console.log(`    ${name.padEnd(40)} -> ${got}`)
      expect(got).toBe(want)
      expect(got.length).toBeLessThanOrEqual(TIDE_STATION_MAX)
    }
  })
  it('a long name with nothing to drop is cut at a word, never mid-word', () => {
    const got = tideStationShort('Northwestmost Supercalifragilistic Harbour')
    expect(got.length).toBeLessThanOrEqual(TIDE_STATION_MAX)
    expect(tideStationShort('Alpha Bravo Charlie Delta Echo Foxtrot Golf')).toBe('Delta Echo Foxtrot Golf'.length <= 20 ? 'Delta Echo Foxtrot Golf' : 'Echo Foxtrot Golf')
  })
  it('the strip says "Tide · Bay Bridge Tunnel" for 8638863 (it said the whole name, which ran off at 390 px)', () => {
    const ok = { status: 'ok', station: { id: '8638863', name: 'Chesapeake Bay Bridge Tunnel (CBBT)' }, distanceKm: 14, distant: false, predictions: { extremes: [] } } as unknown as TideInfo
    expect(tideStationLine(ok)).toBe('Tide · Bay Bridge Tunnel')
    expect(tideStationLine({ status: 'model', extremes: [], nearestKm: 120 })).toBe(`Tide · ${MODEL_TIDE_SHORT}`)
  })
  it('the whole name is a tap away: the chip opens the Tide page, whose Station row and the chip\'s spoken words are stationLabel, uncut', () => {
    expect(stationLabel({ id: '8638863', name: 'x' } as unknown as TideStation)).toBe('Chesapeake Bay Bridge Tunnel')
    expect(TIDEPAGE_SRC).toContain("{ label: 'Station', value: stationLabel(tide.station)")
    expect(PLAN_SRC).toContain('`, ${stationLabel(tide.station)} station`')
    expect(PLAN_SRC).toContain('tideStationLine(tide)')
  })
})

const station = (id: string, name: string, lat: number, lon: number) => ({ id, name, at: { lat, lon } }) as unknown as TideStation
/* The fixture's three real stations, at NOAA's coordinates. */
const STATIONS = [station('8638863', 'Chesapeake Bay Bridge Tunnel', 36.9667, -76.1133), station('8658163', 'Wrightsville Beach', 34.2133, -77.7867), station('8571421', 'Bishops Head', 38.22, -76.0383)]
const KM_PER_DEG_LAT = 111.195

describe('the model tide only beyond 50 km of every NOAA station (item 4)', () => {
  it('both sides of 50 km, on real spots and on points due south of the Bridge Tunnel', () => {
    const pier = { lat: 36.8435575, lon: -75.9713104 }
    const hatteras = { lat: 35.2507, lon: -75.5288 }
    const at49 = { lat: 36.9667 - 49 / KM_PER_DEG_LAT, lon: -76.1133 }
    const at51 = { lat: 36.9667 - 51 / KM_PER_DEG_LAT, lon: -76.1133 }
    for (const [name, spot] of [['Virginia Beach Fishing Pier', pier], ['Cape Hatteras', hatteras], ['49 km S of CBBT', at49], ['51 km S of CBBT', at51]] as const) {
      const km = nearestStationKm(spot, STATIONS)
      console.log(`    ${name.padEnd(28)} nearest NOAA ${km?.toFixed(1)} km -> ${modelTideWanted(km) ? 'model tide' : 'NOAA'}`)
    }
    expect(modelTideWanted(nearestStationKm(pier, STATIONS))).toBe(false)
    expect(modelTideWanted(nearestStationKm(hatteras, STATIONS))).toBe(true)
    const k49 = nearestStationKm(at49, STATIONS) ?? NaN
    const k51 = nearestStationKm(at51, STATIONS) ?? NaN
    expect(Math.abs(k49 - 49)).toBeLessThan(0.3)
    expect(Math.abs(k51 - 51)).toBeLessThan(0.3)
    expect(modelTideWanted(k49)).toBe(false)
    expect(modelTideWanted(k51)).toBe(true)
    expect(modelTideWanted(MODEL_TIDE_KM)).toBe(false)
    expect(modelTideWanted(null)).toBe(true)
    expect(distanceMeters(at49, STATIONS[0].at) / 1000).toBeCloseTo(k49, 6)
  })
  it('useTide asks the model only when it is on (SIMPLE-8d-2, 0.2: it is off) and modelTideWanted says so, before any station is tried', () => {
    const i = USETIDE_SRC.indexOf('if (MODEL_TIDE_ON && modelTideWanted(nearKm))')
    expect(i).toBeGreaterThan(0)
    expect(USETIDE_SRC).toContain('const nearKm = closest?.distanceKm ?? null')
    expect(i).toBeLessThan(USETIDE_SRC.indexOf('const beach = await beachFor({ lat, lon })'))
    expect(USETIDE_SRC.match(/fetchModelTide\(/g)?.length).toBe(1)
  })
  it('the turns of a 12.42 h sea level, from the hourly series, within a few minutes and the right way round', () => {
    const t0 = Date.parse('2026-12-20T00:00:00Z')
    const P = 12.42 * 3_600_000
    const times = Array.from({ length: 48 }, (_, i) => t0 + i * 3_600_000)
    const m = times.map((t) => 0.5 * Math.cos((2 * Math.PI * (t - t0)) / P))
    const turns = modelTideTurns(times, m)
    expect(turns.map((x) => x.kind)).toEqual(['low', 'high', 'low', 'high', 'low', 'high', 'low'])
    turns.forEach((x, k) => expect(Math.abs(x.at.getTime() - (t0 + ((k + 1) * P) / 2))).toBeLessThan(5 * 60_000))
    expect(modelTideTurns(times, times.map(() => null))).toEqual([])
    expect(modelTideTurns(times, times.map(() => 0.2))).toEqual([])
  })
  it('a wiggle in the model is not a tide (Open-Meteo Marine at 35.25 N 75.53 W, asked 20 Dec for 21-22 Dec, the house User-Agent)', () => {
    const t0 = Date.parse('2026-12-21T00:00:00Z')
    /* The answer's own turning hours (m): 21 Dec 03:00 -0.51, 08:00 -0.61, 16:00 -0.49, 23:00 -0.71; 22 Dec 04:00 -0.62 and 07:00 -0.69 (a 3 h wiggle), 16:00 -0.50; straight lines between them here. */
    const at = (h: number) => t0 + h * 3_600_000
    const pts: [number, number][] = [[0, -0.54], [3, -0.51], [8, -0.61], [16, -0.49], [23, -0.71], [28, -0.62], [31, -0.69], [40, -0.5], [44, -0.6]]
    const times = Array.from({ length: 45 }, (_, i) => at(i))
    const m = times.map((t) => {
      const h = (t - t0) / 3_600_000
      const k = pts.findIndex(([x]) => x >= h)
      if (pts[k][0] === h) return pts[k][1]
      const [x0, y0] = pts[k - 1]
      const [x1, y1] = pts[k]
      return Math.round((y0 + ((y1 - y0) * (h - x0)) / (x1 - x0)) * 1000) / 1000
    })
    const turns = modelTideTurns(times, m)
    console.log(`    model turns: ${turns.map((x) => `${x.kind} ${x.at.toISOString().slice(5, 16)}`).join(', ')}`)
    expect(turns.map((x) => x.kind)).toEqual(['high', 'low', 'high', 'low', 'high'])
    expect(turns.some((x) => x.at.getTime() > at(26) && x.at.getTime() < at(33))).toBe(false)
  })
  it('the Tide page says why, the label and the next turn, and never a height', () => {
    const now = new Date('2026-12-20T00:30:00Z')
    const w = modelTideWords([{ at: new Date('2026-12-20T06:13:00Z'), feet: -1.6, kind: 'low' }], now, () => '1:13 AM')
    expect(w).toBe('No NOAA tide station within 50 km. Model tide · EOT20 · ±15 min, next low 1:13 AM.')
    expect(w).not.toMatch(/ft|feet/)
  })
  it('the home tile shows the model\'s turns alone and says so', () => {
    expect(TILE_SRC).toContain("const modelTide = tideHere.status === 'model'")
    expect(TILE_SRC).toContain('line: [{ text: modelTide ? MODEL_TIDE_SHORT :')
  })
  it('asked through this app\'s forecast function on the 0.05° grid, like the marine handoff, never straight', () => {
    const url = modelTideUrl({ lat: 35.2507, lon: -75.5288 })
    expect(url).toMatch(/^https:\/\/marine-api\.open-meteo\.com\/v1\/marine\?/)
    expect(new URL(url).searchParams.get('hourly')).toBe('sea_level_height_msl')
    const edge = edgeUrl(url, new Date('2026-12-20T15:00:00Z'), '/api/forecast')
    expect(edge.startsWith('/api/forecast?om=marine-api.open-meteo.com/v1/marine&')).toBe(true)
    expect(edge).toContain('latitude=35.25&longitude=-75.55')
    /* The one road: liveOrSaved → getWeather → weatherJson (edge first), the way fetchMarine goes; no fetch( of its own. */
    const body = SHEET_SRC.slice(SHEET_SRC.indexOf('export async function fetchModelTide'), SHEET_SRC.indexOf('/*\n * THE SEA AT THE HANDOFF CELL'))
    expect(body).toContain('liveOrSaved(')
    expect(body).not.toContain('fetch(')
  })
})

describe('the gate\'s Open-Meteo stand-in answers the model tide the way the service does', () => {
  it('a swing at sea, null inland (west of 76.5 W), through the forecast function or straight', () => {
    const now = new Date('2026-12-20T15:00:00Z')
    const sea = (fakeAnswer as (h: string, n: Date) => unknown)(edgeUrl(modelTideUrl({ lat: 35.25, lon: -75.53 }), now, 'http://127.0.0.1:5180/api/forecast'), now) as { hourly: { time: string[]; sea_level_height_msl: (number | null)[] } }
    const land = (fakeAnswer as (h: string, n: Date) => unknown)(modelTideUrl({ lat: 38.52, lon: -78.44 }), now) as { hourly: { sea_level_height_msl: (number | null)[] } }
    expect(modelTideTurns(sea.hourly.time.map((t) => Date.parse(`${t}:00Z`)), sea.hourly.sea_level_height_msl).length).toBeGreaterThan(3)
    expect(land.hourly.sea_level_height_msl.every((v) => v === null)).toBe(true)
  })
})
