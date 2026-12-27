import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ANCHOR_REACH } from '../core/surfAnchor.ts'
import { showForPicks } from '../core/homePicks.ts'
import { spotStats } from '../core/spotSkill.ts'
import { HANDOFF_KM, pickHandoff } from '../core/surfHandoff.ts'
import { buoySeaParts, seaReach } from '../core/surfTransform.ts'
import { advisoryDays, weekStrip } from '../core/surfWeekStrip.ts'
import { SURF_DETAIL_PAGE, SURF_TAPIN_PAGE, WHAT_BEFORE_WHERE } from '../config/flags.ts'
import { SURF_SPOTS } from '../data/surfSpots.ts'
import { factorHere } from '../lib/beachFactorHere.ts'
import type { BuoyReading } from '../lib/buoy.ts'
import { buoyLean } from '../lib/surfPageData.ts'
import { MARINE_NAMES, type Hourly } from '../lib/tideSheetData.ts'
import { surfNowFrom } from '../lib/useSurfNow.ts'
import type { SurfSea } from '../lib/useSurfSea.ts'
import { SurfWeekStrip } from './SurfWeekStrip.tsx'
import { TileHome } from './TileHome.tsx'
import { clearHomeSnapshots } from '../lib/homeSnapshot.ts'
import REPLAY from '../../tests/data/surf-2026-12-replay/sandbridge.json'
import BUOY_ROWS from '../../tests/data/buoy-2026-12-25-44099.json'
import APP_SRC from '../App.tsx?raw'
import BRIEF_SRC from '../lib/useBriefing.ts?raw'
import SURF_SEA_SRC from '../lib/useSurfSea.ts?raw'

/*
 * POLISH-3b, 1: A FRESH INSTALL LOOKS LIKE THE REAL APP (25 Dec 11:30,
 * Sandbridge, the app deleted and added again: Surf 2–3 ft and "NWS" on Fri
 * and Sat, where the old install 15 min before said 3–4 ft Fair and
 * Surfline 3–4).
 *
 * THE 25 DEC FIXTURE, BUILT (nothing of that morning's forecast was kept):
 *   the sea     Open-Meteo Marine's archived run along Sandbridge's beach
 *               normal (tests/data/surf-2026-12-replay/sandbridge.json, real
 *               numbers, asked 19 Dec), the 15 Dec 11:00 UTC hour held for
 *               the week from 25 Dec: the beach's own cell (0 km) and the
 *               offshore handoff cell pickHandoff chooses from it (25 km)
 *   the buoy    Cape Henry (44099) at 15:26 UTC on 25 Dec, the row the buoy
 *               card had at 11:15 (tests/data/buoy-2026-12-25-44099.json):
 *               0.8 m 11.8 s ESE swell under a 1.7 m NW wind sea going out
 *   the wind    4 m/s from the NW (the buoy's wind sea), all week
 *   the alerts  a Small Craft Advisory from 25 Dec 10 AM to 26 Dec 11 PM
 *               (Fri and Sat), the shape of tests/data/alerts-2026-12-24-vb.json
 *   storage     empty: no per-spot check (spotStats of no samples)
 */
