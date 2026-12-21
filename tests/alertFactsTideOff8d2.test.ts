import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getPosition, getTimes } from 'suncalc'
import { civilDawn, civilDusk } from '../src/core/lastLight.ts'
import { MODEL_TIDE_ON } from '../src/core/modelTide.ts'
import { alertFactKind, alertSheetFacts, stormFactLine } from '../src/core/stormFacts.ts'
import { sunBoundaries, sunHero } from '../src/core/sunMoonNight.ts'
import { formatClock } from '../src/core/timezone.ts'
import { STATIONS_URL } from '../src/lib/noaa.ts'
import { tideStationLine } from '../src/lib/planChips.ts'
import { clearTides, NO_TIDE_STATION, tideAnswer, tideNoneWords, type TideInfo } from '../src/lib/useTide.ts'

const src = (f: string): string => readFileSync(f, 'utf8')

/*
 * SIMPLE-8d-2, 0.1 (Jwilly, 21 Dec): the line under a warning says the fact
 * that fits the warning. Under a Gale Warning with the water known it said
 * "Water +2 ft above normal · Sewells Point", the gust nowhere.
 */
describe('the alert line says the fact that fits the alert', () => {
  const T0 = new Date('2026-12-14T13:00:00Z')
  const kt = (mps: number) => `${Math.round(mps / 0.514444)} kt`
  const clk = (d: Date) => formatClock(d, 'America/New_York')
  const gust = { label: 'Cape Henry', kt: 38, at: new Date(T0.getTime() - 10 * 60_000) }
  const water = 'Water +2 ft above normal · Sewells Point 7:54 AM'
  const base = { water, gust, now: T0, wind: kt, clock: clk, started: true }

  it('one table: wind alerts the gust, water alerts the level, unknown names nothing', () => {
    const want: [string, 'gust' | 'water' | null][] = [
      ['Gale Warning', 'gust'],
      ['Storm Warning', 'gust'],
      ['Hurricane Force Wind Warning', 'gust'],
      ['Hurricane Warning', 'gust'],
      ['Tropical Storm Warning', 'gust'],
      ['Small Craft Advisory', 'gust'],
      ['High Wind Warning', 'gust'],
      ['Wind Advisory', 'gust'],
      ['Coastal Flood Warning', 'water'],
      ['Coastal Flood Advisory', 'water'],
      ['Flood Warning', 'water'],
      ['Flash Flood Warning', 'water'],
      ['Storm Surge Warning', 'water'],
      ['High Surf Advisory', 'water'],
      ['Winter Storm Warning', null],
      ['Dense Fog Advisory', null],
    ]
    for (const [event, kind] of want) expect(alertFactKind(event), event).toBe(kind)
  })
  it('a Gale Warning says the gust, not the water (it said the water)', () => {
    expect(stormFactLine({ ...base, event: 'Gale Warning' })).toBe('Peak gust 38 kt · Cape Henry 7:50 AM')
    expect(stormFactLine({ ...base, event: 'Small Craft Advisory', started: false })).toBe('Now: gusts 38 kt')
  })
  it('a Coastal Flood Warning says the water', () => {
    expect(stormFactLine({ ...base, event: 'Coastal Flood Warning' })).toBe(water)
  })
  it('an unknown name keeps the old rule: water if known, else the gust', () => {
    expect(stormFactLine({ ...base, event: 'Winter Storm Warning' })).toBe(water)
    expect(stormFactLine({ ...base, event: 'Winter Storm Warning', water: null })).toBe('Peak gust 38 kt · Cape Henry 7:50 AM')
  })
  it('the fitting fact unknown, the other is said; neither known, nothing (never "clear")', () => {
    expect(stormFactLine({ ...base, event: 'Gale Warning', gust: null })).toBe(water)
    expect(stormFactLine({ ...base, event: 'Coastal Flood Warning', water: null })).toBe('Peak gust 38 kt · Cape Henry 7:50 AM')
    expect(stormFactLine({ ...base, event: 'Gale Warning', gust: null, water: null })).toBeNull()
  })
  it('the sheet says every fact known, each with station and time, the fitting one first', () => {
    const f = { water, gust, wind: kt, clock: clk }
    expect(alertSheetFacts({ ...f, event: 'Gale Warning' })).toEqual(['Peak gust 38 kt · Cape Henry 7:50 AM', water])
    expect(alertSheetFacts({ ...f, event: 'Coastal Flood Warning' })).toEqual([water, 'Peak gust 38 kt · Cape Henry 7:50 AM'])
    expect(alertSheetFacts({ ...f, event: 'Gale Warning', water: null, gust: null })).toEqual([])
    for (const l of alertSheetFacts({ ...f, event: 'Gale Warning' })) expect(l).not.toMatch(/\b(clear|safe|calm|fine)\b/i)
  })
  it('the home passes the warning name and the sheet facts; the sheet puts them over each alert\'s text', () => {
    const home = src('src/components/TileHome.tsx')
    expect(home).toContain('event: warn?.what ?? null')
    expect(home.match(/sheetFacts=\{sheetFacts\}/g)?.length).toBe(2)
    const strip = src('src/components/AlertStrip.tsx')
    expect(strip.indexOf('data-sheet-facts')).toBeGreaterThan(strip.indexOf('halerts__event'))
    expect(strip.indexOf('data-sheet-facts')).toBeLessThan(strip.indexOf('halerts__headline'))
  })
})

