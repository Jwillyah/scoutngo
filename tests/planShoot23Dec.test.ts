import { describe, expect, it } from 'vitest'
import { bearingBetween, distanceMeters } from '../src/core/geo.ts'
import { groundTests } from '../src/core/planGround.ts'
import { shootLayout, type LayoutInput } from '../src/core/planPositions.ts'
import { dayEvents, momentChips } from '../src/core/shotMoments.ts'
import { bodyPosition } from '../src/core/sun.ts'
import { zonedTimeToUtc } from '../src/core/timezone.ts'
import { lensOf, bodyOf } from '../src/core/kitPick.ts'
import { PICK_BODIES, PICK_LENSES } from '../src/data/kitPickList.ts'
import { PIER, TZ, vbGround } from './planGroundFixture.ts'
import { planIcs, planSteps, SECOND_ALARM_MIN } from '../src/core/planSteps.ts'
import { planMapFeatures } from '../src/core/planMap.ts'
import { storedPositions } from '../src/core/planPositions.ts'
import { cameraPositions } from '../src/lib/planHandoff.ts'

/*
 * THE REPLAY (PLAN A SHOOT v2, PROOF; patch plan2-34): 23 Dec 2026 at the VB
 * Pier, the full moonrise planned. The batch's table: moonrise about 4:21 PM
 * at about 55°, 99.8% lit, clear of the 2° haze about 4:35 PM, sunset 4:52
 * PM at 241°, last light 5:21 PM. The plan's chips, header window and
 * timeline must say the same within 2 minutes and 2°.
 *
 * The ground is the gate's own recorded map tiles (tests/planGroundFixture.ts),
 * so the app on the gate stands on what this test stands on.
 */
const pick = <T extends { id: string }>(list: readonly T[], id: string) => {
  const x = list.find((l) => l.id === id)
  if (x === undefined) throw new Error(`no ${id} in the pick list`)
  return x
}

const clock = (d: Date | null) => (d === null ? null : d.toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }))
const at = (hhmm: string) => zonedTimeToUtc('2026-12-23', hhmm, TZ)!.getTime()
const near = (got: Date | null, hhmm: string, minutes = 2) => {
  expect(got).not.toBeNull()
  expect(Math.abs(got!.getTime() - at(hhmm)) / 60_000).toBeLessThanOrEqual(minutes)
}