const rep = REPLAY as unknown as { cells: { km: number; cell: { lat: number; lon: number }; meanHsM: number; hours: Record<string, (number | null)[]> }[] }
const row = (BUOY_ROWS as unknown as { rows: { utc: string; WVHT: number; SwH: number; SwP: number; WWH: number; WWP: number; SwD: string; WWD: string; APD: number; MWD: number }[] }).rows.find((r) => r.utc === '2026-12-25T15:26')!
const SANDBRIDGE = SURF_SPOTS.find((s) => s.id === 'sandbridge')!
const TZ = 'America/New_York'
const NOW = new Date('2026-12-25T16:30:00Z')
const HOUR_INDEX = 1
const T0 = Date.UTC(2026, 11, 25, 0)
const times = Array.from({ length: 24 * 8 }, (_, i) => T0 + i * 3_600_000)
const marineOf = (cell: (typeof rep.cells)[number]): Hourly => ({ times, values: Object.fromEntries(MARINE_NAMES.map((n) => [n, times.map(() => cell.hours[n]?.[HOUR_INDEX] ?? null)])) })
const wind: Hourly = { times, values: { wind_speed_10m: times.map(() => 4), wind_direction_10m: times.map(() => 315), wind_gusts_10m: times.map(() => null) } }
const cells = rep.cells.filter((c) => (HANDOFF_KM as readonly number[]).includes(c.km))
const handoff = pickHandoff(cells)!
type Ok = Extract<BuoyReading, { status: 'ok' }>
const BUOY: Ok = {
  status: 'ok',
  buoy: { id: '44099', name: 'Cape Henry, VA', at: { lat: 36.915, lon: -75.722 }, km: 30 } as Ok['buoy'],
  at: new Date(`${row.utc}:00Z`),
  waveM: row.WVHT,
  periodS: row.APD,
  fromDeg: row.MWD,
  split: { swellM: row.SwH, swellS: row.SwP, swellFrom: row.SwD, windWaveM: row.WWH, windWaveS: row.WWP, windWaveFrom: row.WWD } as Ok['split'],
}
const FACTOR = factorHere(SANDBRIDGE.at, [])
const EMPTY = spotStats([], 0)
const sea = (cell: (typeof rep.cells)[number], facing: number | null): SurfSea => ({ status: 'ready', marine: marineOf(cell), wind, facing, facingState: facing === null ? 'unavailable' : 'ok', buoy: BUOY, buoys: [BUOY], factor: FACTOR, buoyAsked: true })
const ADVISORY = [{ event: 'Small Craft Advisory', onset: new Date('2026-12-25T15:00:00Z'), ends: new Date('2026-12-27T04:00:00Z') }]

describe('the fixture is the morning the batch describes', () => {
  it('the handoff cell is 25 km out; the buoy’s sea mostly heads away from Sandbridge', () => {
    expect(handoff.km).toBe(25)
    expect(seaReach(buoySeaParts(BUOY), SANDBRIDGE.facing)!).toBeLessThan(ANCHOR_REACH)
  })
})

describe('empty storage + 25 Dec: 3–4 ft, no "NWS" tag', () => {
  const read = surfNowFrom(sea(cells[handoff.index], SANDBRIDGE.facing), EMPTY, NOW, TZ)
  it('the headline is 3–4 ft Fair, the blend’s', () => {
    expect(read.week[0].call?.words).toBe('3–4 ft')
    expect(read.week[0].call?.quality).toBe('Fair')
  })
  it('THE CAUSE OF 2–3: the buoy’s plain lean took the call a band down; a buoy heading away never takes it down now', () => {
    /* POLISH-3 0 kept this reading off the card and out of the anchor; the plain lean still took it (src/lib/surfPageData.ts buoyLean). */
    expect(buoyLean(marineOf(cells[handoff.index]), wind, BUOY, SANDBRIDGE.facing, EMPTY, FACTOR, NOW.getTime(), [BUOY])).toBeNull()
    expect(surfNowFrom({ ...sea(cells[handoff.index], SANDBRIDGE.facing), buoy: null, buoys: [] }, EMPTY, NOW, TZ).week[0].call?.words).toBe('3–4 ft')
  })
  it('and the other road to 2–3: without the facing the sea is the beach cell’s, so the facing is waited for (15 s) and asked again', () => {
    expect(surfNowFrom(sea(rep.cells[0], null), EMPTY, NOW, TZ).week[0].call?.words).toBe('2–3 ft')
    expect(SURF_SEA_SRC).toMatch(/const FACING_WAIT_MS = 15_000/)
    expect(SURF_SEA_SRC).toMatch(/facingState === 'unavailable'\) return \{ ok: false/)
  })
  it('the week strip marks no day "NWS" on the glass (the advisory is in the spoken words and the day view, from the NWS, its source)', () => {
    const adv = advisoryDays(ADVISORY, read.week.map((d) => d.date), NOW, TZ)
    expect([...adv.keys()]).toEqual(['2026-12-25', '2026-12-26'])
    const strip = weekStrip(read.week.map((d) => ({ date: d.date, call: d.call, centerFt: d.hour?.centerFt ?? null, parts: d.parts, windFromDeg: d.hour?.windFromDeg ?? null })), adv, SANDBRIDGE.facing)
    const html = renderToStaticMarkup(<SurfWeekStrip strip={strip} onDay={() => {}} />)
    const shown = html.replace(/<[^>]+>/g, ' ')
    expect(shown).not.toMatch(/NWS/)
    expect(shown).toMatch(/3–4/)
  })
  it('the forecast is the blend’s only: no NWS hourly forecast in its place (tests/nwsFallback.test.ts asks it)', () => {
    expect(BRIEF_SRC).not.toMatch(/fetchNwsHourly/)
  })
})

