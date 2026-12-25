import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getPosition } from 'suncalc'
import { civilDawn, civilDusk, FIRST_LIGHT_WORD, LAST_LIGHT_WORD } from '../src/core/lastLight.ts'
import { MODEL_TIDE_LABEL, MODEL_TIDE_ON } from '../src/core/modelTide.ts'
import { alertFactKind, alertSheetFacts, alertWaveHeight, alertWaveWords, stormFactLine } from '../src/core/stormFacts.ts'
import { SUN_PHASE_WORD, sunBoundaries, sunHero, sunTonight } from '../src/core/sunMoonNight.ts'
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
    const want: [string, 'gust' | 'water' | 'waves' | null][] = [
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
      ['High Surf Advisory', 'waves'],
      ['High Surf Warning', 'waves'],
      ['Winter Storm Warning', null],
      ['Dense Fog Advisory', null],
    ]
    for (const [event, kind] of want) expect(alertFactKind(event), event).toBe(kind)
  })
  it('a Gale Warning says the gust, not the water (it said the water)', () => {
    expect(stormFactLine({ ...base, event: 'Gale Warning' })).toBe('Gust 38 kt at Cape Henry, 7:50 AM')
    expect(stormFactLine({ ...base, event: 'Small Craft Advisory', started: false })).toBe('Now: gusts 38 kt')
  })
  it('a Coastal Flood Warning says the water', () => {
    expect(stormFactLine({ ...base, event: 'Coastal Flood Warning' })).toBe(water)
  })
  it('an unknown name keeps the old rule: water if known, else the gust', () => {
    expect(stormFactLine({ ...base, event: 'Winter Storm Warning' })).toBe(water)
    expect(stormFactLine({ ...base, event: 'Winter Storm Warning', water: null })).toBe('Gust 38 kt at Cape Henry, 7:50 AM')
  })
  it('the fitting fact unknown, the other is said; neither known, nothing (never "clear")', () => {
    expect(stormFactLine({ ...base, event: 'Gale Warning', gust: null })).toBe(water)
    expect(stormFactLine({ ...base, event: 'Coastal Flood Warning', water: null })).toBe('Gust 38 kt at Cape Henry, 7:50 AM')
    expect(stormFactLine({ ...base, event: 'Gale Warning', gust: null, water: null })).toBeNull()
  })
  it('the sheet says every fact known, each with station and time, the fitting one first', () => {
    const f = { water, gust, wind: kt, clock: clk }
    expect(alertSheetFacts({ ...f, event: 'Gale Warning' })).toEqual(['Gust 38 kt at Cape Henry, 7:50 AM', water])
    expect(alertSheetFacts({ ...f, event: 'Coastal Flood Warning' })).toEqual([water, 'Gust 38 kt at Cape Henry, 7:50 AM'])
    expect(alertSheetFacts({ ...f, event: 'Gale Warning', water: null, gust: null })).toEqual([])
    for (const l of alertSheetFacts({ ...f, event: 'Gale Warning' })) expect(l).not.toMatch(/\b(clear|safe|calm|fine)\b/i)
  })
  /*
   * SIMPLE-8d-2b, 0 (Jwilly, 21 Dec): a High Surf alert says the waves as the
   * NWS issued them, from its own text; it said the water level, which read
   * as the surf's size.
   */
  it('a High Surf alert says the waves its own text gives, not the water', () => {
    const desc = '* WHAT...Large breaking waves of 7 to 8 feet in the surf zone.\n\n* WHERE...Virginia Beach.'
    const hs = { event: 'High Surf Advisory', headline: 'High Surf Advisory issued December 21 at 3:12PM EST until December 22 at 7:00PM EST by NWS Wakefield VA', description: desc }
    console.log(`    ${hs.event}: ${JSON.stringify(alertWaveHeight(hs.headline, hs.description))} -> ${alertWaveWords(hs)}`)
    expect(alertWaveHeight(hs.headline, hs.description)).toEqual({ lo: 7, hi: 8 })
    expect(alertWaveWords(hs)).toBe('Waves 7–8 ft · NWS')
    expect(stormFactLine({ ...base, event: 'High Surf Advisory', waves: alertWaveWords(hs) })).toBe('Waves 7–8 ft · NWS')
    expect(alertSheetFacts({ ...hs, water, gust, wind: kt, clock: clk })).toEqual(['Waves 7–8 ft · NWS', water, 'Gust 38 kt at Cape Henry, 7:50 AM'])
  })
  it('the wave height is the NWS text\'s own: other wordings, and none invented', () => {
    expect(alertWaveHeight(null, 'Breaking waves 10 to 15 ft expected.')).toEqual({ lo: 10, hi: 15 })
    expect(alertWaveHeight('', 'Dangerous surf up to 12 feet.')).toEqual({ lo: 12, hi: 12 })
    expect(alertWaveHeight('Surf of 6-9 ft', null)).toEqual({ lo: 6, hi: 9 })
    /* Seas are offshore, not the surf; a height in another sentence is not the waves'. */
    expect(alertWaveHeight(null, 'Seas 10 to 15 ft. Dangerous rip currents.')).toBeNull()
    expect(alertWaveHeight(null, 'Large breaking waves. Tides 2 feet above normal.')).toBeNull()
    expect(alertWaveWords({ event: 'Gale Warning', description: 'Waves 7 to 8 feet' })).toBeNull()
  })
  it('a High Surf alert with no height in its text keeps the old rule: water, else the gust; never "clear"', () => {
    const bare = { event: 'High Surf Warning', headline: 'High Surf Warning', description: 'Large breaking waves and strong rip currents.' }
    expect(alertWaveWords(bare)).toBeNull()
    expect(stormFactLine({ ...base, event: 'High Surf Warning', waves: alertWaveWords(bare) })).toBe(water)
    expect(stormFactLine({ ...base, event: 'High Surf Warning', waves: null, water: null })).toBe('Gust 38 kt at Cape Henry, 7:50 AM')
    expect(alertSheetFacts({ ...bare, water, gust: null, wind: kt, clock: clk })).toEqual([water])
    expect(alertSheetFacts({ ...bare, water: null, gust: null, wind: kt, clock: clk })).toEqual([])
  })
  it('the home reads the card\'s own alert text for the waves, the sheet each alert\'s', () => {
    const home = src('src/components/TileHome.tsx')
    expect(home).toContain('waves: warnWaves')
    expect(home).toContain('headline: a.headline, description: a.description, water: waterFact')
    expect(src('src/components/AlertStrip.tsx')).toContain('sheetFacts(l.alert)')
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
describe('the Open-Meteo model tide is off: no sea_level request, and "No tide station nearby" where EOT20 has nothing either', () => {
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
      /* TIDES-1 4: the EOT20 tile does not come: the old road, no station nearby. */
      if (String(url).startsWith('/tides/eot20/')) return new Response('', { status: 404 })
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
    /* TIDES-1 4: the model tide is shown again (EOT20); its words are its label. */
    expect(tideNoneWords({ status: 'model', extremes: [], nearestKm: 90 }, { waiting: 'Waiting for NOAA.' })).toBe(MODEL_TIDE_LABEL)
    expect(tideNoneWords({ status: 'unavailable', reason: 'NOAA returned HTTP 500.' }, { waiting: 'w' })).toBe('NOAA returned HTTP 500.')
    expect(tideNoneWords({ status: 'unavailable', reason: 'NOAA returned HTTP 500.' }, { waiting: 'w', reason: false })).toBe('w')
  })
  /* SIMPLE-8d-2b, 0 (Jwilly, 21 Dec): the Home Tide tile with no station said a dash as its big value over "No tide station nearby". */
  it('the Home Tide tile with no station says the words alone, no dash over them', () => {
    const home = src('src/components/TileHome.tsx')
    const row = home.split('\n').find((l) => l.includes("tideHere.status === 'no-station'") && l.includes("label: 'Tide'"))!
    expect(row).toContain('noValue: true')
    expect(row).not.toContain("'—'")
    expect(home).toContain('{noValue ? null : <span className="htile__value">')
    expect(home).toContain("(water === undefined && !noValue ? '—' : null)")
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
 * SIMPLE-8d-2, 0.3 made the morning's First light a phase from civil dawn,
 * which took the morning Blue hour away. SIMPLE-8d-2b, 0 (Jwilly, 21 Dec):
 * the phases are the old ones (Blue hour from civil dawn, −6°, to the −4°
 * glow), and First light and Last light are times on the page, not phases.
 */
describe('the morning Blue hour is back; First light and Last light are times, not phases', () => {
  const VB = { lat: 36.84, lon: -75.97 }
  const DAY = new Date('2026-12-21T17:00:00Z')
  const MIN = 60_000
  it('two minutes after civil dawn is Blue hour again, ending at the −4° glow', () => {
    const dawn = civilDawn(DAY, VB.lat, VB.lon)!
    const t = new Date(dawn.getTime() + 2 * MIN)
    const alt = getPosition(t, VB.lat, VB.lon).altitude
    const h = sunHero(t, VB.lat, VB.lon)
    const glow = sunBoundaries(new Date(dawn.getTime() - 30 * MIN), new Date(dawn.getTime() + 60 * MIN), VB.lat, VB.lon).find((b) => b.kind === 'glow')!
    console.log(`    civil dawn ${dawn.toISOString()}, +2 min the sun ${alt.toFixed(2)}° -> ${h.word}, ends ${h.endsAt?.toISOString()} (glow ${glow.at.toISOString()})`)
    expect(alt).toBeLessThan(-4)
    expect(h.phase).toBe('blue')
    expect(h.word).toBe('Blue hour')
    expect(h.endsAt?.getTime()).toBe(glow.at.getTime())
    const dawnEdge = sunBoundaries(new Date(dawn.getTime() - 30 * MIN), new Date(dawn.getTime() + 30 * MIN), VB.lat, VB.lon).find((b) => b.kind === 'dawn')!
    expect(dawnEdge.at.getTime()).toBe(dawn.getTime())
    expect(dawnEdge.starts).toBe('blue')
  })
  it('no phase is named First light or Last light', () => {
    for (const w of Object.values(SUN_PHASE_WORD)) {
      expect(w).not.toBe(FIRST_LIGHT_WORD)
      expect(w).not.toBe(LAST_LIGHT_WORD)
    }
  })
  it('First light is a time on the Sun page: civil dawn before the next sunrise', () => {
    const dusk = civilDusk(DAY, VB.lat, VB.lon)!
    const n = sunTonight(new Date(dusk.getTime() - 60 * MIN), VB.lat, VB.lon, 'America/New_York')
    const want = civilDawn(n.sunrise!.at, VB.lat, VB.lon)!
    expect(n.firstLight?.getTime()).toBe(want.getTime())
    expect(src('src/components/SunMoonNightPage.tsx')).toContain('{FIRST_LIGHT_WORD} {clock(tonight.firstLight)}')
  })
  it('the evening: Blue hour until last light (civil dusk), Dark from it, and Last light a row', () => {
    const dusk = civilDusk(DAY, VB.lat, VB.lon)!
    expect(sunHero(new Date(dusk.getTime() - 2 * MIN), VB.lat, VB.lon).phase).toBe('blue')
    expect(Math.abs((sunHero(new Date(dusk.getTime() - 2 * MIN), VB.lat, VB.lon).endsAt?.getTime() ?? 0) - dusk.getTime())).toBeLessThan(1000)
    expect(sunHero(new Date(dusk.getTime() + 2 * MIN), VB.lat, VB.lon).phase).toBe('dark')
    const n = sunTonight(new Date(dusk.getTime() - 60 * MIN), VB.lat, VB.lon, 'America/New_York')
    expect(n.rows.find((r) => r.kind === 'dark')?.label).toBe(LAST_LIGHT_WORD)
  })
})
