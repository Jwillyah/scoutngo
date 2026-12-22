import { describe, expect, it } from 'vitest'
import { alignAt, bigTime, bigTimeShown, clampTo, dayHour, lessSure, lessSureLabelX, MAP_RANGES, PLAY_STEP_MS, weekSnap, cloudBubble, controlsFit, forecastRainBubble, liveRainBubble, openingRange, playNext, rainRate, rangeSpan, sourceTag, windBubble } from '../src/core/weatherMapV3.ts'
import { rainAlpha, rainFieldPixels, RAIN_FIELD_RGB } from '../src/core/mapCloudField.ts'
import { destinationPoint } from '../src/core/geo.ts'
import type { RainNow } from '../src/core/rainNow.ts'
import { fetchCloudGrid } from '../src/lib/forecast.ts'
import { setForecastEdge } from '../src/lib/weatherStore.ts'
import { GRID_CELLS } from '../src/core/cloudGrid.ts'

/*
 * THE WEATHER MAP, MAP FIRST (Batch SIMPLE-8c, Sections 1-5; boards
 * docs/mockups/map3r.png, map3w.png, map3x.png): the ranges and their ticks,
 * the tag, the bubble's words, Play's end, the 15% fit.
 */
const NY = 'America/New_York'
/* Thu 10 Dec 2026, 1:34 PM EST. */
const NOW = Date.parse('2026-12-10T18:34:00Z')
const H = 3_600_000
const VB = { lat: 36.85, lon: -75.98 }

describe('the ranges (1.5): Live · 24 h · 3 days, 4-5 labelled ticks, none cut at the ends', () => {
  it('Live: the past 2 h and the next hour, "-2h -1h now +1h" (map3r)', () => {
    const s = rangeSpan('live', NOW, NY)
    expect(s.to - s.from).toBe(3 * H)
    expect(s.ticks.map((t) => t.label)).toEqual(['-2h', '-1h', 'now', '+1h'])
    expect(s.ticks[2].at).toBe(NOW)
  })
  it('24 h: from the hour, five ticks every 6 h, "1p 7p 1a 7a 1p"', () => {
    const s = rangeSpan('24h', NOW, NY)
    expect(s.to - s.from).toBe(24 * H)
    expect(s.ticks.map((t) => t.label)).toEqual(['1p', '7p', '1a', '7a', '1p'])
  })
  it('3 days: 72 h at most, a tick at each day, "Thu Fri Sat Sun"', () => {
    const s = rangeSpan('3d', NOW, NY)
    expect(s.to - s.from).toBe(72 * H)
    expect(s.ticks.map((t) => t.label)).toEqual(['Thu', 'Fri', 'Sat', 'Sun'])
    expect(s.ticks.length).toBeGreaterThanOrEqual(4)
    expect(s.ticks.length).toBeLessThanOrEqual(5)
  })
  it('every range: a tick at either end hangs inward, so its label is never cut', () => {
    for (const r of ['live', '24h', '3d'] as const) {
      const s = rangeSpan(r, NOW, NY)
      for (const t of s.ticks) {
        expect(t.x).toBeGreaterThanOrEqual(0)
        expect(t.x).toBeLessThanOrEqual(1)
        if (t.x <= 0.02) expect(t.align).toBe('start')
        if (t.x >= 0.98) expect(t.align).toBe('end')
      }
    }
    expect(alignAt(0.5)).toBe('center')
  })
  it('the openings: Rain on its radar, Wind and Clouds on the day ahead', () => {
    expect(openingRange('radar')).toBe('live')
    expect(openingRange('wind')).toBe('24h')
    expect(openingRange('clouds')).toBe('24h')
  })
})

describe('Play (5): within the chosen range, and it stops at the end', () => {
  it('steps an hour on 24 h and stops at the end, never wrapping', () => {
    const s = rangeSpan('24h', NOW, NY)
    let at = s.from
    let n = 0
    for (;;) {
      const next = playNext(s, at, '24h')
      if (next === null) break
      expect(next).toBeGreaterThan(at)
      expect(next).toBeLessThanOrEqual(s.to)
      at = next
      n += 1
      expect(n).toBeLessThan(100)
    }
    expect(at).toBe(s.to)
    expect(n).toBe(24)
  })
  it('a time from another range is held inside this one (a layer switch keeps the time)', () => {
    const s = rangeSpan('live', NOW, NY)
    expect(clampTo(s, NOW + 30 * 60_000)).toBe(NOW + 30 * 60_000)
    expect(clampTo(s, NOW + 10 * H)).toBe(s.to)
  })
})

