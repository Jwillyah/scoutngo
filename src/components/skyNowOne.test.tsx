import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseMetarSky, type MetarSky } from '../core/metar.ts'
import type { SatRead } from '../core/goesNowcast.ts'
import type { Hourly } from '../lib/tideSheetData.ts'

/*
 * SIMPLE-8, THE HOME'S WEATHER TILE AND THE WEATHER PAGE SAY ONE SKY WORD
 * NOW. After 06441b1 the page said now's sky by src/core/weatherSkyNow.ts (a
 * report under 45 min, else the satellite's frame, else the forecast, said as
 * such) while the home's tile still took freshSky's 75 minutes and no
 * satellite: with KORF's report an hour old the tile said its "Clear" and the
 * page the forecast's "Few clouds · forecast". Both now read src/lib/
 * skyNowHere.ts. Drawn here: the home (TileHome) and the Weather page
 * (WeatherPage, the glass page) for the same moment and the same inputs.
 */
vi.mock('react-dom', async (orig) => ({ ...(await orig<object>()), createPortal: (node: unknown) => node }))
vi.stubGlobal('document', { body: {} })

const NOW = new Date('2026-12-08T12:59:00Z')
const VENUE = { lat: 36.89, lon: -76.2 }
const KORF: MetarSky = parseMetarSky('METAR KORF 081251Z 03011KT 10SM CLR 08/01 A3026 RMK AO2 SLP247 T00780006') as MetarSky
const minAgo = (m: number) => new Date(NOW.getTime() - m * 60_000)
const satRead = (overCold: number, at: Date): SatRead => ({ at, groundC: 10, canvas: true, blocked: false, farCold: 0, overCold, farDeep: 0 }) as unknown as SatRead
/* The forecast's hours around now: a few low clouds (skyCondition says "Few clouds"). */
const H = 3_600_000
const WX: Hourly = {
  times: Array.from({ length: 12 }, (_, k) => Math.floor(NOW.getTime() / H) * H + (k - 4) * H),
  values: Object.fromEntries(
    Object.entries({ weather_code: 1, cloud_cover_low: 15, cloud_cover_mid: 0, cloud_cover_high: 0, cloud_cover: 15, temperature_2m: 8, precipitation_probability: 0, precipitation: 0, wind_speed_10m: 5, wind_direction_10m: 30 }).map(([k, v]) => [k, Array.from({ length: 12 }, () => v)]),
  ),
}

/* One case's inputs, read by every screen through the mocks below. */
const input: { obs: Record<string, unknown> | null; sat: { read: SatRead; event: Date } | null; wx: Hourly | null } = { obs: null, sat: null, wx: null }
const stationAt = (m: number) => ({ sky: KORF, skyAt: minAgo(m), skyId: 'KORF', id: 'KORF', label: 'KORF', visMi: 10, at: minAgo(m), mps: 5.7, gustMps: null, fromDeg: 30, rawMps: 5.7, rawGustMps: null })

vi.mock('../lib/useStationObs.ts', async (orig) => ({ ...(await orig<object>()), useStationObs: () => input.obs, stationObsFresh: () => null, stationObsAnswered: () => true }))
vi.mock('../lib/useBriefing.ts', async (orig) => {
  const o = await orig<typeof import('../lib/useBriefing.ts')>()
  return {
    ...o,
    satLatestFor: () => input.sat,
    useBriefing: (...a: Parameters<typeof o.useBriefing>) => ({ ...o.useBriefing(...a), wx: input.wx, settled: { sky: true, sea: true, facing: true, tide: true } }),
  }
})
vi.mock('../lib/useFogRain.ts', () => ({ useFogRain: () => ({ fog: null, fogAt: () => null, fogHigh: () => null, rain: null, rainLine: null, settled: true }) }))
vi.mock('../lib/blendData.ts', () => ({ useBlend: () => ({ state: null, reason: null }) }))
vi.mock('../lib/stormData.ts', async (orig) => ({ ...(await orig<object>()), useNowcast: () => null }))
vi.mock('../lib/useLiveSky.ts', () => ({ useLiveSky: () => null }))
vi.mock('./RadarStrip.tsx', () => ({ RadarStrip: () => <div className="rstrip" /> }))
vi.mock('./MarineLine.tsx', () => ({ MarineLine: () => null }))
const { WeatherPage } = await import('./WeatherPage.tsx')
const { TileHome } = await import('./TileHome.tsx')
const { skyNowHere } = await import('../lib/skyNowHere.ts')
const { skyNowLine } = await import('../core/weatherSkyNow.ts')
const { clearHomeSnapshots } = await import('../lib/homeSnapshot.ts')
const { chipSkyNow } = await import('../lib/planChips.ts')
const { skyNowFromLayers } = await import('../lib/skyNowHere.ts')

