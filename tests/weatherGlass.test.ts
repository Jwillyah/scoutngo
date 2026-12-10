import { describe, expect, it } from 'vitest'
import { blowsToward, compassTicks, dayPrecipMm, gaugeAngle, GAUGE_HI_HPA, GAUGE_LO_HPA, onRing, precipWords, rainTileBig, trendArrow, conditionWords, feelsWhy, fullMoonWords, pastRainMm, PAST_RAIN_SAY_MM, summarySentences, sunArc, visibilityWords, weekBar, windTrend, type GlassHour } from '../src/core/weatherGlass.ts'

/*
 * THE SKY GLASS PAGE'S WORDS (Batch SIMPLE-7, Section 1, W1): built in code
 * from the numbers; past rain said honestly; nothing said that is not known.
 */
const NOW = new Date('2026-12-07T14:00:00Z')
const H = (i: number) => new Date(NOW.getTime() + i * 3_600_000)
const clock = (d: Date) => `${((d.getUTCHours() + 11) % 12) + 1} ${d.getUTCHours() < 12 ? 'AM' : 'PM'}`
const base = { now: NOW, rainLine: null, todayHiC: 22, tomorrowHiC: 22, clock, speed: (m: number) => `${Math.round(m * 2.237)} mph`, deg: (c: number) => `${Math.round((c * 9) / 5 + 32)}°` }
const hours = (rain: (number | null)[], gust: number | null = 5): GlassHour[] => rain.map((r, i) => ({ at: H(i), rain: r, gustMps: gust }))

describe('the summary, in sentences built in code', () => {
  it('rain likely, then drier, gusts, and a much colder tomorrow (the mockup’s shape)', () => {
    const hs = hours([0.1, 0.3, 0.7, 0.6, 0.1, 0, 0, 0, 0, 0, 0, 0, 0])
    hs[1].gustMps = 15.2
    expect(summarySentences({ ...base, hours: hs, tomorrowHiC: 10.6 })).toEqual(['Rain likely around 4 PM, drier by 6 PM.', 'Gusts to 34 mph around 3 PM.', 'Much colder tomorrow: 51°.'])
  })
  it('dry when every hour is known and low; nothing about rain when any hour is not known', () => {
    expect(summarySentences({ ...base, hours: hours(Array(13).fill(0.05)) })).toEqual(['Dry for the next 12 hours.'])
    expect(summarySentences({ ...base, hours: hours([0.05, null, 0.05]) })).toEqual([])
  })
  it('the nowcast’s rain line wins', () => {
    expect(summarySentences({ ...base, hours: hours(Array(13).fill(0)), rainLine: 'Light rain now · ends ~3:50 PM' })[0]).toBe('Light rain now, ends ~3:50 PM.')
  })
  it('warmer, and no temperature sentence when tomorrow is not known', () => {
    expect(summarySentences({ ...base, hours: [], tomorrowHiC: 25 })).toEqual(['Warmer tomorrow: 77°.'])
    expect(summarySentences({ ...base, hours: [], tomorrowHiC: null })).toEqual([])
  })
})

describe('past rain is said honestly', () => {
  const series = (mm: (number | null)[]) => mm.map((v, i) => ({ at: Math.floor(NOW.getTime() / 3_600_000) * 3_600_000 - i * 3_600_000, mm: v }))
  it('sums the hours that ended up to now; null when one is missing', () => {
    expect(pastRainMm(series([1, 1.5, 0.5, 9]), NOW, 3)).toBe(3)
    expect(pastRainMm(series([1, null, 0.5]), NOW, 3)).toBeNull()
    expect(pastRainMm(series([1]), NOW, 3)).toBeNull()
  })
  it('"Rain ended · clear now", never "Clear" alone, after ≥ 0.1 in in the last 3 h', () => {
    expect(conditionWords('Clear', PAST_RAIN_SAY_MM, false)).toBe('Rain ended · clear now')
    expect(conditionWords('Clear', 0.5, false)).toBe('Clear')
    expect(conditionWords('Clear', null, false)).toBe('Clear')
    expect(conditionWords('Light rain', 5, true)).toBe('Light rain')
    expect(conditionWords(null, null, false)).toBe('—')
  })
})

