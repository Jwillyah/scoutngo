import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GUST_NOW_MS, gustSources, nearestPeakGust, parsePeakWind, peakGustWords, predictedAt, stormFactLine, waterAnomalyFt, waterWords, WATER_FRESH_MS } from '../src/core/stormFacts.ts'
import { warningCard } from '../src/core/stormWords.ts'
import { formatClock } from '../src/core/timezone.ts'
import { parseCurve } from '../src/lib/noaa.ts'
import { fetchWaterLevel, parseWaterLevel, waterLevelUrl } from '../src/lib/waterLevel.ts'
import { answer, FIXTURE_NOW } from '../scripts/gate/fixtures.mjs'

/*
 * STORM MODE, THE OBSERVED FACTS (Batch SIMPLE-4, Section 4.1): the water
 * level measured against NOAA's prediction at the tide station the app
 * already uses, and the nearest peak gust, each with station and time.
 * Before: neither was asked or said (docs/batches/simple4-causes.md, S4).
 */
const TZ = 'America/New_York'
const clock = (d: Date) => formatClock(d, TZ)
const T = new Date('2026-11-23T21:00:00Z')
const curve = [0, 6, 12, 18, 24, 30, 36].map((m) => ({ at: new Date(T.getTime() - 30 * 60_000 + m * 60_000), feet: 2 + m / 60 }))

function fixtureFetch(asked: string[]) {
  return async (input: RequestInfo | URL) => {
    const href = String(input instanceof Request ? input.url : input)
    asked.push(href)
    const a = await answer(href)
    return new Response(new TextDecoder().decode(a.body), { status: a.status, headers: { 'content-type': 'application/json' } })
  }
}

describe('the water: observed minus predicted, same station, same minute', () => {
  it('interpolates NOAA\'s published curve at the observation\'s minute', () => {
    expect(predictedAt(curve, new Date(T.getTime() - 27 * 60_000))).toBeCloseTo(2.05, 6)
    expect(predictedAt(curve, new Date(T.getTime() - 60 * 60_000))).toBeNull()
  })
  it('"+2 ft above normal" from a gauge 2.1 ft over the prediction', () => {
    const obs = { at: new Date(T.getTime() - 6 * 60_000), feet: 2.4 + 2.1 }
    const d = waterAnomalyFt(obs, curve, T)!
    expect(d).toBeCloseTo(2.1, 6)
    expect(waterWords(d, 'ft')).toBe('+2 ft above normal')
    expect(waterWords(d, 'm')).toBe('+0.6 m above normal')
  })
  it('rounds honestly: half feet from a foot up, tenths under it, below normal said as below', () => {
    expect(waterWords(1.3, 'ft')).toBe('+1.5 ft above normal')
    expect(waterWords(0.34, 'ft')).toBe('+0.3 ft above normal')
    expect(waterWords(-1.6, 'ft')).toBe('−1.5 ft below normal')
    expect(waterWords(0.02, 'ft')).toBe('at the predicted level')
  })
  it('says nothing for a stale observation, one the curve does not cover, or none', () => {
    expect(waterAnomalyFt({ at: new Date(T.getTime() - WATER_FRESH_MS - 60_000), feet: 3 }, curve, T)).toBeNull()
    expect(waterAnomalyFt({ at: new Date(T.getTime() + 60 * 60_000), feet: 3 }, curve, new Date(T.getTime() + 61 * 60_000))).toBeNull()
    expect(waterAnomalyFt(null, curve, T)).toBeNull()
    expect(waterAnomalyFt({ at: T, feet: 3 }, [], T)).toBeNull()
  })
  it('a station that measures nothing answers an error body: null, never a zero', () => {
    expect(parseWaterLevel({ error: { message: 'No data was found. This product may not be offered at this station at the requested time.' } })).toBeNull()
    expect(parseWaterLevel({ data: [{ t: '2026-11-23 20:54', v: '' }] })).toBeNull()
    expect(parseWaterLevel({ data: [{ t: '2026-11-23 20:54', v: '4.512' }] })).toEqual({ at: new Date('2026-11-23T20:54:00Z'), feet: 4.512 })
  })
  it('asks CO-OPS for the station id only, through the predictions\' datagetter, and the gate\'s fixture answers it: +2 ft', async () => {
    const u = new URL(waterLevelUrl('8638863'))
    expect(u.origin + u.pathname).toBe('https://api.tidesandcurrents.noaa.gov/api/prod/datagetter')
    expect(Object.fromEntries(u.searchParams)).toEqual({ product: 'water_level', application: 'scoutngo', date: 'latest', datum: 'MLLW', station: '8638863', time_zone: 'gmt', units: 'english', format: 'json' })
    const asked: string[] = []
    const obs = await fetchWaterLevel('8638863', fixtureFetch(asked) as typeof fetch)
    expect(obs).not.toBeNull()
    const pred = await answer('https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&station=8638863&begin_date=20261029&end_date=20261031&datum=MLLW&units=english&time_zone=gmt&format=json')
    const published = parseCurve(JSON.parse(new TextDecoder().decode(pred.body)))
    const now = FIXTURE_NOW
    const d = waterAnomalyFt(obs, published, now)
    expect(d).not.toBeNull()
    expect(waterWords(d!, 'ft')).toBe('+2 ft above normal')
    expect(asked).toHaveLength(1)
  })
})

