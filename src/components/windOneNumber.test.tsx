import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { BRIEF_WIND_NAMES, parseHourly, type Hourly } from '../lib/tideSheetData.ts'
import { parseWindModels } from '../lib/windModelsData.ts'
import { DEFAULT_UNITS } from '../lib/units.ts'
import { formatShortHour } from '../core/timezone.ts'

/*
 * SIMPLE-8, 4.13: ONE WIND NUMBER FOR ONE HOUR. 9 Dec, 8:32 AM, Virginia
 * Beach, the same minute: the home's Wind tile 6 / 8 / 10 kt at 10a / 12p /
 * 2p, Wind › Charts "building to 8 kt by 2 PM", the Wind page's hour strip
 * (Surf › Wind) 4 at 11a, 5 at 1p, 3 at 3p. The tile read the briefing's
 * forecast leaned to the station (windAt); Charts the map layer's grid or the
 * five models' median; the strip the five models' median. Drawn here for the
 * same moment from the forecasts kept that morning (tests/data/
 * wind-2026-12-09-vb): the tile, Charts' bars and trend and the strip each say
 * one number for each hour, with a station report and without one.
 */
vi.mock('react-dom', async (orig) => ({ ...(await orig<object>()), createPortal: (node: unknown) => node }))
vi.stubGlobal('document', { body: {} })

const FIX = import.meta.glob('/tests/data/wind-2026-12-09-vb/*.json', { import: 'default', eager: true }) as Record<string, unknown>
const WX: Hourly = parseHourly(FIX['/tests/data/wind-2026-12-09-vb/wind.json'], BRIEF_WIND_NAMES) as Hourly
const VENUE = { lat: 36.8985, lon: -75.9873 }
const MODELS = parseWindModels(FIX['/tests/data/wind-2026-12-09-vb/windModels.json'], VENUE)
const NOW = new Date('2026-12-09T13:32:00Z')
const NY = 'America/New_York'
const H = 3_600_000
const KT = 1.943844
/* A coastal station 20 minutes old, 3 kt over the forecast: the lean every screen gets (src/core/nowcast.ts). */
const STATION = { id: 'CHYV2', label: 'Cape Henry', kind: 'coast', km: 9, why: 'nearest', sky: null, visMi: null, skyAt: null, skyId: null, at: new Date(NOW.getTime() - 20 * 60_000), mps: 4, gustMps: 5, fromDeg: 300, rawMps: 4, rawGustMps: 5 }

const input: { obs: unknown } = { obs: null }
vi.mock('../lib/useStationObs.ts', async (orig) => ({ ...(await orig<object>()), useStationObs: () => input.obs, stationObsFresh: () => null, stationObsAnswered: () => true }))
vi.mock('../lib/useBriefWind.ts', () => ({ useBriefWind: () => WX }))
vi.mock('../lib/useBriefing.ts', async (orig) => {
  const o = await orig<typeof import('../lib/useBriefing.ts')>()
  return { ...o, satLatestFor: () => null, useBriefing: (...a: Parameters<typeof o.useBriefing>) => ({ ...o.useBriefing(...a), wx: WX, settled: { sky: true, sea: true, facing: true, tide: true } }) }
})
vi.mock('../lib/useFogRain.ts', () => ({ useFogRain: () => ({ fog: null, fogAt: () => null, fogHigh: () => null, rain: null, rainLine: null, settled: true }) }))
vi.mock('../lib/blendData.ts', () => ({ useBlend: () => ({ state: null, reason: null }) }))
vi.mock('../lib/stormData.ts', async (orig) => ({ ...(await orig<object>()), useNowcast: () => null }))
vi.mock('../lib/useLiveSky.ts', () => ({ useLiveSky: () => null }))
const { TileHome } = await import('./TileHome.tsx')
const { WindCharts } = await import('./WindCharts.tsx')
const { WindContent, WindPageV2 } = await import('./WindPageV2.tsx')
const { windHours, windAt } = await import('../lib/windNow.ts')
const { windBubble } = await import('../core/weatherMapV3.ts')
const { windIn } = await import('../lib/units.ts')
const { clearHomeSnapshots } = await import('../lib/homeSnapshot.ts')

beforeAll(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
})
afterAll(() => {
  vi.useRealTimers()
  clearHomeSnapshots()
})

const UNITS = { ...DEFAULT_UNITS, wind: 'kt' as const }
const hourOf = (at: Date) => formatShortHour(at, NY)

