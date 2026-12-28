import { describe, expect, it } from 'vitest'
import { droneDoor, skyNightDoor } from './planDoor.ts'
import { mapHandoff, momentDate } from './shootPlan.ts'
import { dayEvents } from './shotMoments.ts'

/*
 * THE PLAN'S OTHER DOORS KEEP THEIR DATE (PLAN A SHOOT v2, 8; patch
 * plan2-78). Sky › Night's "Plan ›" on Wed 23's full moonrise at the VB Pier
 * dropped the date and opened the wizard on today; now it opens Pick the
 * shot on Wed 23 with that moonrise already the plan's moment, and the map
 * it hands on is Wed 23 at that time. Drone › Preflight keeps its page's day.
 */
const TZ = 'America/New_York'
const PIER = { lat: 36.8436, lon: -75.9713 }

describe('Sky › Night › Plan ›', () => {
  it('a moonrise card: its day, a full moonrise at its own time, never now', () => {
    const ev = dayEvents('2026-12-23', PIER.lat, PIER.lon, TZ)
    const d = skyNightDoor(ev.moonrise!, PIER, TZ)
    expect(d.focusDate).toBe('2026-12-23')
    expect(d.picked).toEqual({ kind: 'full-moonrise', at: ev.moonrise!.getTime(), timeZone: TZ })
    expect(momentDate(d.picked!)).toBe('2026-12-23')
    const h = mapHandoff(d.picked!)
    expect(h?.date).toBe('2026-12-23')
    expect(h?.at).toBe(Math.floor(ev.moonrise!.getTime() / 60_000) * 60_000)
  })

  it('a moonset card at sunrise: its morning, a full moonset', () => {
    const ev = dayEvents('2026-12-24', PIER.lat, PIER.lon, TZ)
    expect(ev.moonset).not.toBeNull()
    const d = skyNightDoor(ev.moonset!, PIER, TZ)
    expect(d.focusDate).toBe('2026-12-24')
    expect(d.picked?.kind).toBe('full-moonset')
  })

  it('a moonrise just before midnight is that day, on the spot’s own clock', () => {
    const late = new Date('2026-12-28T04:30:00Z') /* 11:30 PM on the 27th in New York */
    expect(skyNightDoor(late, PIER, TZ).focusDate).toBe('2026-12-27')
  })
})

describe('Drone › Preflight › Plan a shoot ›', () => {
  it('the page’s own day, nothing picked yet', () => {
    expect(droneDoor('2026-12-28')).toEqual({ focusDate: '2026-12-28', picked: null })
  })
})
