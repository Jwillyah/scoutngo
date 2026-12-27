import { describe, expect, it } from 'vitest'
import { mapHandoff, momentDate, momentOnMap, newPlan, pickMoment, revivePlan, type PlanMoment } from '../src/core/shootPlan.ts'
import { customMoment, dayEvents, momentChips } from '../src/core/shotMoments.ts'
import { localDate } from '../src/core/moonTimes.ts'
import { formatDayHour, zonedTimeToUtc } from '../src/core/timezone.ts'
import { defaultVenue, resolveWindow, withCoordinates } from '../src/lib/venue.ts'
import { openingScrub } from '../src/lib/backToNow.ts'
import { askPlanner, plannerOnMap, planOnMap, MAP } from '../src/lib/planner.ts'

/*
 * PLAN A SHOOT v2, 2 (plan2-12), the batch's required test: "pick Wed 23 →
 * the map and every chip show Wed 23 at the picked time". The 22 Dec test
 * picked Wed 23 on the Day sheet and the map opened on Tue 22 at 11:30 AM.
 * Here the clock is Tue 22 Dec 2026, 11:30 AM at the VB Pier; Wed 23's full
 * moonrise is picked; what the map is HANDED (its venue day and window, the
 * bar's thumb) and every chip is read back and must say Wed 23 at the moment.
 */
const TZ = 'America/New_York'
const PIER = { name: 'VB Pier', lat: 36.8436, lon: -75.9713 }
const NOW = zonedTimeToUtc('2026-12-22', '11:30', TZ)!
const rise = dayEvents('2026-12-23', PIER.lat, PIER.lon, TZ).moonrise!
const WED: PlanMoment = { kind: 'full-moonrise', at: rise.getTime(), timeZone: TZ }

/** The venue the map is handed, built the way App's "Plan this ›" builds it. */
function handedVenue(m: PlanMoment) {
  const h = mapHandoff(m)!
  const venue = { ...withCoordinates(defaultVenue(NOW), PIER), date: h.date, startTime: h.startTime, endTime: h.endTime }
  return { h, venue, window: resolveWindow(venue)! }
}

describe('pick Wed 23 → the map and every chip show Wed 23 at the picked time', () => {
  it('the map is handed Wed 23, an hour either side of the moment, the bar on the moment', () => {
    const { h, venue, window } = handedVenue(WED)
    console.log(`handed: ${venue.date} ${venue.startTime}-${venue.endTime}, scrub ${h.scrub.toFixed(3)}, bar at ${formatDayHour(new Date(h.at), TZ)}`)
    expect(venue.date).toBe('2026-12-23')
    expect(venue.date).not.toBe(localDate(NOW, TZ))
    expect(venue.startTime).toBe('15:22')
    expect(venue.endTime).toBe('17:22')
    /* The thumb, read the way App reads it (scrubbedAt = start + span * scrub), is the moment. */
    const barAt = new Date(window.start.getTime() + (window.end.getTime() - window.start.getTime()) * h.scrub)
    expect(Math.abs(barAt.getTime() - WED.at)).toBeLessThan(60_000)
    expect(localDate(barAt, TZ)).toBe('2026-12-23')
    expect(formatDayHour(barAt, TZ, 12)).toBe('Wed 4:22 PM')
  })

  it('a resume or a reload (openingScrub on a day that is not today) lands on the moment too, never on now', () => {
    const { h, venue } = handedVenue(WED)
    expect(openingScrub(venue, NOW)).toBe(0.5)
    expect(Math.abs(h.scrub - 0.5)).toBeLessThan(0.01)
  })

  it('every chip is on Wed 23, the first one at the picked time', () => {
    const chips = momentChips(WED, PIER.lat, PIER.lon)
    expect(chips.length).toBeGreaterThanOrEqual(3)
    expect(chips[0].text).toBe('Wed 23 · 4:22p')
    for (const c of chips) expect(localDate(new Date(c.at), TZ)).toBe('2026-12-23')
  })

  it('a time picked by hand on Wed 23 is handed the same way', () => {
    const m = customMoment('2026-12-23', '16:40', TZ)!
    const { venue } = handedVenue(m)
    expect(venue.date).toBe('2026-12-23')
    expect(momentChips(m, PIER.lat, PIER.lon)[0].text).toBe('Wed 23 · 4:40p')
  })

  it('"Now" is never kept: a pick replaces an earlier moment on another day, and the map shows the plan only on its day', () => {
    const tue = customMoment('2026-12-22', '11:30', TZ)!
    const before = pickMoment(newPlan(PIER), tue)
    const after = pickMoment(before, WED)
    expect(momentDate(after.moment!)).toBe('2026-12-23')
    expect(momentOnMap(after, PIER, '2026-12-23')).toEqual(WED)
    expect(momentOnMap(after, PIER, '2026-12-22')).toBeNull()
    expect(momentOnMap(after, { lat: 36.9, lon: -76 }, '2026-12-23')).toBeNull()
    /* Kept on the phone and read back, the moment is the same instant. */
    expect(revivePlan(JSON.parse(JSON.stringify(after)))?.moment).toEqual(WED)
  })

  it('the map is the planner straight away, on a real ask only', () => {
    const v = planOnMap(askPlanner('menu'), MAP)
    expect(v.mode).toBe('plan')
    expect(plannerOnMap(v)).toBe(true)
    expect(planOnMap(JSON.parse('{"door":"menu"}'), MAP)).toBe(MAP)
  })
})
