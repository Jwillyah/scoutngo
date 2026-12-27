import { describe, expect, it } from 'vitest'
import { getMoonIllumination } from 'suncalc'
import { dayEvents, momentChips, suggestMoments } from '../src/core/shotMoments.ts'
import { momentDate } from '../src/core/shootPlan.ts'
import { bodyPosition } from '../src/core/sun.ts'
import { localDate } from '../src/core/moonTimes.ts'
import { zonedTimeToUtc } from '../src/core/timezone.ts'
import { STARTER_SPOTS } from '../src/data/bestSkySpots.ts'

/*
 * PLAN A SHOOT v2, PROOF (plan2-12): the replay of 23 Dec 2026 at the
 * Virginia Beach Fishing Pier, the coordinate the repo uses for it
 * (src/data/bestSkySpots.ts vb-pier; src/data/surfSpots.ts vb-fishing-pier).
 * The batch's table: moonrise about 4:21 PM at about 55°, 99.8% lit, sunset
 * 4:52 PM at about 241°, last light 5:21 PM. Within 2 minutes and 2°. What
 * the code gives is printed, so the evidence is on screen.
 */
const TZ = 'America/New_York'
const PIER = STARTER_SPOTS.find((s) => s.id === 'vb-pier')!.at
const at = (hhmm: string) => zonedTimeToUtc('2026-12-23', hhmm, TZ)!.getTime()
const near = (got: Date | null, want: number, minutes: number) => {
  expect(got).not.toBeNull()
  expect(Math.abs(got!.getTime() - want)).toBeLessThanOrEqual(minutes * 60_000)
}
const clock = (d: Date | null) => (d === null ? null : d.toLocaleTimeString('en-US', { timeZone: TZ }))

describe('23 Dec 2026, VB Pier (36.8436, -75.9713)', () => {
  const ev = dayEvents('2026-12-23', PIER.lat, PIER.lon, TZ)
  const moonAz = bodyPosition('moon', ev.moonrise!, PIER.lat, PIER.lon).azimuth
  const sunAz = bodyPosition('sun', ev.sunset!, PIER.lat, PIER.lon).azimuth
  const lit = getMoonIllumination(ev.moonrise!).fraction * 100

  it('prints what the code gives', () => {
    console.log(
      `VB Pier ${PIER.lat}, ${PIER.lon}, 23 Dec 2026: moonrise ${clock(ev.moonrise)} at ${moonAz.toFixed(1)}°, ${lit.toFixed(1)}% lit; sunset ${clock(ev.sunset)} at ${sunAz.toFixed(1)}°; last light ${clock(ev.lastLight)}`,
    )
    expect(PIER).toEqual({ lat: 36.8436, lon: -75.9713 })
  })

  it('moonrise about 4:21 PM at about 55°, 99.8% lit', () => {
    near(ev.moonrise, at('16:21'), 2)
    expect(Math.abs(moonAz - 55)).toBeLessThanOrEqual(2)
    expect(Math.abs(lit - 99.8)).toBeLessThanOrEqual(0.1)
  })

  it('sunset 4:52 PM at about 241°, last light 5:21 PM', () => {
    near(ev.sunset, at('16:52'), 2)
    expect(Math.abs(sunAz - 241)).toBeLessThanOrEqual(2)
    near(ev.lastLight, at('17:21'), 2)
  })

  it('the full moonrise is the first suggestion from Tue 22, with its why and direction', () => {
    const now = zonedTimeToUtc('2026-12-22', '10:00', TZ)!
    const list = suggestMoments({ now, lat: PIER.lat, lon: PIER.lon, timeZone: TZ, facing: 100, wx: null, focusDate: '2026-12-23' })
    const top = list[0]
    console.log(`first suggestion: ${top.title} ${top.day} ${top.time} ${top.dir} · ${top.why} · ${top.litPct}% · ${top.risk.word}`)
    expect(top.moment.kind).toBe('full-moonrise')
    expect(top.day).toBe('Wed 23')
    expect(top.dir).toBe('NE')
    expect(top.why).toMatch(/^rises NE over the ocean, 3[01] min before sunset$/)
    expect(top.risk.word).toBe('–')
    /* Seven days, nothing before now, every kind of moment present. */
    expect(list.every((s) => s.moment.at > now.getTime())).toBe(true)
    expect(new Set(list.map((s) => s.moment.kind))).toEqual(new Set(['full-moonrise', 'full-moonset', 'sunset', 'sunrise', 'golden']))
    expect(new Set(list.map((s) => localDate(new Date(s.moment.at), TZ))).size).toBe(7)
  })

  it('the chips are all on Wed 23, at the moment', () => {
    const m = { kind: 'full-moonrise' as const, at: ev.moonrise!.getTime(), timeZone: TZ }
    const chips = momentChips(m, PIER.lat, PIER.lon)
    console.log(`chips: ${chips.map((c) => c.text).join(' | ')}`)
    expect(chips.map((c) => c.kind)).toEqual(['when', 'moon', 'sun'])
    expect(chips[0].text).toMatch(/^Wed 23 · 4:2[12]p$/)
    expect(chips[1].text).toMatch(/^Moonrise 4:2[12]p NE$/)
    expect(chips[2].text).toBe('Sunset 4:52p WSW')
    for (const c of chips) expect(localDate(new Date(c.at), TZ)).toBe('2026-12-23')
    expect(momentDate(m)).toBe('2026-12-23')
  })
})
