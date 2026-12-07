import { afterEach, describe, expect, it } from 'vitest'
import { overlaps } from '../src/core/chartLabels.ts'
import type { FogHour } from '../src/core/fogRisk.ts'
import { setClockHours, wallClock } from '../src/core/timezone.ts'
import { CHART_H, CHART_W, chartWords, dayChart, DAY_CHART_HOURS, fogBands, RAIN_MIN, type DayChartHour } from '../src/core/weatherDayChart.ts'

/*
 * ADDENDUM 5, F5: THE WEATHER PAGE'S ONE CHART. 6 Dec 2026 the chart was an
 * orange line with no scale and no labels. Now: the temperature said at the
 * start, the high, the low and the end; a tick every 3 h; rain as bars with
 * their % on a 0/50/100 scale; the fog window shaded and named; a "now"
 * marker. All of it placed in src/core/weatherDayChart.ts, in the chart's own
 * units, which are px on a 390 px phone (CHART_W): no two words may meet.
 */
const TZ = 'America/New_York'
/** Sun 6 Dec 2026, 9:17 AM at Virginia Beach. */
const NOW = new Date('2026-12-06T14:17:00Z')
const H0 = Math.floor(NOW.getTime() / 3_600_000) * 3_600_000
const F = (c: number) => `${Math.round((c * 9) / 5 + 32)}°`

const day = (temp: (k: number) => number | null, rain: (k: number) => number | null = () => null): DayChartHour[] =>
  Array.from({ length: DAY_CHART_HOURS + 1 }, (_, k) => ({ at: new Date(H0 + k * 3_600_000), tempC: temp(k), rain: rain(k) }))
const fogHour = (k: number, o: Partial<FogHour> = {}): FogHour => ({ at: new Date(H0 + k * 3_600_000), level: 'high', kind: 'sea', reasons: [], visMi: null, coastal: true, ...o })
/** A Sandbridge-like day: 13 °C at 9 AM, 17 by 3 PM, 9 before dawn; showers in the evening. */
const SANDBRIDGE = day(
  (k) => 13 + 4 * Math.sin(((k - 0) / 24) * 2 * Math.PI) - (k > 14 ? 2 : 0),
  (k) => (k >= 8 && k <= 12 ? [0.2, 0.45, 0.7, 0.55, 0.3][k - 8] : 0.05),
)

/** No two of the chart's words share a pixel, and every word is inside the card. */
function expectReadable(c: ReturnType<typeof dayChart>) {
  const words = chartWords(c)
  expect(words.length).toBeGreaterThan(0)
  for (let a = 0; a < words.length; a += 1) {
    const b = words[a].box
    expect(b.x, `${words[a].text} off the left`).toBeGreaterThanOrEqual(0)
    expect(b.x + b.w, `${words[a].text} off the right`).toBeLessThanOrEqual(CHART_W)
    expect(b.y, `${words[a].text} off the top`).toBeGreaterThanOrEqual(0)
    expect(b.y + b.h, `${words[a].text} off the foot`).toBeLessThanOrEqual(CHART_H)
    for (let z = a + 1; z < words.length; z += 1) expect(overlaps(b, words[z].box, 0), `"${words[a].text}" on "${words[z].text}"`).toBe(false)
  }
}

afterEach(() => setClockHours(12))

describe('the chart is drawn for a 390 px phone', () => {
  it('its width is the card inside the page at 390', () => {
    expect(CHART_W).toBe(334)
  })
})