/* ------------------------------------------------ the Home, cold and used */

const UNITS = { wind: 'kt' as const, distance: 'ft' as const, clock: 12 as const, temperature: 'F' as const }
const home = () =>
  renderToStaticMarkup(
    <TileHome venue={SANDBRIDGE.at} placeName="Sandbridge" timeZone={TZ} units={UNITS} drone={null} now={NOW} persona="surf" show={showForPicks(['surf'])} onClose={() => {}} onOpenMap={() => {}} onMenu={() => {}} onSwitchSpot={() => {}} onPersona={() => {}} onOpen={() => {}} />,
  )
let store: Record<string, string> = {}
beforeEach(() => {
  store = {}
  vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v), removeItem: (k: string) => void delete store[k], key: (i: number) => Object.keys(store)[i] ?? null, get length() { return Object.keys(store).length }, clear: () => void (store = {}) })
})
afterEach(() => {
  clearHomeSnapshots()
  vi.unstubAllGlobals()
})

describe('the first open: "What do you do outside?" and its pick', () => {
  it('shows on a fresh install, first (src/components/firstRunOrder.test.tsx renders it from empty storage)', () => {
    expect(WHAT_BEFORE_WHERE).toBe(true)
    const app = APP_SRC
    expect(app).toMatch(/const firstRunWhat = WHAT_BEFORE_WHERE && firstRunSearch && !askWhat && \(pickerDue\(\) \|\| whatAgain\)/)
    /* Its Done writes the picks and the tiles they bring: that is the Home's layout. */
    expect(app).toMatch(/const next = showForPicks\(picks\)\s+setHomeShow\(next\)/)
  })
  it('Surf: Weather, then Surf, Tide and Wind, and the row they leave is the Buoy and Cams tiles: no empty gap above Map', () => {
    const h = home()
    expect(h).toContain('data-tiles="surf tide wind"')
    expect(h).toContain('data-tile="buoy"')
    expect(h).toContain('data-tile="cams"')
  })
  it('a missing setting is the current design: the glass Surf page, whatever storage holds', () => {
    expect(SURF_TAPIN_PAGE).toBe(false)
    expect(SURF_DETAIL_PAGE).toBe(false)
  })
})

describe('a cold start renders the same Home as a used install, with the same data and pick', () => {
  it('empty storage and a used phone’s storage (its station choice, its beach, its landing and hint done) draw the same markup', () => {
    const cold = home()
    store = {
      'scoutngo.landing.v1': 'true',
      'scoutngo.homeShow.v1': JSON.stringify(showForPicks(['surf'])),
      'scoutngo.persona.v1': 'surf',
      'scoutngo.surfBeach.v1': JSON.stringify({ name: 'Sandbridge', at: SANDBRIDGE.at }),
      'scoutngo.windStation.v1': JSON.stringify({ '36.72,-75.93': { id: 'KNTU', chosenAt: NOW.getTime() - 60_000, reading: { at: NOW.getTime() - 600_000, kt: 8, gustKt: null, fromDeg: 300 } } }),
      'scoutngo.tileHint.v1': 'done',
    }
    const used = home()
    expect(used).toBe(cold)
  })
})