/*
 * SIMPLE-8d-2, 0.2 (Jwilly, 21 Dec): the model tide stays off. Past 50 km of
 * every NOAA station the screens said "Waiting for NOAA." under a model
 * status most of them did not know; now no sea_level request goes out and
 * every screen says "No tide station nearby".
 */
describe('the model tide is off: no request, and "No tide station nearby"', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    clearTides()
  })
  it('the flag is off', () => {
    expect(MODEL_TIDE_ON).toBe(false)
  })
  it('a spot 60 km off the coast: no sea_level request, no-station, the one wording', async () => {
    const stations = readFileSync('tests/data/tide-stations-curated.json', 'utf8')
    const asked: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(String(url))
      if (String(url).startsWith(STATIONS_URL)) return new Response(stations, { status: 200 })
      return new Response('{}', { status: 200 })
    })
    /* 36.6 N 75.2 W, the Atlantic east of Sandbridge: the nearest curated NOAA station further than 50 km. */
    const t = await tideAnswer({ lat: 36.6, lon: -75.2 }, new Date('2026-12-21T15:00:00Z'))
    console.log(`    asked: ${asked.map((u) => u.slice(0, 90)).join(' | ')}`)
    console.log(`    answer: ${JSON.stringify(t)}`)
    expect(asked.some((u) => u.includes('sea_level'))).toBe(false)
    expect(t.status).toBe('no-station')
    if (t.status === 'no-station') expect(t.nearestKm).toBeGreaterThan(50)
    expect(tideNoneWords(t, { waiting: 'Waiting for NOAA.' })).toBe(NO_TIDE_STATION)
    expect(tideStationLine(t)).toBe(NO_TIDE_STATION)
  })
  it('one selector: no station says so, still asking keeps the waiting words', () => {
    const none: TideInfo = { status: 'no-station', nearestKm: 62, nearestName: 'Duck' }
    expect(tideNoneWords(none, { waiting: 'Waiting for NOAA.' })).toBe('No tide station nearby')
    expect(tideNoneWords(none, { waiting: 'x', away: (km) => `${km} km` })).toBe('No tide station nearby. The closest, Duck, is 62 km away.')
    expect(tideNoneWords({ status: 'loading' }, { waiting: 'Waiting for NOAA.' })).toBe('Waiting for NOAA.')
    expect(tideNoneWords({ status: 'model', extremes: [], nearestKm: 90 }, { waiting: 'Waiting for NOAA.' })).toBe(NO_TIDE_STATION)
    expect(tideNoneWords({ status: 'unavailable', reason: 'NOAA returned HTTP 500.' }, { waiting: 'w' })).toBe('NOAA returned HTTP 500.')
    expect(tideNoneWords({ status: 'unavailable', reason: 'NOAA returned HTTP 500.' }, { waiting: 'w', reason: false })).toBe('w')
  })
  it('every screen that said a wait or its own no-station words reads the selector', () => {
    for (const f of ['TidePageV2', 'WeatherPanel', 'FishPage', 'SurfGlass', 'SurfTapIn', 'PlanMode', 'TileHome']) {
      const s = src(`src/components/${f}.tsx`)
      expect(s, f).toContain('tideNoneWords(')
      expect(s, f).not.toMatch(/No tide station near here|no tide station near'|No station near this venue/)
    }
  })
})

/*
 * SIMPLE-8d-2, 0.3 (Jwilly, 21 Dec): the Sun page's First light phase started
 * at the glow's −4°, while its "First light" time is civil dawn, −6°: the hero
 * said "Blue hour" for the first minutes after "First light 6:43 AM".
 */
describe('First light starts at civil dawn; the evening mirror ends at last light', () => {
  const VB = { lat: 36.84, lon: -75.97 }
  const DAY = new Date('2026-12-21T17:00:00Z')
  const MIN = 60_000
  it('two minutes after civil dawn the phase is First light (it was Blue hour), and it ends at sunrise', () => {
    const dawn = civilDawn(DAY, VB.lat, VB.lon)!
    const t = new Date(dawn.getTime() + 2 * MIN)
    const alt = getPosition(t, VB.lat, VB.lon).altitude
    const h = sunHero(t, VB.lat, VB.lon)
    console.log(`    civil dawn ${dawn.toISOString()}, +2 min the sun ${alt.toFixed(2)}° -> ${h.word}, ends ${h.endsAt?.toISOString()}`)
    expect(alt).toBeLessThan(-4)
    expect(h.phase).toBe('first-light')
    expect(Math.abs((h.endsAt?.getTime() ?? 0) - (getTimes(DAY, VB.lat, VB.lon).sunrise as Date).getTime())).toBeLessThan(MIN)
    const dawnEdge = sunBoundaries(new Date(dawn.getTime() - 30 * MIN), new Date(dawn.getTime() + 30 * MIN), VB.lat, VB.lon).find((b) => b.kind === 'dawn')!
    expect(dawnEdge.at.getTime()).toBe(dawn.getTime())
    expect(dawnEdge.starts).toBe('first-light')
  })
  it('the evening: Blue hour until last light (civil dusk), Dark from it', () => {
    const dusk = civilDusk(DAY, VB.lat, VB.lon)!
    expect(sunHero(new Date(dusk.getTime() - 2 * MIN), VB.lat, VB.lon).phase).toBe('blue')
    expect(Math.abs((sunHero(new Date(dusk.getTime() - 2 * MIN), VB.lat, VB.lon).endsAt?.getTime() ?? 0) - dusk.getTime())).toBeLessThan(1000)
    expect(sunHero(new Date(dusk.getTime() + 2 * MIN), VB.lat, VB.lon).phase).toBe('dark')
  })
})
