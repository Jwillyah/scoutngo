import { describe, expect, it } from 'vitest'
import { spanDayNote, surfScale, SURF_TILE_MIN_HOURS, surfTileSpan, surfTileTicks } from '../src/core/surfTileSpan.ts'
import { localDate } from '../src/core/moonTimes.ts'
import { daylightAt } from '../src/lib/surfTapIn.ts'
import { formatShortHour } from '../src/core/timezone.ts'

/*
 * THE SURF TILE'S CHART (SIMPLE-5 addendum 3, D1.1; 5 Dec 8:42 PM at VB: the
 * bars ran now → 7a, all dark hours, and the clean window it named, "1p–5p
 * tmrw", was off the chart).
 */
const TZ = 'America/New_York'
const VB = { lat: 36.85, lon: -75.97 }
const HOUR = 3_600_000
const series = (fromIso: string, n: number) => Array.from({ length: n }, (_, i) => ({ at: new Date(Date.parse(fromIso) + i * HOUR), ft: 1 + (i % 4) * 0.4 }))
const hour = (t: Date) => formatShortHour(t, TZ)
const day = (now: Date) => (t: Date) => (t.toLocaleDateString('en-US', { timeZone: TZ }) === now.toLocaleDateString('en-US', { timeZone: TZ }) ? null : t.toLocaleDateString('en-US', { weekday: 'short', timeZone: TZ }))

describe('D1.1: the span is the next daylight run', () => {
  const s = series('2026-12-06T01:00:00Z', 48)
  it('at 8:42 PM: tomorrow\'s daylight, sunrise to sunset, so 1p-5p is on it', () => {
    const now = new Date('2026-12-06T01:42:00Z') /* 8:42 PM EST, 5 Dec */
    const span = surfTileSpan(s, now, daylightAt(VB))
    expect(span.length).toBeGreaterThanOrEqual(9)
    expect(hour(span[0].at)).toBe('7a')
    expect(hour(span[span.length - 1].at)).toBe('4p')
    expect(span.some((h) => hour(h.at) === '1p')).toBe(true)
    const ticks = surfTileTicks(span, now, hour, day(now))
    expect(ticks.map((t) => t.text)).toEqual(['Sun 7a', '11a', '4p'])
    expect(ticks.some((t) => t.text === 'now')).toBe(false)
  })
  it('the series\' hours are stamped mid-hour: 9:30 is this hour at 9:17, "now"', () => {
    const half = Array.from({ length: 12 }, (_, i) => ({ at: new Date(Date.parse('2026-12-06T14:30:00Z') + i * HOUR) }))
    const now = new Date('2026-12-06T14:17:00Z')
    const span = surfTileSpan(half, now, daylightAt(VB))
    expect(surfTileTicks(span, now, hour, day(now))[0]).toEqual({ x: 0, text: 'now', tone: 'now' })
  })
  it('at 10 AM: today\'s daylight still to come, starting now', () => {
    const now = new Date('2026-12-06T15:10:00Z')
    const span = surfTileSpan(s, now, daylightAt(VB))
    expect(hour(span[0].at)).toBe('10a')
    const ticks = surfTileTicks(span, now, hour, day(now))
    expect(ticks[0]).toEqual({ x: 0, text: 'now', tone: 'now' })
    expect(ticks).toHaveLength(3)
  })
  it('no daylight left in the series: nothing drawn, never dark hours', () => {
    expect(surfTileSpan(series('2026-12-06T23:00:00Z', 8), new Date('2026-12-06T23:30:00Z'), daylightAt(VB))).toEqual([])
  })
})

describe('D1.1: one height label at the top of the scale, the bars by quality', () => {
  it('the top is whole feet and never under the floor', () => {
    expect(surfScale([0.8, 1.6, null], 2)).toEqual({ top: 2, label: '2 ft' })
    expect(surfScale([2.2, 3.1], 2)).toEqual({ top: 4, label: '4 ft' })
  })
})

/*
 * SIMPLE-8, 1.1 (Tue 8 Dec 3:42 PM, 1st Street Jetty: "one solid green
 * block" with "clean → dark" and "3 ft" on it). Sunset there was 4:50 PM, so
 * the first daylight run from 3 PM held ONE hour (the 3-4 PM hour, stamped
 * 3:30): one bar across the whole tile, the window shaded over all of it.
 */