describe('the nearest peak gust, with its station and time', () => {
  const metar = (s: string) => `KORF 232051Z ${s}`
  it('reads the peak wind remark: speed and minute, in the report\'s hour or the one given', () => {
    const at = new Date('2026-11-23T20:51:00Z')
    expect(parsePeakWind(metar('25032G44KT 10SM OVC020 RMK AO2 PK WND 25047/2036'), at)).toEqual({ kt: 47, at: new Date('2026-11-23T20:36:00Z') })
    expect(parsePeakWind(metar('25032G44KT RMK AO2 PK WND 25047/36'), at)).toEqual({ kt: 47, at: new Date('2026-11-23T20:36:00Z') })
    expect(parsePeakWind(metar('25032G44KT RMK AO2 PK WND 25047/55'), at)).toEqual({ kt: 47, at: new Date('2026-11-23T19:55:00Z') })
    expect(parsePeakWind(metar('25032G44KT RMK AO2'), at)).toBeNull()
  })
  it('the nearest station with a gust wins; its peak remark over its gust group', () => {
    const now = T
    const obs = {
      label: 'Cape Henry',
      km: 4,
      at: new Date(T.getTime() - 6 * 60_000),
      rawGustMps: 38 * 0.514444,
      reports: [
        { id: 'KORF', km: 14, at: new Date(T.getTime() - 9 * 60_000), raw: metar('25032G44KT RMK AO2 PK WND 25047/2036') },
        { id: 'KNTU', km: 9, at: new Date(T.getTime() - 9 * 60_000), raw: 'KNTU 232051Z 25030G41KT 10SM OVC020 RMK AO2 PK WND 25046/2040' },
      ],
    }
    const g = nearestPeakGust(gustSources(obs), now)!
    expect(g).toEqual({ label: 'Cape Henry', kt: 38, at: new Date(T.getTime() - 6 * 60_000), kind: 'latest' })
    const noCoast = nearestPeakGust(gustSources({ ...obs, rawGustMps: null }), now)!
    expect(noCoast).toEqual({ label: 'KNTU', kt: 46, at: new Date('2026-11-23T20:40:00Z'), kind: 'peak' })
    expect(peakGustWords(noCoast, (mps) => `${Math.round(mps / 0.514444)} kt`, clock)).toBe('Peak 46 kt at KNTU, 3:40 PM')
  })
  it('nothing when no fresh report has a gust', () => {
    expect(nearestPeakGust(gustSources(null), T)).toBeNull()
    expect(nearestPeakGust(gustSources({ label: 'KNTU', km: 9, at: new Date(T.getTime() - 3 * 3_600_000), rawGustMps: 20, reports: [] }), T)).toBeNull()
    expect(nearestPeakGust(gustSources({ label: 'KNTU', km: 9, at: T, rawGustMps: null, reports: [{ id: 'KNTU', km: 9, at: T, raw: 'KNTU 232100Z 25010KT 10SM' }] }), T)).toBeNull()
  })
})

