import { describe, expect, it } from 'vitest'
import type { AirspaceRead } from './droneAirRead.ts'
import { AIR_3S_PHOTO_ASPECT, frameAngles } from './droneFootprint.ts'
import { airspaceWords, droneIcs, droneSpot, droneWindow, heightFor, windByHeight, type DroneCard, type DroneSpotInput } from './droneSpot.ts'
import { destinationPoint } from './geo.ts'
import { CATALOG_DRONES } from './kitCatalog.ts'
import { laancPath } from './laanc.ts'
import { shootLayout, type ShootLayout } from './planPositions.ts'
import { conditionChip, type PlanWx } from './planSteps.ts'
import { dayEvents } from './shotMoments.ts'
import { getSunPosition } from './sun.ts'
import { zonedTimeToUtc } from './timezone.ts'

/*
 * THE DRONE SPOT'S RULES (PLAN A SHOOT v2, 7; patch plan2-78): no drone, no
 * card; gusts over the limit, no card and the chip says why; the height, the
 * airspace words, the wind by height, the windows, the calendar file. The
 * VB Pier replay on the recorded map tiles is tests/droneSpot23Dec.test.ts.
 */
const TZ = 'America/New_York'
const SPOT = { name: 'VB Pier', lat: 36.8436, lon: -75.9713 }
const ev = dayEvents('2026-12-23', SPOT.lat, SPOT.lon, TZ)
const at = (hhmm: string) => zonedTimeToUtc('2026-12-23', hhmm, TZ)!
const moonrise = { kind: 'full-moonrise' as const, at: ev.moonrise!.getTime(), timeZone: TZ }
const bare = shootLayout({ moment: moonrise, spot: SPOT, ground: null, facing: 100, lenses: [], bodies: [] })
/* A 100 m pier out from the spot, heading ESE: a fixture, not the real one. */
const end = destinationPoint(SPOT, 100, 100)
const withPier: ShootLayout = { ...bare, target: { kind: 'pier-end', at: end, pier: { base: SPOT, end, lengthM: 100 } } }
const mini = CATALOG_DRONES.find((d) => d.id === 'dji-mini-4-pro')!
const air3s = CATALOG_DRONES.find((d) => d.id === 'dji-air-3s')!
const wxOf = (v: Record<string, number>): PlanWx => (name) => v[name] ?? null
const CALM = wxOf({ wind_speed_10m: 4, wind_gusts_10m: 6, wind_speed_120m: 7, temperature_2m: 8 })
const GUSTY = wxOf({ wind_speed_10m: 9, wind_gusts_10m: 16 })
const kt = (m: number) => `${Math.round((m * 3600) / 1852)} kt`

const cell = (ceilingFeet: number) => ({ ceilingFeet, routes: ['107-AA'], icao: 'KNTU', facility: 'Oceana NAS', classes: ['D'] }) as unknown as Parameters<typeof laancPath>[0]
const read = (over: Partial<AirspaceRead>): AirspaceRead => ({ cls: 'D', ceilingFt: 400, icao: 'KNTU', facility: 'Oceana NAS', controlled: true, laanc: true, path: laancPath(cell(400), 400), headline: '', row: { big: '', small: null }, ...over })
const input = (over: Partial<DroneSpotInput>): DroneSpotInput => ({ layout: withPier, moment: moonrise, spot: SPOT, drone: air3s, wx: CALM, air: read({}), ratedMin: 45, ...over })

