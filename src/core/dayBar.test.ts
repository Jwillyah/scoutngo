import { describe, expect, it } from 'vitest'
import { barDays, DAY_CALM_KT, dayArrows, dayAverages, dayHourLabels, dayOfHour, dayTabs, edgeSwipe, hourIndexAt, limitSide, sameHourIn } from './dayBar.ts'
import { barSpan, HOUR_MS, KT_PER_MPS, type WindHour } from './layerTimeline.ts'

/* Batch SIMPLE-3, Section 5b (board Wind_Bar_8): the day bar's arithmetic. */
const TZ = 'America/New_York'
const NOW = new Date('2026-11-16T16:05:00Z') /* Mon 11:05 AM */
const span = barSpan(NOW, TZ)
const days = barDays(span, TZ)
const kt = (v: number) => v / KT_PER_MPS

describe('days on the bar', () => {
  it('five days of 24 hours from Monday midnight', () => {
    expect(days.length).toBe(5)
    expect(days.map((d) => d.to - d.from)).toEqual([24, 24, 24, 24, 24])
    expect(days[0].from).toBe(0)
    expect(dayOfHour(days, 49)).toBe(2)
  })
  it('a clock-change week has its 25 h day', () => {
    const sp = barSpan(new Date('2026-10-29T16:00:00Z'), TZ) /* the fall-back is Sun 1 Nov */
    expect(barDays(sp, TZ).map((d) => d.to - d.from)).toContain(25)
  })
})

describe('the day tabs', () => {
  /* Mon 3 kt all day, Tue 10 at 15:00, Wed 19, Thu 27, Fri 17, a gap of unknowns on Fri 00-05. */
  const series = Array.from({ length: span.hours }, (_, i) => {
    const d = Math.floor(i / 24)
    const peak = [3, 10, 19, 27, 17][d]
    const v = i % 24 === 14 ? peak : 2
    return d === 4 && i % 24 < 5 ? null : kt(v)
  })
  const tabs = dayTabs(series, days)
  it('each day is its own maximum, in m/s, from the series', () => {
    expect(tabs.map((t) => Math.round((t.maxMps as number) * KT_PER_MPS))).toEqual([3, 10, 19, 27, 17])
  })
  it('calm is under DAY_CALM_KT and only that', () => {
    expect(DAY_CALM_KT).toBe(5)
    expect(tabs.map((t) => t.calm)).toEqual([true, false, false, false, false])
  })
  it('a day with no reading says nothing, not calm', () => {
    const t = dayTabs([null, null], [{ from: 0, to: 2, at: NOW }])
    expect(t[0]).toEqual({ maxMps: null, calm: null })
  })
  it('the clouds tab is the day’s average of what it has', () => {
    expect(dayAverages([10, null, 30], [{ from: 0, to: 3, at: NOW }, { from: 3, to: 5, at: NOW }])).toEqual([20, null])
  })
})

describe('the scrub', () => {
  it('the hour under the pointer, 24 hours over 360 px', () => {
    expect(hourIndexAt(0, 360, 24)).toBe(0)
    expect(hourIndexAt(14.9, 360, 24)).toBe(0)
    expect(hourIndexAt(15, 360, 24)).toBe(1)
    expect(hourIndexAt(180, 360, 24)).toBe(12)
    expect(hourIndexAt(359.9, 360, 24)).toBe(23)
  })
  it('held to the day when the finger is outside it', () => {
    expect(hourIndexAt(-50, 360, 24)).toBe(0)
    expect(hourIndexAt(900, 360, 24)).toBe(23)
    expect(hourIndexAt(100, 360, 23)).toBe(6)
  })
  it('a pull past an edge moves a day, not before the margin', () => {
    expect(edgeSwipe(-10, 360)).toBe(0)
    expect(edgeSwipe(-29, 360)).toBe(-1)
    expect(edgeSwipe(360 + 10, 360)).toBe(0)
    expect(edgeSwipe(360 + 29, 360)).toBe(1)
  })
  it('a tapped day opens on the same hour, held to its own hours', () => {
    expect(sameHourIn(days[2], 14)).toBe(48 + 14)
    expect(sameHourIn({ from: 10, to: 20, at: NOW }, 23)).toBe(19)
  })
})

describe('arrows and labels', () => {
  const hours: WindHour[] = Array.from({ length: span.hours }, (_, i) => ({ mps: 4, gustMps: 6, fromDeg: i === 3 ? null : 10 }))
  it('every third hour of one day only, pointing downwind', () => {
    const a = dayArrows(hours, days[1], span, TZ)
    expect(a.length).toBe(8)
    expect(a[0].x).toBeCloseTo(0.5 / 24)
    expect(a.every((x) => x.toDeg === 190)).toBe(true)
    /* Monday's 03:00 has no bearing: no arrow, not a guessed one. */
    expect(dayArrows(hours, days[0], span, TZ).length).toBe(7)
  })
  it('hour labels every sixth hour', () => {
    expect(dayHourLabels(days[1], span, TZ).map((l) => Math.round(l.x * 24))).toEqual([0, 6, 12, 18])
    expect(new Date(dayHourLabels(days[1], span, TZ)[2].at).getTime() - span.from.getTime()).toBe((24 + 12) * HOUR_MS)
  })
})

describe('the drone limit label', () => {
  it('at the right end unless the thumb is under it', () => {
    expect(limitSide(0.5, 350, 90)).toBe('right')
    expect(limitSide(0.2, 350, 90)).toBe('right')
    expect(limitSide(0.9, 350, 90)).toBe('left')
    expect(limitSide(0.99, 350, 90)).toBe('left')
    /* The last hour centre of a 24 hour day is 23.5/24: under the label. */
    expect(limitSide(23.5 / 24, 350, 100)).toBe('left')
  })
})