describe('SIMPLE-8, 1.1: an hour before dark is not a chart', () => {
  const JETTY = { lat: 36.8318, lon: -75.9678 }
  /* Mid-hour stamps, as the series has them. */
  const half = Array.from({ length: 48 }, (_, i) => ({ at: new Date(Date.parse('2026-12-08T12:30:00Z') + i * HOUR) }))
  const now = new Date('2026-12-08T20:42:00Z') /* 3:42 PM EST */
  const firstRun = () => {
    /* The rule before: the first daylight run from this hour, whatever its length. */
    const hour0 = Math.floor(now.getTime() / HOUR) * HOUR
    const lit = half.filter((h) => h.at.getTime() >= hour0 && daylightAt(JETTY)(new Date(h.at.getTime() + HOUR / 2)))
    const run = [lit[0]]
    for (const h of lit.slice(1)) {
      if (h.at.getTime() - run[run.length - 1].at.getTime() > HOUR) break
      run.push(h)
    }
    return run
  }
  it('evidence: the first daylight run at 3:42 PM is one hour', () => {
    expect(firstRun()).toHaveLength(1)
    expect(hour(firstRun()[0].at)).toBe('3p')
  })
  it('at 3:42 PM the tile draws tomorrow\'s daylight, hour by hour, and no dark hour', () => {
    const span = surfTileSpan(half, now, daylightAt(JETTY))
    expect(span.length).toBeGreaterThanOrEqual(9)
    expect(hour(span[0].at)).toBe('7a')
    expect(span.every((h) => daylightAt(JETTY)(new Date(h.at.getTime() + HOUR / 2)))).toBe(true)
    expect(span.every((h, i) => i === 0 || h.at.getTime() - span[i - 1].at.getTime() === HOUR)).toBe(true)
    expect(surfTileTicks(span, now, hour, day(now))[0].text).toBe('Wed 7a')
  })
  it('with SURF_TILE_MIN_HOURS or more of light left, today\'s run stays', () => {
    /* 1:42 PM: the 1, 2 and 3 PM hours are lit. */
    const early = new Date('2026-12-08T18:42:00Z')
    const span = surfTileSpan(half, early, daylightAt(JETTY))
    expect(span.length).toBeGreaterThanOrEqual(SURF_TILE_MIN_HOURS)
    expect(surfTileTicks(span, early, hour, day(early))[0].text).toBe('now')
  })
  it('a short run with no next run in the series is still drawn (never nothing for something)', () => {
    const short = half.filter((h) => h.at.getTime() < Date.parse('2026-12-08T22:00:00Z'))
    expect(surfTileSpan(short, now, daylightAt(JETTY))).toHaveLength(1)
  })
})

describe('SIMPLE-8b, 1.10: "tomorrow" over the bars when today\'s light is over', () => {
  const dateOf = (t: Date) => localDate(t, TZ)
  it('9 Dec 6 PM: the span is Thursday\'s daylight, the bars say tomorrow', () => {
    const now = new Date('2026-12-09T18:00:00-05:00')
    const span = surfTileSpan(series('2026-12-09T23:00:00Z', 30), now, daylightAt(VB))
    expect(dateOf(span[0].at)).toBe('2026-12-10')
    expect(spanDayNote(span, now, dateOf)).toBe('tomorrow')
  })
  it('in today\'s light, no word; nothing drawn, no word', () => {
    const now = new Date('2026-12-09T10:00:00-05:00')
    const span = surfTileSpan(series('2026-12-09T15:00:00Z', 30), now, daylightAt(VB))
    expect(dateOf(span[0].at)).toBe('2026-12-09')
    expect(spanDayNote(span, now, dateOf)).toBeNull()
    expect(spanDayNote([], now, dateOf)).toBeNull()
  })
  it('a span two days on is not "tomorrow" (its first tick names the day)', () => {
    const now = new Date('2026-12-09T18:00:00-05:00')
    expect(spanDayNote([{ at: new Date('2026-12-11T08:00:00-05:00') }], now, dateOf)).toBeNull()
  })
})