describe('the tag (1.5; 5: Live shows RADAR, forecast FORECAST, never both)', () => {
  it('rain: a radar scan on Live is RADAR · LIVE; a nowcast frame, and 24 h and 3 days, FORECAST', () => {
    expect(sourceTag({ layer: 'radar', range: 'live', radarFrame: 'radar' })).toEqual({ text: 'RADAR · LIVE', kind: 'live' })
    expect(sourceTag({ layer: 'radar', range: 'live', radarFrame: 'nowcast' }).text).toBe('FORECAST')
    for (const range of ['24h', '3d'] as const) expect(sourceTag({ layer: 'radar', range, radarFrame: 'radar' })).toEqual({ text: 'FORECAST', kind: 'forecast' })
  })
  it('wind: STATION · LIVE only with the station in the number at now; clouds: SATELLITE · LIVE on a frame', () => {
    expect(sourceTag({ layer: 'wind', range: '24h', stationNow: true }).text).toBe('STATION · LIVE')
    expect(sourceTag({ layer: 'wind', range: '24h', stationNow: false }).text).toBe('FORECAST')
    expect(sourceTag({ layer: 'clouds', range: '3d', satellite: true }).text).toBe('SATELLITE · LIVE')
    expect(sourceTag({ layer: 'clouds', range: '3d', satellite: false }).text).toBe('FORECAST')
  })
  it('one tag, never two words of source in it', () => {
    for (const layer of ['wind', 'radar', 'clouds'] as const)
      for (const range of ['live', '24h', '3d'] as const)
        for (const on of [true, false]) {
          const t = sourceTag({ layer, range, radarFrame: on ? 'radar' : 'nowcast', stationNow: on, satellite: on })
          expect(/LIVE/.test(t.text) && /FORECAST/.test(t.text)).toBe(false)
        }
  })
})

describe('the big time', () => {
  it('"Now 1:34p" at now, "Fri 6:00a" on another day', () => {
    expect(bigTime(NOW, NOW, NY)).toBe('Now 1:34p')
    expect(bigTime(Date.parse('2026-12-11T11:00:00Z'), NOW, NY)).toBe('Fri 6:00a')
  })
  /* SIMPLE-8d-2, 1: the 21 Dec dry run's card said "Mon 1:00p" on a Monday and its bubble "Mon 3p". */
  it('no day name when it is today: "6:00a" this morning, "11:00p" tonight, "Wed 11:00p" yesterday', () => {
    expect(bigTime(Date.parse('2026-12-10T11:00:00Z'), NOW, NY)).toBe('6:00a')
    expect(bigTime(Date.parse('2026-12-11T04:00:00Z'), NOW, NY)).toBe('11:00p')
    expect(bigTime(Date.parse('2026-12-10T04:00:00Z'), NOW, NY)).toBe('Wed 11:00p')
    expect(dayHour(Date.parse('2026-12-10T20:00:00Z'), NY, NOW)).toBe('3p')
    expect(dayHour(Date.parse('2026-12-11T20:00:00Z'), NY, NOW)).toBe('Fri 3p')
    /* The satellite's own frame time keeps the same rule. */
    expect(bigTimeShown(NOW, NOW, NY, { text: 'SATELLITE · 1:10p', kind: 'live', frameAt: NOW - 24 * 60_000 })).toBe('1:10p')
    expect(bigTimeShown(NOW, NOW, NY, { text: 'SATELLITE · 11:50p', kind: 'live', frameAt: Date.parse('2026-12-10T04:50:00Z') })).toBe('Wed 11:50p')
  })
})

