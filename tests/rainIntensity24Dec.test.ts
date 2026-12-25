import { describe, expect, it } from 'vitest'
import { rainLine } from '../src/core/homeRainLine.ts'
import { rainCellWords, weatherStrip } from '../src/core/homeWeather.ts'
import { intensityNow, rainWord } from '../src/core/rainIntensity.ts'
import { rainNow, rainPhrase, type RadarSample } from '../src/core/rainNow.ts'
import { gradeRainHour } from '../src/core/record/grade.ts'
import { liveRainBubble } from '../src/core/weatherMapV3.ts'

/*
 * RAIN INTENSITY NOW (SIMPLE-8d-2i, 9). 24 Dec 12:49 PM at Virginia Beach:
 * Home said "Raining" over "Now 47%", the Rain map "Light rain · 0.04 in/h",
 * and at 1:07 it was raining hard at the beach. The fixture: the radar heavy
 * at the spot (45 dBZ, over Marshall-Palmer's 38 dBZ heavy line), the model's
 * quarter hour light (0.25 mm, 1 mm/h, the map's 0.04 in/h), the airport
 * inland reporting -RA, and the hour's chance 47%.
 */
const TZ = 'America/New_York'
const NOW = new Date('2026-12-24T17:49:00Z')
const q = (min: number, mm: number | null) => ({ at: new Date(NOW.getTime() + min * 60_000), mm })
const QUARTERS = [q(11, 0.25), q(26, 0.25), q(41, 0.2), q(56, 0.2), q(71, 0.1), q(86, 0), q(101, 0), q(116, 0)]
const OCEANA = { id: 'KNTU', km: 14, at: new Date('2026-12-24T17:56:00Z'), wx: '-RA BR' }
const radar = (o: Partial<RadarSample> = {}): RadarSample => ({ at: new Date('2026-12-24T17:45:00Z'), spotDbz: 45, upstreamDbz: 40, nearest: { km: 0, bearingDeg: 0 }, motion: { towardDeg: 20, kmh: 40 }, ahead: null, ...o })
const homeLine = (r: ReturnType<typeof rainNow>) =>
  rainLine({ state: r.state, startsAt: r.startsAt?.getTime() ?? null, endsAt: r.endsAt?.getTime() ?? null, endsBy: r.endsBy, intensity: r.intensity, heavierAt: r.heavierAt?.getTime() ?? null, bars: r.bars.map((b) => ({ from: b.from.getTime(), mm: b.mm })) }, null, NOW, TZ)?.text

describe('the one intensity: radar first, the model second, a station last', () => {
  it('in that order, and one word for each', () => {
    expect(intensityNow('heavy', 'light', 'light')).toEqual({ intensity: 'heavy', from: 'radar' })
    expect(intensityNow(null, 'moderate', 'light')).toEqual({ intensity: 'moderate', from: 'model' })
    expect(intensityNow(null, null, 'light')).toEqual({ intensity: 'light', from: 'station' })
    expect(intensityNow(null, null, null)).toBeNull()
    expect(['light', 'moderate', 'heavy'].map((i) => rainWord(i as 'light'))).toEqual(['Light rain', 'Moderate rain', 'Heavy rain'])
  })
})

