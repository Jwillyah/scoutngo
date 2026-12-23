import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Hourly } from '../lib/tideSheetData.ts'

/*
 * SIMPLE-8, 4.1: THE HOME'S WEATHER TILE AND THE WEATHER PAGE SAY ONE
 * TEMPERATURE NOW. 9 Dec at 7:46 AM both said 45°, the forecast's hour, with
 * KNTU's 34° on the phone. Both now read src/lib/tempNowHere.ts: the nearest
 * airport's report under an hour old, else the forecast, said as such. Drawn
 * here: the home (TileHome) and the Weather page (WeatherPage, the glass
 * page) for the same moment and the same inputs (the pattern of
 * skyNowOne.test.tsx).
 */
vi.mock('react-dom', async (orig) => ({ ...(await orig<object>()), createPortal: (node: unknown) => node }))
vi.stubGlobal('document', { body: {} })

const NOW = new Date('2026-12-09T12:46:00Z')
const VENUE = { lat: 36.84, lon: -75.97 }
const ZONE = 'America/New_York'
const minAgo = (m: number) => new Date(NOW.getTime() - m * 60_000)
const metarAt = (m: number) => {
  const d = minAgo(m)
  return `METAR KNTU ${String(d.getUTCDate()).padStart(2, '0')}${d.toISOString().slice(11, 16).replace(':', '')}Z 00000KT 10SM BKN250 01/01 A3019 RMK AO2 T00110006`
}
/* The forecast's hours around now: 45 °F (7.2 °C) every hour. */
const H = 3_600_000
const WX: Hourly = {
  times: Array.from({ length: 30 }, (_, k) => Math.floor(NOW.getTime() / H) * H + (k - 8) * H),
  values: Object.fromEntries(
    Object.entries({ weather_code: 1, cloud_cover_low: 0, cloud_cover_mid: 0, cloud_cover_high: 40, cloud_cover: 40, temperature_2m: 7.2, precipitation_probability: 0, precipitation: 0, wind_speed_10m: 1, wind_direction_10m: 30 }).map(([k, v]) => [k, Array.from({ length: 30 }, () => v)]),
  ),
}

const input: { obs: Record<string, unknown> | null; wx: Hourly | null } = { obs: null, wx: null }
const stationAt = (m: number) => ({ id: 'KNTU', label: 'KNTU', at: minAgo(m), mps: 0, gustMps: null, fromDeg: null, rawMps: 0, rawGustMps: null, sky: null, skyAt: null, skyId: null, visMi: null, reports: [{ id: 'KNTU', name: 'Oceana', km: 6.3, at: minAgo(m), raw: metarAt(m) }] })

vi.mock('../lib/useStationObs.ts', async (orig) => ({ ...(await orig<object>()), useStationObs: () => input.obs, stationObsFresh: () => null, stationObsAnswered: () => true }))
vi.mock('../lib/useBriefing.ts', async (orig) => {
  const o = await orig<typeof import('../lib/useBriefing.ts')>()
  return {
    ...o,
    satLatestFor: () => null,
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
const { tempNowHere } = await import('../lib/tempNowHere.ts')
const { formatTemperature } = await import('../lib/units.ts')
const { clearHomeSnapshots } = await import('../lib/homeSnapshot.ts')

const UNITS = { temperature: 'F', wind: 'kt', distance: 'ft', clock: 12 } as never
const deg = (c: number | null) => formatTemperature(c, 'F').replace(/°[FC]$/, '°')
const page = () => renderToStaticMarkup(<WeatherPage venue={VENUE} placeName="Virginia Beach" timeZone={ZONE} units={UNITS} now={NOW} onBack={() => {}} onRadar={() => {}} />)
const tile = () => {
  const h = renderToStaticMarkup(<TileHome venue={VENUE} placeName="Virginia Beach" timeZone={ZONE} units={UNITS} drone={null} now={NOW} persona="drone" onClose={() => {}} onOpenMap={() => {}} onMenu={() => {}} onSwitchSpot={() => {}} onPersona={() => {}} onOpen={() => {}} />)
  const i = h.indexOf('data-tile="weather"')
  expect(i).toBeGreaterThan(-1)
  return h.slice(i)
}
const tempOf = (html: string) => /data-shared="temp" data-value="([^"]*)"/.exec(html)?.[1] ?? null
const srcOf = (html: string) => /data-temp-src="([^"]*)"/.exec(html)?.[1] ?? null
afterEach(() => clearHomeSnapshots())