/** The home's Wind tile: "now" and every 2 h, each with its speed, keyed by the hour they fall in. */
function tile(): Map<string, number> {
  clearHomeSnapshots()
  const h = renderToStaticMarkup(<TileHome venue={VENUE} placeName="North End" timeZone={NY} units={UNITS} drone={null} now={NOW} persona="surf" onClose={() => {}} onOpenMap={() => {}} onMenu={() => {}} onSwitchSpot={() => {}} onPersona={() => {}} onOpen={() => {}} />)
  const i = h.indexOf('data-tile="wind"')
  expect(i).toBeGreaterThan(-1)
  const cells = [...h.slice(i).matchAll(/hpic__arrowkt num">([^<]*)<\/span><span class="hpic__arrowat">([^<]*)</g)]
  expect(cells.length).toBe(5)
  return new Map(cells.map((c, k) => [k === 0 ? hourOf(NOW) : c[2], Number(c[1])]))
}

/** Wind › Charts (SIMPLE-8, 4.12: the one page): the 24 h line's knots by hour (from the hour holding now), the hour rows, and the next line. */
function charts(): { bars: Map<string, number>; rows: Map<string, number>; source: string; sub: string } {
  const h = renderToStaticMarkup(<WindCharts venue={VENUE} placeName="North End" timeZone={NY} units={UNITS} ground="day" onBack={() => {}} onMap={() => {}} onMore={() => {}} strip={null} />)
  return { ...readOne(h), sub: h }
}

/** Surf › Wind (SIMPLE-8, 4.12): the same page's body in the Surf · Tide · Wind · Buoys shell, the beach first. */
function surfWind(): { bars: Map<string, number>; rows: Map<string, number>; source: string } {
  const h = renderToStaticMarkup(<WindPageV2 venue={VENUE} placeName="North End" timeZone={NY} units={UNITS} ground="day" onBack={() => {}} onSwitch={() => {}} onMap={() => {}} />)
  expect(h).toContain('data-wind-page="surf"')
  return readOne(h)
}

function readOne(h: string): { bars: Map<string, number>; rows: Map<string, number>; source: string } {
  const kts = (/data-kts="([^"]*)"/.exec(h)?.[1] ?? '').split(',').map((v) => (v === '' ? NaN : Number(v)))
  expect(kts.length).toBe(24)
  const from = Math.floor(NOW.getTime() / H) * H
  const rows = [...h.matchAll(/class="wone__row" data-at="([^"]+)" data-kt="(\d*)"/g)].map((m) => [m[1] === 'now' ? hourOf(NOW) : m[1] === 'noon' ? '12p' : m[1], Number(m[2])] as const)
  expect(rows.length).toBe(6)
  return { bars: new Map(kts.map((v, k) => [hourOf(new Date(from + k * H)), v])), rows: new Map(rows), source: /data-wind-chart="(\w+)"/.exec(h)?.[1] ?? '' }
}

/** The Wind page's (and Surf › Wind's) hour strip: "now" and every 2 h, as WindPageV2 feeds it. */
function strip(obs: unknown, oneSeries = true): Map<string, number> {
  const from = new Date(Math.floor(NOW.getTime() / H) * H)
  const hourly = oneSeries ? { from, hours: windHours(WX, { from, hours: 12 }, obs as never, NOW) } : null
  const first = windHours(WX, { from, hours: 1 }, obs as never, NOW)[0]
  const shared = first.mps === null ? null : { mps: first.mps, fromDeg: first.fromDeg, gustMps: first.gustMps }
  const h = renderToStaticMarkup(<WindContent now={NOW} data={{ models: MODELS, measured: [] }} facing={100} placeName="North End" timeZone={NY} units={UNITS} drone={null} shared={shared} hourly={hourly} />)
  const cells = [...h.matchAll(/class="dwind__ht">([^<]*)<\/span>.*?class="dwind__hs"[^>]*>([^<]*)</g)]
  expect(cells.length).toBe(6)
  return new Map(cells.map((c) => [c[1] === 'now' ? hourOf(NOW) : c[1], Number(c[2])]))
}

describe('the forecasts kept on 9 Dec are what this test reads', () => {
  it('the briefing\'s wind and the five models both answer 8 AM to 4 PM', () => {
    expect(MODELS).not.toBeNull()
    expect(WX.times.length).toBeGreaterThan(100)
  })
})

for (const [label, obs] of [['the forecast alone', null], ['with a station report 20 min old', STATION]] as const) {
  describe(`one number for one hour, home tile = Wind › Charts = Surf › Wind (${label})`, () => {
    it('every hour the tile shows, Charts\' line and hour rows and Surf › Wind\'s say the same knots', () => {
      input.obs = obs
      const t = tile()
      const c = charts()
      const sw = surfWind()
      const s = strip(obs)
      expect(c.source).toBe('forecast')
      expect(sw.source).toBe('forecast')
      const said: string[] = []
      for (const [hour, kt] of t) {
        const bar = c.bars.get(hour)
        expect(bar, `Charts has ${hour}`).toBeDefined()
        /* "now" is the one wind now (the headline's); the line's first point is that hour's. */
        if (hour !== hourOf(NOW)) expect(bar, `Charts' line at ${hour}`).toBe(kt)
        expect(c.rows.get(hour), `Charts' row at ${hour}`).toBe(kt)
        expect(sw.rows.get(hour), `Surf › Wind's row at ${hour}`).toBe(kt)
        if (hour !== hourOf(NOW)) expect(sw.bars.get(hour), `Surf › Wind's line at ${hour}`).toBe(kt)
        if (s.has(hour)) expect(s.get(hour), `the v2 strip at ${hour}`).toBe(kt)
        said.push(`${hour} ${kt}`)
      }
      /* The strip's hours are the tile's: now (8a), 10a, 12p, 2p, 4p (it read 9a as "now", then 11a, 1p, 3p). */
      expect([...s.keys()].slice(0, 5)).toEqual([...t.keys()])
      expect(said.length).toBe(5)
    })
    it('SIMPLE-8b, 0.2: the big word, the line\'s first point, the grid\'s ground cell and the home tile\'s now are one number', () => {
      input.obs = obs
      const t = tile()
      for (const h of [charts().sub, renderToStaticMarkup(<WindPageV2 venue={VENUE} placeName="North End" timeZone={NY} units={UNITS} ground="day" onBack={() => {}} onSwitch={() => {}} onMap={() => {}} />)]) {
        const big = Number(/data-wind-now="(\d+)"/.exec(h)?.[1])
        const first = Number((/data-kts="([^"]*)"/.exec(h)?.[1] ?? '').split(',')[0])
        const ground = Number(/role="rowheader">ground<\/span><span[^>]*>(\d+)</.exec(h)?.[1])
        const row = Number(/class="wone__row" data-at="now" data-kt="(\d+)"/.exec(h)?.[1])
        expect(Number.isFinite(big)).toBe(true)
        expect([first, ground, row, t.get(hourOf(NOW))]).toEqual([big, big, big, big])
      }
    })
    it('Charts\' "Building to / Easing to" names a speed one of its hours (the tile\'s series) has', () => {
      input.obs = obs
      const c = charts()
      const m = /(Building|Easing) to (\d+ kt|calm)(?: from the [NESW]+)? by (noon|midnight|\d+[ap])/.exec(c.sub)
      if (m === null) return expect(c.sub).toMatch(/data-wind-trend="(steady|calm)"/)
      const at = m[3] === 'noon' ? '12p' : m[3] === 'midnight' ? '12a' : m[3]
      if (m[2] === 'calm') expect(c.bars.get(at) as number).toBeLessThan(5)
      else expect(c.bars.get(at)).toBe(Number(m[2].replace(' kt', '')))
    })
  })
}

describe('before SIMPLE-8 the strip was the five models\' median from the nearest hour: it disagreed with the tile on this morning', () => {
  it('the old strip (no one series) labels 9a as now and 11a, 1p, 3p after it, and says 3 at 3p where the tile says 6 at 2p (so the test above bites)', () => {
    input.obs = null
    const old = strip(null, false)
    expect([...old.keys()].slice(1, 4)).toEqual(['11a', '1p', '3p'])
    const t = tile()
    expect(old.has('2p')).toBe(false)
    expect(t.get('2p')).toBe(6)
    expect(old.get('3p')).toBe(3)
  })
  it('the one series is windAt by the hour: the tile\'s +2 h is the hour that holds it', () => {
    const hrs = windHours(WX, { from: new Date(Math.floor(NOW.getTime() / H) * H), hours: 8 }, null, NOW)
    const t = tile()
    expect(Math.round((hrs[2].mps as number) * KT)).toBe(t.get('10a'))
  })
})

/*
 * SIMPLE-8c, 2: THE WEATHER MAP'S BUBBLE IS THE SAME NUMBER. At now, at the
 * spot, the bubble says the one wind now: PlanMode's windHeadline is
 * windAt(briefing, now, station) and src/components/WindLayerV3.tsx says it
 * through windBubble. Bubble = Wind page's big number = home tile, with a
 * station report and without one.
 */
describe('SIMPLE-8c, 2: the Weather map bubble = the Wind page\'s "now" = the home tile', () => {
  for (const [label, obs] of [['the forecast alone', null], ['with a station report 20 min old', STATION]] as const) {
    it(label, () => {
      input.obs = obs
      const t = tile()
      const big = Number(/data-wind-now="(\d+)"/.exec(charts().sub)?.[1])
      const head = windAt(WX, NOW, obs as never, NOW)
      expect(head).not.toBeNull()
      const kt = (m: number | null) => windIn(m, 'kt')
      const b = windBubble(kt(head!.mps), head!.fromDeg, kt(head!.gustMps), 'kt', null)
      const said = /^(?:Calm · )?(\d+) kt/.exec(b[0])
      const n = said === null ? (b[0] === 'Calm' ? 0 : NaN) : Number(said[1])
      expect(n, `the bubble "${b.join(' / ')}"`).toBe(t.get(hourOf(NOW)))
      expect(n).toBe(big)
    })
  }
})