describe('when there is a drone card', () => {
  it('no drone in the kit: nothing at all', () => {
    expect(droneSpot(input({ drone: null }))).toEqual({ kind: 'no-drone' })
  })

  it('gusts over the limit: grounded, no card, and the header chip says why', () => {
    const g = droneSpot(input({ drone: mini, wx: GUSTY }))
    expect(g).toEqual({ kind: 'grounded', gustMps: 16, limitMps: 10.7, heightFt: null, droneName: 'DJI Mini 4 Pro' })
    const chip = conditionChip(GUSTY, withPier, g.kind === 'grounded' ? g : null, kt)
    expect(chip.text).toBe('Gusts 31 kt · no drone')
    expect(chip.spoken).toContain('DJI Mini 4 Pro')
    expect(chip.spoken).toContain('at 10 m')
  })

  it('gusts aloft over the limit ground it though the 10 m gust is under it', () => {
    /* 9 m/s at 10 m gusting 10, 11 m/s at 120 m: at the planned 300 ft the gust is over the Mini 4 Pro's 10.7. */
    const g = droneSpot(input({ drone: mini, wx: wxOf({ wind_speed_10m: 9, wind_gusts_10m: 10, wind_speed_120m: 11 }) }))
    expect(g.kind).toBe('grounded')
    if (g.kind !== 'grounded') return
    expect(g.heightFt).toBe(300)
    expect(g.gustMps).toBeGreaterThan(10.7)
    expect(g.gustMps).toBe(windByHeight(wxOf({ wind_speed_10m: 9, wind_gusts_10m: 10, wind_speed_120m: 11 }), withPier.window, 300, 10.7).gustAtHeight)
  })

  it('at the limit is not over it', () => {
    const wx = wxOf({ wind_speed_10m: 10, wind_gusts_10m: 12, wind_speed_120m: 10 })
    expect(windByHeight(wx, withPier.window, 400, 12).gustAtHeight).toBe(12)
    expect(droneSpot(input({ wx })).kind).toBe('card')
  })

  it('no wind limit recorded: nothing said about flying, the card stays', () => {
    expect(droneSpot(input({ drone: { ...air3s, maxWindMps: null }, wx: GUSTY })).kind).toBe('card')
  })

  it('no forecast: the card stays, the wind a dash, never a zero', () => {
    const c = droneSpot(input({ wx: null })) as DroneCard
    expect(c.kind).toBe('card')
    expect(c.wind.every((r) => r.mps === null && r.gustMps === null && r.vsLimit === 'unknown')).toBe(true)
    expect(c.battery.tempC).toBeNull()
  })

  it('a time typed by hand at night: no card, and why', () => {
    const night = { kind: 'custom' as const, at: at('21:00').getTime(), timeZone: TZ }
    expect(droneSpot(input({ moment: night }))).toEqual({ kind: 'none', why: 'No drone spot: the sun is down at your time, and a top-down needs its shadows.' })
  })
})

