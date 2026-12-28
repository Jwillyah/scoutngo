import { describe, expect, it } from 'vitest'
import { PIER, TZ, vbGround } from './planGroundFixture.ts'
import { droneSpot, spanWords, type DroneCard } from '../src/core/droneSpot.ts'
import { frameAngles, AIR_3S_PHOTO_ASPECT } from '../src/core/droneFootprint.ts'
import { CATALOG_DRONES } from '../src/core/kitCatalog.ts'
import { lensOf, bodyOf } from '../src/core/kitPick.ts'
import { PICK_BODIES, PICK_LENSES } from '../src/data/kitPickList.ts'
import { shootLayout } from '../src/core/planPositions.ts'
import type { PlanWx } from '../src/core/planSteps.ts'
import { dayEvents } from '../src/core/shotMoments.ts'
import { getSunPosition } from '../src/core/sun.ts'
import { formatShortClock } from '../src/core/timezone.ts'

/*
 * THE DRONE SPOT, REPLAYED (PLAN A SHOOT v2, 7; patch plan2-78): 23 Dec 2026
 * at the VB Pier, the full moonrise planned, on the gate's own recorded map
 * tiles (tests/planGroundFixture.ts), so the pier is the one the app finds.
 * Every number here is worked out from the same functions the card reads.
 * The pure rules are src/core/droneSpot.test.ts.
 */
const pick = <T extends { id: string }>(list: readonly T[], id: string) => list.find((l) => l.id === id) as T
const ev = dayEvents('2026-12-23', PIER.lat, PIER.lon, TZ)
const moment = { kind: 'full-moonrise' as const, at: ev.moonrise!.getTime(), timeZone: TZ }
const lenses = ['sony-fe-200-600', 'sony-fe-16-35-f4', 'sony-fe-70-200-f2.8'].map((id) => lensOf(pick(PICK_LENSES, id)))
const layout = shootLayout({ moment, spot: PIER, ground: vbGround(), facing: 100, lenses, bodies: [bodyOf(pick(PICK_BODIES, 'sony-a7iv'))] })
const air3s = CATALOG_DRONES.find((d) => d.id === 'dji-air-3s')!
const clock = (d: Date) => formatShortClock(d, TZ)

/* A calm evening: 4 m/s at 10 m with 6 m/s gusts, 7 m/s at 120 m, 8°C. */
const CALM_AT: Record<string, number> = { wind_speed_10m: 4, wind_gusts_10m: 6, wind_speed_120m: 7, temperature_2m: 8 }
const CALM: PlanWx = (name) => CALM_AT[name] ?? null

describe('the drone spot, 23 Dec 2026 at the VB Pier', () => {
  const s = droneSpot({ layout, moment, spot: PIER, drone: air3s, wx: CALM, air: 'outside-us', ratedMin: 45 })
  const c = s as DroneCard

  it('is a card: a top-down of the pier shadow', () => {
    expect(s.kind).toBe('card')
    expect(c.shot).toBe('pier-shadow')
    expect(c.shotWords).toBe('Top-down of the pier’s shadow')
  })

  it('flies golden hour, landed 10 min before the line-up and before sunset', () => {
    console.log(`drone window ${spanWords(c.window, TZ)}; line-up ${clock(layout.spots[0].bestAt)}; sunset ${clock(ev.sunset!)}`)
    expect(c.window.from.getTime()).toBe(ev.goldenStarts!.getTime())
    expect(Math.abs(getSunPosition(c.window.from, PIER.lat, PIER.lon).altitude - 6)).toBeLessThan(0.3)
    expect(c.window.to.getTime()).toBe(layout.spots[0].bestAt.getTime() - 10 * 60_000)
    expect(c.window.to.getTime()).toBeLessThan(ev.sunset!.getTime())
    expect(c.window.to.getTime() - c.window.from.getTime()).toBeGreaterThanOrEqual(10 * 60_000)
  })

  it('400 ft: the pier is longer than any frame under it; the frame is the camera FOV at that height', () => {
    const pier = layout.target!.pier!
    const a = frameAngles(24, AIR_3S_PHOTO_ASPECT)
    console.log(`pier ${pier.lengthM.toFixed(0)} m; 24mm 4:3 ${a.hFOV.toFixed(1)}° x ${a.vFOV.toFixed(1)}°; frame ${c.frame.longM.toFixed(0)} x ${c.frame.shortM.toFixed(0)} m at ${c.heightFt} ft`)
    expect(pier.lengthM * 1.2).toBeGreaterThan(c.frame.longM)
    expect(c.heightFt).toBe(400)
    expect(c.camera).toEqual({ name: 'Air 3S wide', equiv35: 24 })
    const h = 400 * 0.3048
    expect(c.frame.longM).toBeCloseTo(2 * h * Math.tan((a.hFOV / 2) * (Math.PI / 180)), 6)
    expect(c.frame.shortM).toBeCloseTo(2 * h * Math.tan((a.vFOV / 2) * (Math.PI / 180)), 6)
    expect(c.frame.longM / c.frame.shortM).toBeCloseTo(4 / 3, 6)
  })

  it('the shadows fall away from the low sun in the SW, toward the NE, many times their height', () => {
    expect(c.shadow!.towardDeg).toBeGreaterThan(30)
    expect(c.shadow!.towardDeg).toBeLessThan(90)
    expect(c.shadow!.ratio).toBeGreaterThan(5)
  })

  it('battery: 45 rated, trimmed for 8°C, enough for the window', () => {
    expect(c.battery.ratedMin).toBe(45)
    expect(c.battery.tempC).toBe(8)
    expect(c.battery.usableMin).toBeLessThan(45)
    expect(c.battery.batteries).toBe(Math.ceil(c.battery.windowMin / c.battery.usableMin))
    expect(c.battery.batteries).toBe(1)
  })
})
