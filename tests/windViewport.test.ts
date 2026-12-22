import { afterEach, describe, expect, it, vi } from 'vitest'
import { weekFarUrl as weekFarUrl0 } from '../src/lib/useWindViewport.ts'
// @ts-expect-error a .mjs script without types
import { fakeAnswer, requestShape } from '../scripts/openMeteoFake.mjs'
import { BLOCK, blocksFor, buildField, fromUV, gridStep, legendStops, MAX_BLOCKS, MAX_PARTICLES, particleCount, sampleField, toUV, windRgb, type Bounds } from '../src/core/windViewport.ts'

/* Batch Map, Section 1: the wind layer over the whole screen, from fixed blocks, smooth between points. */
const KDH_VIEW: Bounds = { south: 35.8, west: -75.95, north: 36.25, east: -75.4 }

describe('the viewport grid', () => {
  it('covers the screen with fixed blocks of 25 points, never more than MAX_BLOCKS', () => {
    for (const zoom of [5, 7, 9, 11]) {
      const span = 0.5 * 2 ** (9 - zoom)
      const b = { south: 36 - span / 2, west: -75.7 - span / 2, north: 36 + span / 2, east: -75.7 + span / 2 }
      const step = gridStep(b, zoom)
      const blocks = blocksFor(b, step)
      expect(blocks.length).toBeLessThanOrEqual(MAX_BLOCKS)
      for (const k of blocks) expect(k.points).toHaveLength(BLOCK * BLOCK)
      /* Every corner of the screen is inside some block. */
      for (const [lat, lon] of [[b.south, b.west], [b.north, b.east], [b.south, b.east], [b.north, b.west]]) {
        expect(blocks.some((k) => lat >= k.south && lat <= k.south + (BLOCK - 1) * step + step && lon >= k.west && lon <= k.west + BLOCK * step)).toBe(true)
      }
    }
  })

  it('is the same request for two phones whose screens overlap: blocks depend on where they are, not on the screen', () => {
    const step = 0.25
    const a = blocksFor(KDH_VIEW, step).map((k) => `${k.south},${k.west}`)
    const b = blocksFor({ south: 35.9, west: -75.9, north: 36.2, east: -75.5 }, step).map((k) => `${k.south},${k.west}`)
    expect(b.every((k) => a.includes(k))).toBe(true)
    /* Every point on the step's grid: no one's position in it. */
    for (const k of blocksFor(KDH_VIEW, step)) for (const p of k.points) {
      expect(Math.abs(p.lat / step - Math.round(p.lat / step))).toBeLessThan(1e-6)
      expect(Math.abs(p.lon / step - Math.round(p.lon / step))).toBeLessThan(1e-6)
    }
  })

  it('takes the 0.05° grid (the cache\'s own) from zoom 9 when it fits, 0.25° below', () => {
    expect(gridStep({ south: 36, west: -75.7, north: 36.1, east: -75.6 }, 11)).toBe(0.05)
    expect(gridStep(KDH_VIEW, 8)).toBe(0.25)
  })
})

describe('the field', () => {
  it('turns speed and direction into u, v and back (wind FROM the west moves east)', () => {
    const w = toUV(10, 270)
    expect(w.u).toBeCloseTo(10)
    expect(w.v).toBeCloseTo(0)
    const back = fromUV(w.u, w.v)
    expect(back.speedMps).toBeCloseTo(10)
    expect(back.fromDeg).toBeCloseTo(270)
  })

  it('is smooth between points: bilinear, the middle of four is their mean, a corner is its own value', () => {
    const s = (lat: number, lon: number, u: number) => ({ lat, lon, u, v: 0, gust: u + 2 })
    const f = buildField([s(36, -76, 0), s(36, -75.75, 4), s(36.25, -76, 8), s(36.25, -75.75, 12)], 0.25)
    expect(f).not.toBeNull()
    expect(sampleField(f!, 36.125, -75.875)?.u).toBeCloseTo(6)
    expect(sampleField(f!, 36, -76)?.u).toBeCloseTo(0)
    expect(sampleField(f!, 36, -75.8125)?.u).toBeCloseTo(3)
    expect(sampleField(f!, 36.125, -75.875)?.gust).toBeCloseTo(8)
    expect(sampleField(f!, 37, -76)).toBeNull()
  })
})

describe('the colours, the legend, the particles', () => {
  it('runs blue at calm to red at 30 kt and over, with the board\'s stops', () => {
    /* SIMPLE-8c, 2: Windy's ramp, purple-blue calm to violet from 35 kt. */
    expect(windRgb(0)).toEqual([86, 78, 178])
    expect(windRgb(30 / 1.9438444924406)).toEqual([216, 66, 70])
    expect(windRgb(50)).toEqual([172, 72, 192])
    expect(legendStops('kt')).toEqual(['0', '5', '10', '15', '20', '25', '30', '35+'])
    expect(legendStops('mph')[7]).toBe('40+')
  })
  it('scales particles with the screen and the zoom, capped', () => {
    expect(particleCount(390, 844, 12)).toBeGreaterThan(particleCount(390, 844, 5))
    expect(particleCount(4000, 4000, 14)).toBe(MAX_PARTICLES)
  })
})

describe('the days asked for', () => {
  it('three, or enough to reach a plan days ahead, never more than seven (the Weather map\'s 7 days past 72 h asks its own model, below)', async () => {
    const { gridDays } = await import('../src/lib/useWindViewport.ts')
    const now = Date.parse('2026-11-09T15:00:00Z')
    expect(gridDays(null, now)).toBe(3)
    expect(gridDays(new Date('2026-11-09T20:00:00Z'), now)).toBe(3)
    expect(gridDays(new Date('2026-11-13T12:00:00Z'), now)).toBe(5)
    expect(gridDays(new Date('2026-11-30T12:00:00Z'), now)).toBe(7)
  })
})