describe('the bubble in plain words (1.4)', () => {
  it('wind: "6 kt from the N" over the gusts and the side; calm "Calm · 3 kt W"', () => {
    expect(windBubble(6, 0, 10, 'kt', 'cross')).toEqual(['6 kt from the N', 'gusts 10 · cross-shore'])
    /* Gusts within 3 kt add nothing and are not said (SIMPLE-8, 3.4, every wind screen's rule). */
    expect(windBubble(6, 0, 7, 'kt', 'cross-offshore')).toEqual(['6 kt from the N', 'cross-offshore'])
    expect(windBubble(3, 270, null, 'kt', 'cross')).toEqual(['Calm · 3 kt W'])
    expect(windBubble(0.2, 270, null, 'kt', null)).toEqual(['Calm'])
    expect(windBubble(null, null, null, 'kt', null)[0]).toBe('— kt')
  })
  it('clouds: "Overcast" / "high + mid cloud · sun hidden", never percentages', () => {
    const b = cloudBubble(100, 4, 100, 100, true)
    expect(b).toEqual(['Overcast', 'high + mid cloud · sun hidden'])
    expect(b.join(' ')).not.toMatch(/%/)
    expect(cloudBubble(100, 0, 5, 100, true)).toEqual(['Thin high cloud', 'sun shows through'])
    expect(cloudBubble(100, 4, 100, 100, false)).toEqual(['Overcast', 'high + mid cloud'])
    expect(cloudBubble(null, null, null, null, true)[0]).toBe('Cloud —')
  })
  it('forecast rain: "Light rain" / "Thu 6a · 0.04 in/h" at the marker; dry here, "rain stays south"', () => {
    const south = destinationPoint(VB, 180, 30_000)
    const north = destinationPoint(VB, 0, 30_000)
    expect(forecastRainBubble([{ at: VB, rain: 1 }, { at: north, rain: 0 }], VB, 'Thu 6a', true)).toEqual(['Light rain', 'Thu 6a · 0.04 in/h'])
    expect(forecastRainBubble([{ at: VB, rain: 0 }, { at: south, rain: 2 }, { at: north, rain: 0 }], VB, 'Thu 6a', true)).toEqual(['Dry here', 'rain stays south'])
    expect(forecastRainBubble([{ at: VB, rain: null }], VB, 'Thu 6a', true)[0]).toBe('Rain —')
    expect(rainRate(2.54, true)).toBe('0.1 in/h')
    expect(rainRate(1.2, false)).toBe('1.2 mm/h')
  })
  it('live rain: the home banner\'s own reading, in the bubble\'s words', () => {
    const base: RainNow = { state: 'dry', intensity: null, startsAt: null, endsAt: null, endsBy: false, movingTowardDeg: null, bars: [], by: [] }
    expect(liveRainBubble(base, NOW, NOW, NY, true)).toEqual(['Dry here', 'now'])
    expect(liveRainBubble({ ...base, state: 'raining', intensity: 'light' }, NOW, NOW, NY, true)).toEqual(['Light rain', 'now'])
    expect(liveRainBubble({ ...base, state: 'starting', startsAt: new Date(NOW + 40 * 60_000) }, NOW, NOW, NY, true)).toEqual(['Dry here', 'rain starts ~2:14p'])
    expect(liveRainBubble(null, NOW, NOW, NY, true)[0]).toBe('Rain —')
  })
})

describe('the forecast rain is blue, never the radar\'s colours (3)', () => {
  it('nothing under a trace; blue where it rains; nothing where the model said nothing', () => {
    expect(rainAlpha(0)).toBe(0)
    expect(rainAlpha(null)).toBe(0)
    expect(rainAlpha(2)).toBeGreaterThan(0)
    const px = rainFieldPixels([[3, 3, 3], [3, 3, 3], [3, 3, 3]], 16)
    const mid = (8 * 16 + 8) * 4
    expect([px[mid], px[mid + 1], px[mid + 2]]).toEqual([...RAIN_FIELD_RGB])
    expect(px[mid + 3]).toBeGreaterThan(0)
    const none = rainFieldPixels([[null, null], [null, null]], 16)
    expect(none.every((v, i) => i % 4 !== 3 || v === 0)).toBe(true)
  })
})

describe('the controls take under 15% of the screen (1)', () => {
  it('a card of 124 px fits a 390 x 844 phone; 130 px does not', () => {
    expect(controlsFit(124, 844)).toBe(true)
    expect(controlsFit(130, 844)).toBe(false)
  })
})