const UNITS = { temperature: 'F', wind: 'kt', distance: 'ft', clock: 12 } as never
const pageWord = () => /data-condition[^>]*>([^<]*)</.exec(renderToStaticMarkup(<WeatherPage venue={VENUE} placeName="Norfolk" timeZone="America/New_York" units={UNITS} now={NOW} onBack={() => {}} onRadar={() => {}} />))?.[1] ?? null
const tileWord = () => {
  const h = renderToStaticMarkup(<TileHome venue={VENUE} placeName="Norfolk" timeZone="America/New_York" units={UNITS} drone={null} now={NOW} persona="drone" onClose={() => {}} onOpenMap={() => {}} onMenu={() => {}} onSwitchSpot={() => {}} onPersona={() => {}} onOpen={() => {}} />)
  const i = h.indexOf('data-tile="weather"')
  expect(i).toBeGreaterThan(-1)
  const line = /class="hwtile__line">([^<]*)</.exec(h.slice(i))?.[1] ?? null
  return line === null ? null : line.replace(/ · H\S* L\S*$/, '')
}
afterEach(() => clearHomeSnapshots())

const CASES = [
  { name: 'a report 30 min old', obs: stationAt(30), sat: null, word: 'Clear' },
  { name: 'a report 60 min old and a satellite frame 10 min old', obs: stationAt(60), sat: { read: satRead(0.9, minAgo(10)), event: minAgo(10) }, word: 'Cloud overhead' },
  { name: 'the satellite only', obs: null, sat: { read: satRead(0.3, minAgo(5)), event: minAgo(5) }, word: 'Some cloud overhead' },
  { name: 'nothing', obs: null, sat: null, word: '—' },
] as const

describe('the home tile and the Weather page, drawn for the same moment: one word', () => {
  for (const c of CASES) {
    it(c.name, () => {
      Object.assign(input, { obs: c.obs, sat: c.sat, wx: null })
      expect(pageWord()).toBe(c.word)
      expect(tileWord()).toBe(c.word)
    })
  }
})

/*
 * The page holds its forecast in state filled by an effect (fetchBriefWind),
 * which a static draw never runs, so with a forecast the page's word is
 * computed the way the page computes it (skyNowHere(venue, wx, obs, now), held
 * by the source test below) and the tile is drawn.
 */
describe('with the forecast: the tile drawn, the page computed by its own call', () => {
  const FCASES = [
    { name: 'a report 60 min old, no satellite: the forecast, said as such (not freshSky\'s 75-min "Clear")', obs: stationAt(60), word: 'Few clouds · forecast' },
    { name: 'the forecast only', obs: null, word: 'Few clouds · forecast' },
    { name: 'a report 30 min old beats the forecast', obs: stationAt(30), word: 'Clear' },
  ] as const
  for (const c of FCASES) {
    it(c.name, () => {
      Object.assign(input, { obs: c.obs, sat: null, wx: WX })
      const page = skyNowLine(skyNowHere(VENUE, WX, c.obs as never, NOW, null))
      expect(page).toBe(c.word)
      /* SIMPLE-8d-2, 3: the same word; the home tile leaves out the page's "· forecast". */
      expect(tileWord()).toBe(page?.replace(/ · forecast$/, '') ?? null)
    })
  }
})

/*
 * SIMPLE-8d-1c, 2: THE PLAN MAP'S SKY CHIP AND THE HOME'S TILE, ONE SELECTOR.
 * 11 Dec 8:23 PM: the plan chip said "Overcast", the home "Partly cloudy". The
 * chip read skyNowFromLayers on the wind request's cloud layers with no code;
 * it now reads chipSkyNow (skyNowHere on the briefing's hours), the tile's call.
 */