describe('24 Dec 12:49 PM: radar heavy at the spot, the model 47% and light', () => {
  const r = rainNow({ now: NOW, stations: [OCEANA], radar: radar(), quarters: QUARTERS })

  it('the nowcast is heavy rain from the radar, not the airport\'s -RA or the model\'s 1 mm/h', () => {
    expect(r.state).toBe('raining')
    expect(r.intensity).toBe('heavy')
  })

  it('Home says "Heavy rain now", and its Now column "Rain", never 47%', () => {
    expect(homeLine(r)).toMatch(/^Heavy rain now/)
    const strip = weatherStrip({ now: NOW, timeZone: TZ, lat: 36.84, lon: -75.97, hours: 3, rainingNow: r.state === 'raining', nowcast: [], hour: () => ({ icon: 'cloud', tC: 12, rainPct: 47 }) })
    const first = strip.find((s) => s.kind === 'hour')!
    expect(rainCellWords({ pct: first.rainPct, rainingNow: first.rainNow })).toBe('Rain')
    /* Without the nowcast's raining, the same hour is the model's 47% (the 12:49 screen). */
    const before = weatherStrip({ now: NOW, timeZone: TZ, lat: 36.84, lon: -75.97, hours: 3, nowcast: [], hour: () => ({ icon: 'cloud', tC: 12, rainPct: 47 }) })
    const f0 = before.find((s) => s.kind === 'hour')!
    expect(rainCellWords({ pct: f0.rainPct, rainingNow: f0.rainNow })).toBe('47%')
  })

  it('the Weather page and the map tooltip say the same words', () => {
    expect(rainPhrase(r, TZ)).toMatch(/^Heavy rain now/)
    expect(liveRainBubble(r, NOW.getTime(), NOW.getTime(), TZ, true)[0]).toBe('Heavy rain')
  })

  it('no radar: the model decides (light), then the station', () => {
    const m = rainNow({ now: NOW, stations: [{ ...OCEANA, wx: '+RA' }], radar: null, quarters: QUARTERS })
    expect(m.intensity).toBe('light')
    const st = rainNow({ now: NOW, stations: [{ ...OCEANA, wx: '+RA' }], radar: null, quarters: [] })
    expect(st.intensity).toBe('heavy')
  })
})

describe('heavier rain than the model within 30 km, moving toward the spot', () => {
  it('"Heavier rain arriving ~1:05 PM": light at the spot, 45 dBZ 10 km up a 40 km/h motion', () => {
    const r = rainNow({ now: NOW, stations: [], radar: radar({ spotDbz: 24, upstreamDbz: 24, ahead: { dbz: 45, km: 10 } }), quarters: QUARTERS })
    expect(r.intensity).toBe('light')
    /* 10 km at 40 km/h is 15 minutes: 12:49 + 15 is 1:04, rounded to 5 minutes. */
    expect(r.heavierAt?.toISOString()).toBe('2026-12-24T18:05:00.000Z')
    expect(homeLine(r)).toContain('Heavier rain arriving ~1:05 PM')
    expect(rainPhrase(r, TZ)).toContain('Heavier rain arriving ~1:05 PM')
  })

  it('nothing heavier coming, or no motion: not said', () => {
    expect(rainNow({ now: NOW, stations: [], radar: radar({ spotDbz: 24, ahead: { dbz: 25, km: 10 } }), quarters: QUARTERS }).heavierAt).toBeNull()
    expect(rainNow({ now: NOW, stations: [], radar: radar({ spotDbz: 24, motion: null, ahead: { dbz: 45, km: 10 } }), quarters: QUARTERS }).heavierAt).toBeNull()
    expect(rainNow({ now: NOW, stations: [], radar: radar({ ahead: { dbz: 45, km: 10 } }), quarters: QUARTERS }).heavierAt).toBeNull()
  })
})

describe('the record: the rain hour by ASOS hourly precipitation', () => {
  it('the 1 PM hour called 47% that measured heavy rain is a miss low', () => {
    expect(gradeRainHour(47, 0.35)).toEqual({ brier: 0.2809, hit: false, miss: 'low', heavy: true })
    expect(gradeRainHour(47, 0.02)?.miss).toBe('low')
    expect(gradeRainHour(47, 0.02)?.heavy).toBe(false)
    expect(gradeRainHour(60, 0)?.miss).toBe('high')
    expect(gradeRainHour(60, 0.35)).toMatchObject({ hit: true, miss: null, heavy: true })
    /* Not measured: not graded, never dry. */
    expect(gradeRainHour(47, null)).toBeNull()
  })
})