describe('the plan, 23 Dec 2026 full moonrise at the VB Pier', () => {
  const ground = vbGround()
  const ev = dayEvents('2026-12-23', PIER.lat, PIER.lon, TZ)
  const moment = { kind: 'full-moonrise' as const, at: ev.moonrise!.getTime(), timeZone: TZ }
  const kit = ['sony-fe-200-600', 'sony-fe-16-35-f4', 'sony-fe-70-200-f2.8'].map((id) => pick(PICK_LENSES, id))
  const body = pick(PICK_BODIES, 'sony-a7iv')
  const input: LayoutInput = { moment, spot: PIER, ground, facing: 100, lenses: kit.map(lensOf), bodies: [bodyOf(body)] }
  const layout = shootLayout(input)
  const t = groundTests(ground)

  it('prints what the code gives', () => {
    const pier = layout.target?.pier
    console.log(`pier: end ${pier?.end.lat.toFixed(6)}, ${pier?.end.lon.toFixed(6)}; base ${pier?.base.lat.toFixed(6)}, ${pier?.base.lon.toFixed(6)}; ${pier?.lengthM.toFixed(0)} m (${((pier?.lengthM ?? 0) / 0.3048).toFixed(0)} ft)`)
    console.log(`clears 2°: ${clock(layout.clears)}; window ${clock(layout.window.from)} to ${clock(layout.window.to)}; kit ${kit.map((k) => k.name).join(', ')}`)
    for (const s of layout.spots) console.log(`${s.n} ${s.role}: ${s.at.lat.toFixed(6)}, ${s.at.lon.toFixed(6)} (${s.ground}) aim ${s.aimDeg.toFixed(1)}° ${s.light}, ${s.targetM.toFixed(0)} m to the target, ${s.optic?.lensName} at ${s.optic?.focalMm}mm, best ${clock(s.bestAt)}${s.slide === null ? '' : `, slide ${(s.slide.meters / 0.3048).toFixed(0)} ft toward ${s.slide.bearing.toFixed(0)}°`}`)
    console.log(`notes: ${layout.notes.join(' | ')}`)
    expect(layout.spots.length).toBeGreaterThan(0)
  })

  it('the real pier: the deck the map draws, its end out over the sea', () => {
    const pier = layout.target?.pier
    expect(pier).toBeTruthy()
    /* The OSM deck (way 349693809) runs about 865 ft from the beach to the end at 36.8438, -75.9698. */
    expect(pier!.lengthM).toBeGreaterThan(240)
    expect(pier!.lengthM).toBeLessThan(290)
    expect(distanceMeters(pier!.end, { lat: 36.8438, lon: -75.9698 })).toBeLessThan(15)
    expect(t.sea(pier!.end)).toBe(true)
  })

  it('the times match the table: clears 2° about 4:35, sunset 4:52, last light 5:21', () => {
    near(ev.moonrise, '16:21')
    near(layout.clears, '16:35')
    near(ev.sunset, '16:52')
    near(ev.lastLight, '17:21')
    near(layout.window.from, '16:35')
    near(layout.window.to, '17:21')
    expect(Math.abs(bodyPosition('moon', ev.moonrise!, PIER.lat, PIER.lon).azimuth - 55)).toBeLessThanOrEqual(2)
    expect(Math.abs(bodyPosition('sun', ev.sunset!, PIER.lat, PIER.lon).azimuth - 241)).toBeLessThanOrEqual(2)
    const chips = momentChips(moment, PIER.lat, PIER.lon)
    expect(chips.map((c) => c.text)).toEqual([expect.stringMatching(/^Wed 23 · 4:2[0-3]p$/), expect.stringMatching(/^Moonrise 4:2[0-3]p NE$/), expect.stringMatching(/^Sunset 4:5[0-4]p WSW$/)])
  })

  it('three positions, numbered, each on the sand: not in the sea, not in a building', () => {
    expect(layout.spots.map((s) => [s.n, s.role])).toEqual([
      [1, 'lineup'],
      [2, 'wide'],
      [3, 'mid'],
    ])
    for (const s of layout.spots) {
      expect(s.ground).toBe('sand')
      expect(t.sand(s.at)).toBe(true)
      expect(t.sea(s.at)).toBe(false)
      expect(t.building(s.at)).toBe(false)
    }
  })

  it('position 1 puts the pier end on the moon at 2° up, with the longest lens at its longest', () => {
    const s = layout.spots[0]
    const moonAz = bodyPosition('moon', s.bestAt, PIER.lat, PIER.lon).azimuth
    expect(Math.abs(bearingBetween(s.at, layout.target!.at) - moonAz)).toBeLessThan(0.5)
    expect(s.optic?.focalMm).toBe(Math.max(...kit.map((k) => k.maxMm)))
    expect(s.light).toBe('front')
    expect(s.slide).not.toBeNull()
  })

  it('the timeline matches the table within 2 minutes: arrive, moonrise, clears the haze, sunset, darker, last light', () => {
    const steps = planSteps(layout, moment, PIER)
    console.log(`steps: ${steps.map((st) => `${clock(st.at)} ${st.title}`).join(' | ')}`)
    expect(steps.map((st) => st.title)).toEqual(['Arrive', 'Moonrise', 'Clears the haze', 'Sunset', 'Darker', 'Last light'])
    near(steps[0].at, '16:00', 0)
    near(steps[1].at, '16:21')
    near(steps[2].at, '16:35')
    near(steps[3].at, '16:52')
    near(steps[5].at, '17:21')
    /* Settings change where the light does: the moon's from the haze on, the pier's bracket from sunset. */
    expect(steps[1].settings).toMatch(/^Meter it/)
    expect(steps[2].settings).toBe('1/125 · f/11 · ISO 100 for the moon')
    expect(steps[3].settings).toContain('+2 stops (1/30)')
    expect(steps[4].settings).toContain('+4 stops (1/8)')
  })

  it('the calendar file: one event from 4:00 PM to last light, alarms at 4:00 and 4:15, no coordinates in it', () => {
    const ics = planIcs(layout, moment, PIER.name, 'Full moonrise', ['1. line'], new Date('2026-12-22T16:30:00Z'), PIER)
    expect(ics).toContain('DTSTART:20261223T210000Z')
    expect(ics).toContain('TRIGGER:PT0M')
    expect(ics).toContain(`TRIGGER:PT${SECOND_ALARM_MIN}M`)
    expect(SECOND_ALARM_MIN).toBe(15)
    expect(ics).toContain('SUMMARY:Full moonrise · VB Pier')
    expect(ics).not.toMatch(/36\.84|75\.97|GEO:|LOCATION:/)
    expect(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true)
  })

  it('the map: a cone per position at its lens field of view, the sun and moon lines, the pier; cones can be turned off', () => {
    const on = planMapFeatures(layout, PIER, layout.spots[0].bestAt, true)
    const kinds = on.features.map((f) => f.properties.kind)
    expect(kinds.filter((k) => k === 'cone').length).toBe(3)
    expect(kinds).toEqual(expect.arrayContaining(['sun', 'moon', 'pier', 'target']))
    expect(on.features.find((f) => f.properties.kind === 'moon')?.properties.up).toBe(true)
    expect(planMapFeatures(layout, PIER, layout.spots[0].bestAt, false).features.some((f) => f.properties.kind === 'cone')).toBe(false)
  })

  it('stored with the plan and handed to the big map as its own numbered positions, lens and focal length kept', () => {
    const stored = storedPositions(layout)
    const cams = cameraPositions(stored)
    expect(cams.map((c) => [c.number, c.lensId, c.focalLength, c.origin])).toEqual([
      [1, 'sony-fe-200-600', 600, 'suggested'],
      [2, 'sony-fe-16-35-f4', 16, 'suggested'],
      [3, 'sony-fe-70-200-f2.8', 200, 'suggested'],
    ])
    expect(cameraPositions(stored.map((p) => ({ ...p, opticId: null })))).toEqual([])
  })
})