/*
 * SIMPLE-8d-2b, 2: THE WEEK'S WIND. The 8d-2 dry run's Wind on 7 days at day 6
 * said "No wind here": the page's clock was 2 Nov 20:00, the gate's Open-Meteo
 * stand-in answers forecast_days from its own now (30 Oct, FIXTURE_NOW), and
 * eight days of that end on 6 Nov 23:00, 34 h short of day 6 (8 Nov 09:00).
 * Days 4-7 now come by date from the long-range model, 3-hourly.
 */
describe('the week\'s wind past 72 h', () => {
  const CLOCK = Date.parse('2026-11-02T20:00:00Z')
  const DAY6 = new Date('2026-11-08T09:00:00Z')
  const FAKE_NOW = new Date('2026-10-30T11:30:00Z')
  afterEach(() => vi.unstubAllGlobals())
  const stub = (urls: string[]) => vi.stubGlobal('fetch', async (u: string) => {
    urls.push(u)
    return new Response(JSON.stringify(fakeAnswer(u, FAKE_NOW)), { status: 200 })
  })
  const points = blocksFor({ south: 36.5, west: -76.25, north: 37, east: -75.75 }, 0.25)[0].points

  it('day 6 has wind on the week, where the one forecast_days question had none', async () => {
    const { askBlock } = await import('../src/lib/useWindViewport.ts')
    const { fieldFromSeries } = await import('../src/core/markerWind.ts')
    const urls: string[] = []
    stub(urls)
    /* The old path: eight forecast_days, the model on the chip (HRRR with the blend). */
    const old = await askBlock(points, 'hrrr', 8, '10m', false, CLOCK)
    expect(old?.length).toBe(points.length)
    expect(fieldFromSeries(old ?? [], 0.25, DAY6)).toBeNull()
    /* The week: the same near question and days 3-7 by date from ECMWF, 3-hourly. */
    const week = await askBlock(points, 'hrrr', 7, '10m', true, CLOCK)
    const f = fieldFromSeries(week ?? [], 0.25, DAY6)
    expect(f).not.toBeNull()
    expect(sampleField(f!, points[12].lat, points[12].lon)).not.toBeNull()
    /* Asked direct or through the forecast cache, the parameters are the same. */
    const farAsked = urls.filter((u) => u.includes('ecmwf_ifs025'))
    expect(farAsked).toHaveLength(1)
    const q = new URL(farAsked[0]).searchParams
    expect(q.get('models')).toBe('ecmwf_ifs025,best_match')
    expect(q.get('temporal_resolution')).toBe('hourly_3')
    expect([q.get('start_date'), q.get('end_date')]).toEqual(['2026-11-05', '2026-11-09'])
    expect(q.get('forecast_days')).toBeNull()
    /* Hourly to 72 h on, every third hour after it, to 168 h on and past. */
    const t = week![0].times
    const sure = CLOCK + 72 * 3_600_000
    const after = t.filter((x) => x > sure)
    expect(t.filter((x) => x <= sure && x >= CLOCK).length).toBe(73)
    expect(after.every((x, i) => i === 0 || x - after[i - 1] === 3 * 3_600_000)).toBe(true)
    expect(after.every((x) => x % (3 * 3_600_000) === 0)).toBe(true)
    expect(after[after.length - 1]).toBeGreaterThanOrEqual(CLOCK + 168 * 3_600_000)
  })

  it('the far question at 400 ft asks the 120 m level, and a failed far question keeps the near hours', async () => {
    const { askBlock, weekFarUrl } = await import('../src/lib/useWindViewport.ts')
    expect(new URL(weekFarUrl(points, '120m', CLOCK)).searchParams.get('hourly')).toBe('wind_speed_120m,wind_direction_120m')
    vi.stubGlobal('fetch', async (u: string) => (u.includes('ecmwf_ifs025') ? new Response('', { status: 500 }) : new Response(JSON.stringify(fakeAnswer(u, FAKE_NOW)), { status: 200 })))
    const got = await askBlock(points, 'blend', 6, '120m', true, CLOCK + 60_000)
    expect(got?.length).toBe(points.length)
    expect(got![0].times.length).toBeGreaterThan(0)
  })

  it('passes the forecast cache: on the 0.05° grid, cacheable, every parameter passed on', async () => {
    const { weekFarUrl } = await import('../src/lib/useWindViewport.ts')
    const { edgeUrl } = await import('../src/lib/weatherStore.ts')
    const { upstreamFor } = await import('../api/forecast.ts')
    const at = new Date(CLOCK)
    const r = upstreamFor(edgeUrl(weekFarUrl(points, '10m', CLOCK), at, 'https://scoutngo.vercel.app/api/forecast'), at)
    expect(r).toMatchObject({ ok: true, cacheable: true })
    if (!r.ok) return
    const up = new URL(r.upstream)
    expect(up.host).toBe('api.open-meteo.com')
    expect(up.searchParams.get('models')).toBe('ecmwf_ifs025,best_match')
    expect(up.searchParams.get('temporal_resolution')).toBe('hourly_3')
  })

  it('the stand-in answers hourly_3 every third hour, as Open-Meteo did (40 rows for 5 days, 21 Dec)', () => {
    const a = fakeAnswer(weekFarUrl0(points, '10m', CLOCK), FAKE_NOW) as { hourly: { time: string[] } }[]
    expect(a[0].hourly.time).toHaveLength(40)
    expect(a[0].hourly.time.slice(0, 2)).toEqual(['2026-11-05T00:00', '2026-11-05T03:00'])
    expect(requestShape(weekFarUrl0(points, '10m', CLOCK)).step).toBe(3)
  })
})