describe('the shapes', () => {
  it('the week’s range bars on the week’s scale, the dot for now inside', () => {
    expect(weekBar(10, 20, 0, 40, 15)).toEqual({ left: 25, right: 50, dot: 37.5 })
    expect(weekBar(null, 20, 0, 40)).toBeNull()
    expect(weekBar(10, 20, Infinity, -Infinity)).toBeNull()
  })
  it('the arrow points where the wind blows to', () => {
    expect(blowsToward(225)).toBe(45)
    expect(blowsToward(0)).toBe(180)
  })
  it('easing or building, or nothing when steady or not known', () => {
    const sp = (m: number) => `${Math.round(m)} m/s`
    expect(windTrend(10, [{ at: H(1), mps: 9 }, { at: H(2), mps: 5 }], sp, clock)).toBe('easing to 5 m/s by 4 PM')
    expect(windTrend(4, [{ at: H(1), mps: 8 }], sp, clock)).toBe('building to 8 m/s by 3 PM')
    expect(windTrend(4, [{ at: H(1), mps: 4.5 }], sp, clock)).toBeNull()
    expect(windTrend(4, [{ at: H(1), mps: null }], sp, clock)).toBeNull()
    expect(windTrend(null, [{ at: H(1), mps: 8 }], sp, clock)).toBeNull()
  })
  it('feels like, with a reason; nothing when not known', () => {
    const d = (c: number) => `${Math.round((c * 9) / 5)}°`
    expect(feelsWhy(20, 16.7, 8, 40, d)).toBe('Wind makes it feel 6° cooler.')
    expect(feelsWhy(30, 33, 1, 80, d)).toBe('Humidity makes it feel 5° warmer.')
    expect(feelsWhy(20, 20.5, 8, 40, d)).toBe('About the same as the air.')
    expect(feelsWhy(null, 20, 8, 40, d)).toBeNull()
  })
  it('visibility in words, never "clear"', () => {
    for (const mi of [0.5, 3, 7, 12]) expect(visibilityWords(mi)?.toLowerCase()).not.toMatch(/clear|safe/)
    expect(visibilityWords(null)).toBeNull()
  })
  it('full moon in N days', () => {
    expect(fullMoonWords(0.5)).toBe('Full tonight')
    expect(fullMoonWords(0)).toBe('Full in 15 days')
    expect(fullMoonWords(0.25)).toBe('Full in 7 days')
  })
  it('the sun on the arc, only by day', () => {
    expect(sunArc(H(0), H(-2), H(2))).toBe(0.5)
    expect(sunArc(H(5), H(-2), H(2))).toBeNull()
    expect(sunArc(H(0), null, H(2))).toBeNull()
  })
})

/*
 * SIMPLE-8, 3.1 + 4.3: the Rain tile's known zero, the Precipitation tile's
 * totals, the pressure gauge and the compass ring, all arithmetic here.
 */
describe('the Rain tile (3.1): "Dry" for a known zero, no tile for nothing known', () => {
  it('a known zero is "Dry", never a dash and "the forecast did not say"', () => {
    expect(rainTileBig(0, true)).toBe('Dry')
    expect(rainTileBig(0, false)).toBe('Dry')
  })
  it('nothing known: null (the tile is not drawn)', () => {
    expect(rainTileBig(null, true)).toBeNull()
  })
  it('rain: inches or mm, as before', () => {
    expect(rainTileBig(21.6, true)).toBe('.85"')
    expect(rainTileBig(4.25, false)).toBe('4.3 mm')
  })
})

describe('the Precipitation tile (4.3): a local day summed from the hours', () => {
  const ZONE = 'America/New_York'
  /* 9 Dec 2026, EST (UTC-5): the day's hours end at 06Z on the 9th through 05Z on the 10th. */
  const start = Date.parse('2026-12-09T00:00:00Z')
  const series = (mm: (h: number) => number | null) => Array.from({ length: 72 }, (_, i) => ({ at: start + i * 3_600_000, mm: mm(i) }))
  it('sums the 24 hours that end in the venue\'s day', () => {
    /* 0.1 mm in each hour ending 06Z..05Z next day (indexes 6..29): 2.4 mm. */
    expect(dayPrecipMm(series((i) => (i >= 6 && i <= 29 ? 0.1 : 5)), '2026-12-09', ZONE)).toBeCloseTo(2.4, 5)
  })
  it('a day not all in the series: null, never a partial total', () => {
    expect(dayPrecipMm(series(() => 0).slice(10), '2026-12-09', ZONE)).toBeNull()
    expect(dayPrecipMm(series((i) => (i === 12 ? null : 0)), '2026-12-09', ZONE)).toBeNull()
  })
  it('said as Apple says it', () => {
    expect(precipWords(0, true)).toBe('0"')
    expect(precipWords(0.8, true)).toBe('<0.05"')
    expect(precipWords(5.08, true)).toBe('0.2"')
    expect(precipWords(31.75, true)).toBe('1.25"')
    expect(precipWords(0, false)).toBe('0 mm')
    expect(precipWords(0.3, false)).toBe('<0.5 mm')
    expect(precipWords(4.24, false)).toBe('4.2 mm')
    expect(precipWords(null, true)).toBeNull()
  })
})

describe('the pressure gauge (4.3)', () => {
  it('the needle: straight up mid-scale, clamped at the ends, null when not known', () => {
    expect(gaugeAngle((GAUGE_LO_HPA + GAUGE_HI_HPA) / 2)).toBe(0)
    expect(gaugeAngle(GAUGE_LO_HPA - 30)).toBe(-120)
    expect(gaugeAngle(GAUGE_HI_HPA + 30)).toBe(120)
    expect(gaugeAngle(null)).toBeNull()
  })
  it('the trend\'s arrow', () => {
    expect(trendArrow('rising')).toBe('↑')
    expect(trendArrow('falling')).toBe('↓')
    expect(trendArrow('steady')).toBe('→')
    expect(trendArrow(null)).toBeNull()
  })
})

describe('the compass ring (4.3)', () => {
  it('a tick every 5°, long every 30°, none on the quarters (the letters\')', () => {
    const t = compassTicks(5)
    expect(t.length).toBe(72 - 4)
    expect(t.some((x) => x.deg % 90 === 0)).toBe(false)
    expect(t.filter((x) => x.long).map((x) => x.deg)).toEqual([30, 60, 120, 150, 210, 240, 300, 330])
  })
  it('points on the ring, clockwise from north', () => {
    expect(onRing(50, 50, 40, 0)).toEqual({ x: 50, y: 10 })
    expect(onRing(50, 50, 40, 90)).toEqual({ x: 90, y: 50 })
    expect(onRing(50, 50, 40, 180)).toEqual({ x: 50, y: 90 })
  })
})