describe('the temperature is labelled at the start, the high, the low and the end', () => {
  it('four numbers, each where its point is', () => {
    const c = dayChart({ hours: SANDBRIDGE, now: NOW, timeZone: TZ, temp: F })
    const by = (r: string) => c.temps.filter((t) => t.roles.includes(r as never))
    expect(by('start')).toHaveLength(1)
    expect(by('high')).toHaveLength(1)
    expect(by('low')).toHaveLength(1)
    expect(by('end')).toHaveLength(1)
    const temps = SANDBRIDGE.map((h) => h.tempC as number)
    expect(by('start')[0].text).toBe(F(temps[0]))
    expect(by('end')[0].text).toBe(F(temps[temps.length - 1]))
    expect(by('high')[0].text).toBe(F(Math.max(...temps)))
    expect(by('low')[0].text).toBe(F(Math.min(...temps)))
    /* The high over its point, the low under it; the start left of the line, the end right of it. */
    expect(by('high')[0].y).toBeLessThan(by('high')[0].py)
    expect(by('low')[0].box.y).toBeGreaterThan(by('low')[0].py)
    expect(by('start')[0].box.x + by('start')[0].box.w).toBeLessThanOrEqual(c.plot.x)
    expect(by('end')[0].box.x).toBeGreaterThanOrEqual(c.plot.x + c.plot.w)
    expect(c.lines).toHaveLength(1)
    expectReadable(c)
  })
  it('a high at the start is said once, in the start\'s place', () => {
    const c = dayChart({ hours: day((k) => 20 - k / 2), now: NOW, timeZone: TZ, temp: F })
    expect(c.temps.map((t) => t.roles.join('+')).sort()).toEqual(['end+low', 'start+high'])
    expectReadable(c)
  })
  it('a flat day: the start and the end, no high or low saying the same', () => {
    const c = dayChart({ hours: day(() => 12), now: NOW, timeZone: TZ, temp: F })
    expect(c.temps.map((t) => t.roles.join('+'))).toEqual(['start', 'end'])
  })
  it('a temperature not given breaks the line and is never a zero', () => {
    const c = dayChart({ hours: day((k) => (k === 6 ? null : 10 + k / 4)), now: NOW, timeZone: TZ, temp: F })
    expect(c.lines).toHaveLength(2)
    expect(c.temps.some((t) => t.text === F(0))).toBe(false)
    const none = dayChart({ hours: day(() => null), now: NOW, timeZone: TZ, temp: F })
    expect(none.lines).toEqual([])
    expect(none.temps).toEqual([])
  })
})

describe('the hours: a tick every 3 h on the clock, and "now"', () => {
  it('ticks at 12, 3, 6 and 9, three hours apart, across the 24 hours', () => {
    const c = dayChart({ hours: SANDBRIDGE, now: NOW, timeZone: TZ, temp: F })
    /* 9 AM to 9 AM: nine ticks; the first, 17 min before now, gives its word to "now". */
    expect(c.ticks.length).toBe(9)
    for (const t of c.ticks) expect((wallClock(t.at, TZ)?.hour ?? -1) % 3).toBe(0)
    for (let k = 1; k < c.ticks.length; k += 1) expect(c.ticks[k].at.getTime() - c.ticks[k - 1].at.getTime()).toBe(3 * 3_600_000)
    expect(c.ticks.map((t) => t.word?.text ?? null)).toEqual([null, '12p', '3p', '6p', '9p', '12a', '3a', '6a', '9a'])
    expect(c.now?.word.text).toBe('now')
    expect(c.now?.x).toBeCloseTo(c.plot.x + (17 / 60 / 24) * c.plot.w, 5)
  })
  it('a tick word under "now" gives way; the tick stays', () => {
    const at9 = new Date('2026-12-06T14:05:00Z')
    const h9 = Math.floor(at9.getTime() / 3_600_000) * 3_600_000
    const hours = Array.from({ length: 25 }, (_, k) => ({ at: new Date(h9 + k * 3_600_000), tempC: 10, rain: null }))
    const c = dayChart({ hours, now: at9, timeZone: 'America/Chicago', temp: F })
    /* 8:05 AM in Chicago: the 9 AM tick is 55 min on, 10 px from "now". */
    const nine = c.ticks.find((t) => wallClock(t.at, 'America/Chicago')?.hour === 9)
    expect(nine).toBeDefined()
    expect(nine?.word).toBeNull()
    expectReadable(c)
  })
  it('on a 24 hour clock the ticks are 15, 18, 21 ...', () => {
    setClockHours(24)
    const c = dayChart({ hours: SANDBRIDGE, now: NOW, timeZone: TZ, temp: F })
    expect(c.ticks.map((t) => t.word?.text ?? null)).toEqual([null, '12', '15', '18', '21', '00', '03', '06', '09'])
    expectReadable(c)
  })
})

