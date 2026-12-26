import { describe, expect, it } from 'vitest'
import { dayHeader, dayLight, dayTides, dayWater, lightAt, lightRows, PART_PASSED, partCards, tideAt, updatedLine, type ViewHourIn } from '../src/core/surfDayView.ts'
import { formatClock } from '../src/core/timezone.ts'
import { sunTicks } from '../src/core/tideDay.ts'

/*
 * SIMPLE-8d-2, 4: THE SURF PAGE, ONE DAY (src/core/surfDayView.ts). A
 * FIXTURE DAY, NOT AN OBSERVATION: Poor and 1–2 ft in the morning, Fair and
 * 2–3 ft from 11 AM, nothing called after 3 PM.
 */
const at = (h: number) => new Date(Date.UTC(2026, 11, 22, h + 5, 30))
const DAY: ViewHourIn[] = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].map((hour) => ({
  at: at(hour),
  hour,
  centerFt: hour < 11 ? 1.5 : hour === 12 ? 2.8 : 2.5,
  windKt: 8,
  call: hour >= 15 ? null : hour < 11 ? { words: '1–2 ft', quality: 'Poor' } : { words: hour === 12 ? '2–3 ft' : '2 ft', quality: 'Fair' },
}))

describe('the day view: header, three parts, the run line', () => {
  it('three part cards, each its own step word and its biggest hour\'s size; a part not called says so, never a zero', () => {
    expect(partCards(DAY)).toEqual([
      { name: 'Morning', step: 2, word: 'Poor', size: '1–2 ft' },
      { name: 'Midday', step: 4, word: 'Fair', size: '2–3 ft' },
      { name: 'Afternoon', step: null, word: '—', size: 'not forecast' },
    ])
  })
  it('the header says the day, its size and its best part with when it comes', () => {
    expect(dayHeader('Tuesday', '2–3 ft', DAY)).toBe('Tuesday · 2–3 ft · Fair by midday')
    expect(dayHeader('Sunday', null, [])).toBe('Sunday · the forecast did not say')
  })
  it('"Updated h:mm" is the fetch time, and no next-update estimate; no fetch yet: a dash', () => {
    const fetched = new Date('2026-12-22T14:12:00Z')
    const line = updatedLine(fetched, (d) => formatClock(d, 'America/New_York', 12))
    expect(line).toBe('Updated 9:12 AM')
    expect(line).not.toMatch(/Forecast from|next update/)
    expect(updatedLine(null, (d) => formatClock(d, 'America/New_York'))).toBe('Updated —')
  })
})

/*
 * SIMPLE-8d-2b, 4: the picked day's tiles and the rows the cursor moves. A
 * FIXTURE TIDE, NOT AN OBSERVATION: Tuesday 22 Dec at Virginia Beach, high
 * 6:00 AM 3.4 ft, low 12:10 PM 0.2 ft, high 6:20 PM 3.0 ft, and a turn either
 * side on Monday and Wednesday.
 */
const TZ = 'America/New_York'
const VB = { lat: 36.85, lon: -75.98 }
const TURNS = [
  { at: new Date('2026-12-22T04:50:00Z'), feet: 0.1, kind: 'low' as const },
  { at: new Date('2026-12-22T11:00:00Z'), feet: 3.4, kind: 'high' as const },
  { at: new Date('2026-12-22T17:10:00Z'), feet: 0.2, kind: 'low' as const },
  { at: new Date('2026-12-22T23:20:00Z'), feet: 3.0, kind: 'high' as const },
  { at: new Date('2026-12-23T05:40:00Z'), feet: 0.3, kind: 'low' as const },
]