describe('the home tile and the Weather page, drawn for the same moment: one temperature now', () => {
  it('a report 30 min old: both say the station\'s 34°, not the forecast\'s 45°', () => {
    Object.assign(input, { obs: stationAt(30), wx: null })
    expect(tempOf(page())).toBe('34°')
    expect(tempOf(tile())).toBe('34°')
    expect(srcOf(page())).toBe('Oceana station · 7:16 AM')
    expect(srcOf(tile())).toBe('Oceana · 7:16 AM')
  })
  it('with the forecast too, the station still wins on the tile, and the tile\'s strip Now and H/L agree with it', () => {
    Object.assign(input, { obs: stationAt(30), wx: WX })
    const t = tile()
    expect(tempOf(t)).toBe('34°')
    expect(/aria-label="Now, (\d+°)/.exec(t)?.[1]).toBe('34°')
    expect(/data-hl="[^"]*">([^<]*)</.exec(t)?.[1]).toBe('H 45° · L 34°')
    expect(deg(tempNowHere(WX, input.obs as never, NOW, ZONE).now.tempC)).toBe(tempOf(t))
  })
  /*
   * The page holds its forecast in state filled by an effect, which a static
   * draw never runs; with a forecast the page's number is the selector's
   * (held by the source test below) and the tile is drawn.
   */
  it('a report 70 min old: the forecast\'s temperature (SIMPLE-8d-2, 3: the tile no longer adds "· forecast")', () => {
    Object.assign(input, { obs: stationAt(70), wx: WX })
    const t = tile()
    const sel = tempNowHere(WX, input.obs as never, NOW, ZONE)
    expect(sel.source).toBe('forecast')
    expect(tempOf(t)).toBe('45°')
    expect(tempOf(t)).toBe(deg(sel.now.tempC))
    /* SIMPLE-8d-2, 3 (Jwilly, 14 Dec: drop "· forecast" on the weather tile): the sky word alone, and no "forecast" under the number either. */
    expect(/class="hwtile__line">([^<]*)</.exec(t)?.[1]).not.toMatch(/forecast/)
    expect(srcOf(t)).toBeNull()
  })
  it('no report: the forecast on the tile; nothing at all: a dash on both', () => {
    Object.assign(input, { obs: null, wx: WX })
    expect(tempOf(tile())).toBe('45°')
    Object.assign(input, { obs: null, wx: null })
    /* SIMPLE-8, 4.9: no high and no low, no "H — · L —" line under the number. */
    expect(tile()).not.toMatch(/H —|L —/)
    expect(tempOf(page())).toBe('')
    expect(srcOf(page())).toBeNull()
  })
})

/* No screen reads the forecast's hour for the temperature now any more: every one asks the one selector. */
describe('the source: one way to the temperature now', () => {
  const all = import.meta.glob('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  const read = (f: string): string => all[`/${f}`] ?? ''
  it('reads the real tree', () => {
    expect(read('src/components/TileHome.tsx').length).toBeGreaterThan(1000)
  })
  it('the tile, the Weather pages, the menu, the old home and its hours, the drone page read tempNowHere', () => {
    for (const f of ['TileHome.tsx', 'WeatherPage.tsx', 'WeatherGlass.tsx', 'Menu.tsx', 'Home.tsx', 'HomeHours.tsx', 'WeatherHome.tsx', 'DronePage.tsx']) {
      const s = read(`src/components/${f}`)
      expect(s, f).toMatch(/tempNowHere\((wx|brief\.wx), (obs|stationObs|near), now, timeZone\)/)
      /* The forecast's now is read only beside feels-like (to move it by the station's miss). */
      expect(s.split('\n').filter((l) => /'temperature_2m', now\)/.test(l) && !l.includes('feelsNow(')), f).toEqual([])
      expect(s, f).not.toMatch(/'temperature_2m', i === 0 \? now/)
    }
  })
})