describe('rain: bars with their %, on a 0 / 50 / 100 scale', () => {
  it('the scale, the bars from 10%, the peak labelled', () => {
    const c = dayChart({ hours: SANDBRIDGE, now: NOW, timeZone: TZ, temp: F })
    expect(c.scale.map((s) => s.text)).toEqual(['0%', '50%', '100%'])
    expect(c.scale[0].lineY).toBeGreaterThan(c.scale[2].lineY)
    expect(c.bars.map((b) => b.chance)).toEqual([0.2, 0.45, 0.7, 0.55, 0.3])
    expect(c.bars[2].h).toBeCloseTo(0.7 * (c.scale[0].lineY - c.scale[2].lineY), 5)
    expect(c.barWords.map((w) => w.text)).toContain('70%')
    for (const w of c.barWords) expect(w.text).toMatch(/^\d+%$/)
    expect(c.rainNote).toBeNull()
    expectReadable(c)
  })
  it('a chance not given draws no bar and says so; under 10% all day says that', () => {
    expect(dayChart({ hours: day(() => 10), now: NOW, timeZone: TZ, temp: F }).rainNote?.text).toBe('rain not said')
    const dry = dayChart({ hours: day(() => 10, () => RAIN_MIN / 2), now: NOW, timeZone: TZ, temp: F })
    expect(dry.bars).toEqual([])
    expect(dry.rainNote?.text).toBe('rain under 10% all day')
  })
  it('a wet day: every bar drawn, its words never on each other', () => {
    const c = dayChart({ hours: day((k) => 10 + k / 3, (k) => 0.3 + (k % 7) / 10), now: NOW, timeZone: TZ, temp: F })
    expect(c.bars).toHaveLength(25)
    expect(c.barWords.length).toBeGreaterThan(3)
    expectReadable(c)
  })
})

describe('the fog window: shaded and named, "Fog now" only when fogSay says so', () => {
  it('the model alone: "Fog possible", from its first hour to the end of its last', () => {
    const fog = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k) => fogHour(k, { level: k >= 1 && k <= 9 ? 'high' : 'low' }))
    const c = dayChart({ hours: SANDBRIDGE, now: NOW, timeZone: TZ, temp: F, fog })
    expect(c.fog).toHaveLength(1)
    expect(c.fog[0].word?.text).toBe('Fog possible')
    expect(c.fog[0].from.getTime()).toBe(H0 + 3_600_000)
    expect(c.fog[0].to.getTime()).toBe(H0 + 10 * 3_600_000)
    expect(c.fog[0].w).toBeCloseTo((9 / 24) * c.plot.w, 5)
    expectReadable(c)
  })
  it('seen by a station now: "Fog now"; under a burning sun, possible again', () => {
    const seen = dayChart({ hours: SANDBRIDGE, now: NOW, timeZone: TZ, temp: F, fog: [fogHour(0, { observed: true }), fogHour(1)] })
    expect(seen.fog.map((f) => f.word?.text)).toEqual(['Fog now'])
    const burning = dayChart({ hours: SANDBRIDGE, now: NOW, timeZone: TZ, temp: F, fog: [fogHour(0, { observed: true, burning: true }), fogHour(1)] })
    expect(burning.fog.map((f) => f.word?.text)).toEqual(['Fog possible'])
  })
  it('low visibility in a storm is not fog; a low level is none', () => {
    expect(fogBands([fogHour(0, { lowVis: 'Low visibility' }), fogHour(1, { level: 'low' })])).toEqual([])
  })
  it('two windows: two bands; a name that would sit on the other is left off, its band stays', () => {
    const c = dayChart({ hours: SANDBRIDGE, now: NOW, timeZone: TZ, temp: F, fog: [fogHour(0), fogHour(3), fogHour(4), fogHour(15)] })
    expect(c.fog).toHaveLength(3)
    expect(c.fog[0].word?.text).toBe('Fog possible')
    expect(c.fog[1].word).toBeNull()
    expect(c.fog[2].word?.text).toBe('Fog possible')
    expectReadable(c)
  })
})

describe('no two words meet, whatever the day (the chart at 390 px)', () => {
  it('600 days of weather, seeded', () => {
    let seed = 7
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    let looked = 0
    for (let n = 0; n < 600; n += 1) {
      const base = -15 + rnd() * 50
      const amp = rnd() * 15
      const phase = rnd() * 24
      const wet = rnd()
      const hours = day(
        (k) => (rnd() < 0.04 ? null : base + amp * Math.sin(((k - phase) / 24) * 2 * Math.PI) + (rnd() - 0.5) * 3),
        (k) => (rnd() < 0.05 ? null : wet > 0.5 ? rnd() : rnd() * 0.2 + (k % 5 === 0 ? 0.3 : 0)),
      )
      const fog = Array.from({ length: 25 }, (_, k) => fogHour(k, { level: rnd() < 0.3 ? 'high' : rnd() < 0.2 ? 'moderate' : 'low', observed: rnd() < 0.2 }))
      const now = new Date(H0 + Math.floor(rnd() * 59) * 60_000)
      setClockHours(rnd() < 0.3 ? 24 : 12)
      const c = dayChart({ hours, now, timeZone: TZ, temp: F, fog })
      expectReadable(c)
      looked += chartWords(c).length
    }
    /* Not a pass over nothing: thousands of words were placed and checked. */
    expect(looked).toBeGreaterThan(600 * 10)
  })
})