describe('the forecast rain rides on the clouds\' own grid request (3): no new call', () => {
  it('fetchCloudGrid asks precipitation in the same one request and reads it per cell; a cell the model left out is null, never dry', async () => {
    setForecastEdge('/api/forecast')
    try {
      const asked: string[] = []
      const fake = (async (input: RequestInfo | URL) => {
        asked.push(String(input))
        const time = Array.from({ length: 24 }, (_, h) => `2026-12-10T${String(h).padStart(2, '0')}:00`)
        const wet = { hourly: { time, cloud_cover_low: time.map(() => 80), cloud_cover_mid: time.map(() => 0), cloud_cover_high: time.map(() => 0), precipitation: time.map(() => 1.2) } }
        const silent = { hourly: { time, cloud_cover_low: time.map(() => 80), cloud_cover_mid: time.map(() => 0), cloud_cover_high: time.map(() => 0) } }
        return new Response(JSON.stringify(Array.from({ length: GRID_CELLS ** 2 }, (_, i) => (i === 0 ? silent : wet))), { status: 200, headers: { 'content-type': 'application/json' } })
      }) as typeof fetch
      const got = await fetchCloudGrid({ lat: 36.85, lon: -75.98 }, new Date(NOW), NY, fake)
      expect(asked).toHaveLength(1)
      expect(new URLSearchParams(asked[0].split('?')[1]).get('hourly')?.split(',')).toContain('precipitation')
      expect(got.status).toBe('ok')
      if (got.status !== 'ok') return
      expect(got.cells.filter((c) => c.rain === 1.2)).toHaveLength(GRID_CELLS ** 2 - 1)
      expect(got.cells.filter((c) => c.rain === null)).toHaveLength(1)
    } finally {
      setForecastEdge(null)
    }
  })
})

/* SIMPLE-8d-2, 2: 7 DAYS ON THE WEATHER MAP. Live · 24 h · 3 days · 7 days; days 4-7 3-hourly, said "less sure". */
describe('7 days', () => {
  it('the fourth range, after 3 days', () => {
    expect(MAP_RANGES.map((r) => r.label)).toEqual(['Live', '24h', '3d', '7d'])
    expect(MAP_RANGES.map((r) => r.name)).toEqual(['Live', '24 hours', '3 days', '7 days'])
  })
  it('168 h from the hour, ticks every other day named by their days, the end ones hung inward, "less sure" from 72 h', () => {
    const s = rangeSpan('7d', NOW, NY)
    expect(s.to - s.from).toBe(168 * H)
    expect(s.ticks.map((t) => t.label)).toEqual(['Thu', 'Sat', 'Mon', 'Wed', 'Thu'])
    expect(s.ticks[0].align).toBe('start')
    expect(s.ticks[s.ticks.length - 1].align).toBe('end')
    expect(s.lessSureX).toBeCloseTo(72 / 168, 6)
    /* Written midway between Mon and Wed (96 h and 144 h), clear of both. */
    expect(lessSureLabelX(s)).toBeCloseTo(120 / 168, 6)
    expect(rangeSpan('3d', NOW, NY).lessSureX).toBeUndefined()
  })
  it('days 4-7 are 3-hourly: Play steps 3 h, and a time there is held to its 3-hour slot; days 1-3 are not touched', () => {
    expect(PLAY_STEP_MS['7d']).toBe(3 * H)
    const day5 = NOW + 100 * H + 47 * 60_000
    expect(weekSnap(day5, NOW) % (3 * H)).toBe(0)
    expect(Math.abs(weekSnap(day5, NOW) - day5)).toBeLessThanOrEqual(1.5 * H)
    expect(weekSnap(NOW + 30 * H + 47 * 60_000, NOW)).toBe(NOW + 30 * H + 47 * 60_000)
    expect(playNext(rangeSpan('7d', NOW, NY), rangeSpan('7d', NOW, NY).to - H, '7d')).toBe(rangeSpan('7d', NOW, NY).to)
  })
  it('the tag: LESS SURE (blue, the forecast colour) past 72 h, FORECAST before; a live tag is never touched', () => {
    expect(lessSure(NOW + 73 * H, NOW)).toBe(true)
    expect(lessSure(NOW + 71 * H, NOW)).toBe(false)
    expect(sourceTag({ layer: 'wind', range: '7d', lessSure: true })).toEqual({ text: 'LESS SURE', kind: 'forecast' })
    expect(sourceTag({ layer: 'wind', range: '7d', lessSure: false })).toEqual({ text: 'FORECAST', kind: 'forecast' })
    expect(sourceTag({ layer: 'clouds', range: '7d', satellite: true, lessSure: true }).kind).toBe('live')
  })
  it('the cloud and rain grid answers a day 4-7 time with the same one-day request (no new query shape)', async () => {
    const asked: string[] = []
    const fake = (async (u: RequestInfo | URL) => {
      asked.push(String(u))
      return new Response(JSON.stringify([]), { status: 200, headers: { 'content-type': 'application/json' } })
    }) as typeof fetch
    await fetchCloudGrid(VB, new Date(Date.now() + 150 * H), NY, fake)
    const u = new URL(asked[0] ?? 'http://x/')
    expect(u.searchParams.get('start_date')).toBe(u.searchParams.get('end_date'))
    expect(u.searchParams.get('forecast_days')).toBeNull()
  })
})
