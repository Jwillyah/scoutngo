import { describe, expect, it } from 'vitest'
import { surfScale, surfTileSpan, surfTileTicks } from '../src/core/surfTileSpan.ts'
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