describe('the picked day: Swell / Tide / Water / Light, and one cursor', () => {
  it('the tide tile is the day\'s own highs and lows by the local date, never yesterday\'s 11:50 PM low', () => {
    const day = dayTides(TURNS, '2026-12-22', TZ)
    expect(day.map((t) => `${t.kind} ${formatClock(t.at, TZ, 12)}`)).toEqual(['high 6:00 AM', 'low 12:10 PM', 'high 6:20 PM'])
    expect(dayTides(TURNS, '2026-12-25', TZ)).toEqual([])
  })
  it('the water: today\'s reading; any other day, or no reading, "not known" with no number', () => {
    expect(dayWater(9.5, true)).toEqual({ c: 9.5, words: null })
    expect(dayWater(9.5, false)).toEqual({ c: null, words: 'not known' })
    expect(dayWater(null, true)).toEqual({ c: null, words: 'not known' })
  })
  it('the light is the picked day\'s, in order, first light the civil dawn of that local day', () => {
    const l = dayLight('2026-12-22', VB.lat, VB.lon, TZ)
    const order = [l.firstLight, l.sunrise, l.sunset, l.lastLight].map((d) => d!.getTime())
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    for (const d of [l.firstLight, l.sunrise, l.sunset, l.lastLight]) expect(new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d!)).toBe('2026-12-22')
    /* Virginia Beach, 22 Dec: sunrise a little after 7:10 AM, sunset a little before 5 PM. */
    expect(formatClock(l.sunrise!, TZ, 24)).toMatch(/^07:1\d$/)
    expect(formatClock(l.sunset!, TZ, 24)).toMatch(/^16:5\d$/)
    const next = dayLight('2026-12-23', VB.lat, VB.lon, TZ)
    expect(next.sunrise!.getTime() - l.sunrise!.getTime()).toBeGreaterThan(23 * 3_600_000)
  })
  it('POLISH-3 3: sunrise and sunset are the one selector\'s (src/core/tideDay.ts sunTicks), one row per event in order', () => {
    const l = dayLight('2026-12-22', VB.lat, VB.lon, TZ)
    const ticks = sunTicks('2026-12-22', VB.lat, VB.lon, TZ)
    expect(l.sunrise!.getTime()).toBe(ticks.rise!.getTime())
    expect(l.sunset!.getTime()).toBe(ticks.set!.getTime())
    const rows = lightRows(l)
    expect(rows.map((r) => r.word)).toEqual(['First light', 'Sunrise', 'Sunset', 'Last light'])
    expect(rows.map((r) => r.at)).toEqual([l.firstLight, l.sunrise, l.sunset, l.lastLight])
  })
  it('the cursor\'s tide: the height at that hour between the curve\'s samples, and none past the curve', () => {
    const curve = [
      { at: new Date('2026-12-22T14:00:00Z'), feet: 2.0 },
      { at: new Date('2026-12-22T15:00:00Z'), feet: 1.0 },
    ]
    expect(tideAt(curve, new Date('2026-12-22T14:30:00Z'))).toBeCloseTo(1.5, 6)
    expect(tideAt(curve, new Date('2026-12-22T16:30:00Z'))).toBeNull()
    expect(tideAt([], new Date('2026-12-22T14:30:00Z'))).toBeNull()
  })
  it('the cursor\'s light: where the hour sits from first to last light, and before or after it', () => {
    const l = dayLight('2026-12-22', VB.lat, VB.lon, TZ)
    const mid = new Date((l.firstLight!.getTime() + l.lastLight!.getTime()) / 2)
    expect(lightAt(l, mid)!.share).toBeCloseTo(0.5, 6)
    expect(lightAt(l, mid)!.words).toBe('in daylight')
    expect(lightAt(l, new Date(l.firstLight!.getTime() - 60_000))!.words).toBe('before first light')
    expect(lightAt(l, new Date(l.lastLight!.getTime() + 60_000))).toEqual({ share: 1, words: 'after last light' })
    expect(lightAt(l, new Date(l.sunrise!.getTime() - 60_000))!.words).toBe('in twilight')
    expect(lightAt({ firstLight: null, sunrise: null, sunset: null, lastLight: null }, mid)).toBeNull()
  })
})

/* SIMPLE-8d-2h, 6: on today, a part already over says "passed" (it said a dash and "not forecast"); any other day, the old words. */
describe('partCards: a part already over', () => {
  const DASH = '\u2014'
  it('passed once its last hour is behind the clock, never "not forecast"', () => {
    expect(partCards([], 11).map((p) => p.word)).toEqual([PART_PASSED, DASH, DASH])
    expect(partCards([], 11)[0]).toEqual({ name: 'Morning', step: null, word: 'passed', size: '' })
    expect(partCards([], 15).map((p) => p.word)).toEqual(['passed', 'passed', DASH])
    expect(partCards([], 10).map((p) => p.word)).toEqual([DASH, DASH, DASH])
    /* No clock (another day): the old words, "not forecast" where no hour was called. */
    expect(partCards([])[0].size).toBe('not forecast')
  })
})