describe('the home in a storm (src/components/TileHome.tsx)', () => {
  const src = readFileSync('src/components/TileHome.tsx', 'utf8')
  it('says the measured facts under the warning card, only with a warning in force and a published curve', () => {
    expect(src).toContain("useTide(warn !== null ? venue : null, now)")
    expect(src).toContain("curveSource === 'published'")
    /* Addendum 6, G5: the facts are the one alert strip's second row (src/components/AlertStrip.tsx). */
    /* SIMPLE-8d-1d, 6: one line, from the one selector (stormFactLine), null when it has nothing to say. */
    expect(src).toContain('facts={warn === null ? null : stormLine}')
    expect(readFileSync('src/components/AlertStrip.tsx', 'utf8')).toContain('data-storm-facts')
  })
  it('the Sky tile makes no colour call in a storm: only the computed clearing', () => {
    const sky = src.slice(src.indexOf("if (k === 'sky') {"))
    expect(sky.indexOf('if (storm.sky !== null)')).toBeLessThan(sky.indexOf('const p = shown.sky'))
    /* SIMPLE-8d-2h, 2: the sky's own gate (thunder or heavy rain), never the wind or an alert. */
    expect(sky).toMatch(/if \(storm\.sky !== null\) return \{ label: 'Sky', value: storm\.sky\.clearing === null \? null : \{ text: storm\.sky\.clearing \}/)
  })
})

/*
 * SIMPLE-8d-1d, 6 (batch-simple8d1.md): "Peak gust 9 kt · Cape Henry 9:30 AM" under a warning that had not
 * started read as the warning's gust, and the water and the gust joined were four parts on one row.
 */
describe('the one facts line under the warning', () => {
  const T0 = new Date('2026-12-14T13:00:00Z')
  const kt = (mps: number) => `${Math.round(mps / 0.514444)} kt`
  const clk = (d: Date) => formatClock(d, 'America/New_York')
  const gust = { label: 'Cape Henry', kt: 9, at: new Date(T0.getTime() - 10 * 60_000) }
  const base = { water: null, gust, now: T0, wind: kt, clock: clk }
  it('started: the peak gust with its station and time', () => {
    expect(stormFactLine({ ...base, started: true })).toBe('Gust 9 kt at Cape Henry, 7:50 AM')
  })
  it('not started: "Now: gusts 9 kt", never the peak line', () => {
    expect(stormFactLine({ ...base, started: false })).toBe('Now: gusts 9 kt')
  })
  it('not started and the gust is older than GUST_NOW_MS: nothing', () => {
    expect(stormFactLine({ ...base, gust: { ...gust, at: new Date(T0.getTime() - GUST_NOW_MS - 60_000) }, started: false })).toBeNull()
  })
  it('never more than two parts: the water leads, alone', () => {
    const water = 'Water +2 ft above normal · Sewells Point 7:54 AM'
    const line = stormFactLine({ ...base, water, started: true })!
    expect(line).toBe(water)
    for (const started of [true, false]) {
      for (const w of [null, water]) {
        const l = stormFactLine({ ...base, water: w, started })
        if (l !== null) expect(l.split(' · ').length).toBeLessThanOrEqual(2)
      }
    }
  })
  it('the warning card carries its onset, so the home can tell started from not yet', () => {
    const gale = { event: 'Gale Warning', onset: new Date(T0.getTime() + 2 * 3_600_000), ends: new Date(T0.getTime() + 12 * 3_600_000), url: null }
    expect(warningCard([gale], T0, clk)?.onset).toEqual(gale.onset)
    const src = readFileSync('src/components/TileHome.tsx', 'utf8')
    expect(src).toContain('started: warn === null || warn.onset === null || warn.onset.getTime() <= now.getTime(),')
    expect(src).not.toContain("stormFacts.join(' · ')")
  })
})