describe('the card', () => {
  const c = droneSpot(input({})) as DroneCard

  it('a 100 m pier: the lowest 50 ft step whose frame spans it and 20% more', () => {
    const a = frameAngles(24, AIR_3S_PHOTO_ASPECT)
    const need = 120 / (2 * Math.tan((a.hFOV / 2) * (Math.PI / 180))) / 0.3048
    expect(c.heightFt).toBe(Math.ceil(need / 50) * 50)
    expect(c.frame.longM).toBeGreaterThanOrEqual(120)
    expect(heightFor(5000, a.hFOV, 400)).toBe(400)
    expect(heightFor(1, a.hFOV, 400)).toBe(50)
  })

  it('never over the grid ceiling where LAANC auto approval is listed', () => {
    const capped = droneSpot(input({ layout: { ...withPier, target: { ...withPier.target!, pier: { ...withPier.target!.pier!, lengthM: 2000 } } }, air: read({ ceilingFt: 200 }) })) as DroneCard
    expect(capped.heightFt).toBe(200)
    expect(capped.airspace.words).toBe('LAANC needed: auto approval up to 200 ft here (Class D, KNTU)')
  })

  it('no pier: the waterline at the 200 ft working height', () => {
    const w = droneSpot(input({ layout: bare })) as DroneCard
    expect(w.shot).toBe('waterline')
    expect(w.heightFt).toBe(200)
    expect(w.alongDeg).toBeNull()
  })

  it('wind by height: the strongest of the window, the gust carried up, against the limit', () => {
    expect(c.heightFt).toBe(300)
    expect(c.wind.map((r) => r.ft)).toEqual([0, 100, 200, 300])
    expect(c.wind[0]).toEqual({ ft: 0, mps: 4, gustMps: 6, vsLimit: 'under' })
    const at400 = windByHeight(CALM, c.window, 400, 12)
    expect(at400.rows.map((r) => r.ft)).toEqual([0, 100, 200, 300, 400])
    expect(at400.rows[4]).toEqual({ ft: 400, mps: 7, gustMps: 9, vsLimit: 'under' })
  })

  it('airspace from the one read: LAANC needed or not, never clear', () => {
    expect(c.airspace).toEqual({ laanc: 'needed', words: 'LAANC needed: auto approval up to 400 ft here (Class D, KNTU)' })
    expect(airspaceWords(read({ controlled: false, cls: null }), 400)).toEqual({ laanc: 'not-needed', words: 'LAANC not needed: no class airspace in the app’s data here' })
    expect(airspaceWords(read({ ceilingFt: 0 }), 400).laanc).toBe('authorization')
    expect(airspaceWords(read({ ceilingFt: null }), 400).words).toContain('no grid square here')
    expect(airspaceWords(read({ laanc: false }), 400).words).toContain('FAA authorization needed')
    expect(airspaceWords(null, 400).words).toBe('Reading the FAA data in the app…')
    expect(airspaceWords('outside-us', 400).laanc).toBe('unknown')
    for (const r of [read({}), read({ controlled: false }), read({ ceilingFt: 0 }), null, 'outside-us' as const]) expect(airspaceWords(r, 400).words).not.toMatch(/\bclear|\bsafe|\bpermitted|\bcleared|\blegal/i)
  })

  it('battery: the cold trim of the rated minutes, how many for the window', () => {
    expect(c.battery.tempC).toBe(8)
    expect(c.battery.usableMin).toBeLessThan(45)
    expect(c.battery.windowMin).toBe(Math.round((c.window.to.getTime() - c.window.from.getTime()) / 60_000))
    expect(c.battery.batteries).toBe(Math.ceil(c.battery.windowMin / c.battery.usableMin))
  })

  it('the calendar file is the plan builder: two alarms, the spot name, no coordinates', () => {
    const ics = droneIcs(c, 'VB Pier', '2026-12-23', TZ, ['400 ft'], at('12:00'))
    expect(ics).toContain('BEGIN:VCALENDAR')
    expect((ics.match(/BEGIN:VALARM/g) ?? []).length).toBe(2)
    expect(ics).toContain('TRIGGER:PT0M')
    expect(ics).toContain('TRIGGER:PT15M')
    expect(ics).toContain('VB Pier')
    expect(ics).not.toMatch(/36\.8|75\.9/)
    expect(ics).not.toContain('—')
  })
})

describe('the windows', () => {
  it('a sunrise: sunrise to the sun 6° up', () => {
    const m = { kind: 'sunrise' as const, at: ev.sunrise!.getTime(), timeZone: TZ }
    const w = droneWindow(m, bare, SPOT)
    expect('why' in w).toBe(false)
    if ('why' in w) return
    expect(w.from.getTime()).toBe(ev.sunrise!.getTime())
    expect(Math.abs(getSunPosition(w.to, SPOT.lat, SPOT.lon).altitude - 6)).toBeLessThan(0.3)
  })

  it('a sunset with no positions: golden hour to sunset', () => {
    const m = { kind: 'sunset' as const, at: ev.sunset!.getTime(), timeZone: TZ }
    const w = droneWindow(m, bare, SPOT)
    expect(w).toEqual({ from: ev.goldenStarts, to: ev.sunset })
  })

  it('a time typed by hand in daylight: 15 min either side', () => {
    const m = { kind: 'custom' as const, at: at('13:00').getTime(), timeZone: TZ }
    expect(droneWindow(m, bare, SPOT)).toEqual({ from: at('12:45'), to: at('13:15') })
  })
})