describe('the plan map chip and the home tile: one sky word', () => {
  for (const c of [
    { name: 'the forecast only', obs: null },
    { name: 'a report 30 min old', obs: stationAt(30) },
    { name: 'a report 60 min old', obs: stationAt(60) },
  ] as const) {
    it(c.name, () => {
      Object.assign(input, { obs: c.obs, sat: null, wx: WX })
      const chip = chipSkyNow(VENUE, WX, c.obs as never, NOW)
      expect(chip).not.toBeNull()
      expect(chip).toBe(skyNowHere(VENUE, WX, c.obs as never, NOW)?.word)
      expect(tileWord()?.split(' · ')[0]).toBe(chip)
    })
  }
  it('the old way could say another word: low cloud in the other request\'s layers, the briefing a few clouds', () => {
    Object.assign(input, { obs: null, sat: null, wx: WX })
    const old = skyNowFromLayers(VENUE, null, { low: 95, mid: 0, high: 0 }, null, NOW)?.word ?? null
    expect(old).not.toBe(chipSkyNow(VENUE, WX, null, NOW))
    expect(tileWord()?.split(' · ')[0]).toBe(chipSkyNow(VENUE, WX, null, NOW))
  })
})

/* No screen says the sky now another way: freshSky (75 min), weatherSkyNow or satLatestFor outside the one selector. */
describe('the source: one way to the sky word now', () => {
  /* Every app source as text, through Vite (the app's tsconfig has no Node types). Keys are /src/... */
  const all = import.meta.glob('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  const src = Object.entries(all).filter(([f]) => !/\.test\.tsx?$/.test(f)).map(([f, s]) => ({ f, s }))
  const read = (f: string): string => all[`/${f}`] ?? ''
  it('reads the real tree (a glob that found nothing would pass everything below)', () => {
    expect(src.length).toBeGreaterThan(300)
    expect(read('src/components/TileHome.tsx').length).toBeGreaterThan(1000)
  })
  it('freshSky is called nowhere in the app', () => {
    expect(src.filter((x) => /\bfreshSky\(/.test(x.s) && !x.f.endsWith('/core/skyWord.ts')).map((x) => x.f)).toEqual([])
  })
  it('weatherSkyNow and satLatestFor are called only by src/lib/skyNowHere.ts', () => {
    const own = (f: string) => f.endsWith('/lib/skyNowHere.ts') || f.endsWith('/core/weatherSkyNow.ts') || f.endsWith('/lib/useBriefing.ts')
    expect(src.filter((x) => !own(x.f) && /\b(weatherSkyNow|satLatestFor)\(/.test(x.s)).map((x) => x.f)).toEqual([])
  })
  it('no component hands a station report to skyCondition (only the selector does, through weatherSkyNow)', () => {
    const comps = src.filter((x) => x.f.startsWith('/src/components/'))
    expect(comps.filter((x) => /skyCondition\(\{[^)]*station: (?!null)/.test(x.s)).map((x) => x.f)).toEqual([])
  })
  it('the tile, the Weather pages, the menu, the old home and its hours read the selector', () => {
    for (const f of ['TileHome.tsx', 'WeatherPage.tsx', 'WeatherGlass.tsx', 'Menu.tsx', 'Home.tsx', 'HomeHours.tsx', 'WeatherHome.tsx']) expect(read(`src/components/${f}`), f).toMatch(/skyNowHere\(venue, (wx|brief\.wx), (obs|stationObs), now\)/)
    expect(read('src/components/PlanMode.tsx')).toContain('skyNowFromLayers(venue, null, layers, stationObs, new Date())')
    /* SIMPLE-8d-1c, 2: at now the chip asks the tile's selector on the briefing's hours first. */
    expect(read('src/components/PlanMode.tsx')).toContain('chipSkyNow(venue, briefHere, stationObs, new Date())')
    expect(read('src/lib/planChips.ts')).toContain('skyNowHere(spot, wx, obs, now)')
  })
  it('the map strip\'s shared word is the tile\'s word', () => {
    expect(read('src/components/TileHome.tsx')).toContain('shareSkyWordNow(venue, cond?.word ?? null)')
  })
})
