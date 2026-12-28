/*
 * THE DRONE SPOT (PLAN A SHOOT v2, 7, board PS_Drone; patch plan2-78). One
 * extra card on the plan when the kit has a drone and the wind allows it:
 * the shot, the window, the height, the frame on the ground, the wind by
 * height against the drone's limit, the airspace, the TFR check and the
 * battery for the window. Code only; the model is never asked.
 *
 *   the shot     a top-down: the pier's shadow when the map has a pier, the
 *                waterline's long shadows without one. A top-down needs the
 *                sun up: with it down for the whole window there is no card,
 *                and the plan says why.
 *   the window   evening (a moonrise, a sunset, golden hour, a time after
 *                noon): golden hour, the sun from 6° up to sunset, landed
 *                LAND_BEFORE_MIN before position 1's best time when that
 *                falls inside it and leaves MIN_FLIGHT_MIN to fly. Morning
 *                (a sunrise, a moonset, a time before noon): sunrise to the
 *                sun 6° up. A time typed by hand with the sun up: that time,
 *                CUSTOM_HALF_MIN either side.
 *   the height   the lowest 50 ft step whose frame's long side spans the
 *                pier and PIER_MARGIN more; 200 ft (src/core/air.ts
 *                DEFAULT_ALTITUDE_FEET, "a working height, not a
 *                recommendation") with no pier; never over 400 ft, and never
 *                over the facility map's ceiling where it lists LAANC auto
 *                approval, so the height asked for is one the fast route
 *                covers. A height, never a statement that it may be flown.
 *   the frame    straight down from that height, the widest camera's 35mm
 *                equivalent on its 4:3 photo frame (src/core/droneFootprint.ts
 *                frameAngles, src/core/footprint.ts footprintSize).
 *   the wind     the forecast's 10 m and 120 m, between them on a log of the
 *                height (src/core/droneHeight.ts windAtRow), the strongest of
 *                the window every 15 minutes; the gust carried up as the
 *                Drone page carries it (src/core/droneNow.ts gustAloft).
 *   grounded     the strongest gust at the planned height over the window is
 *                over the drone's published limit (at the limit is not over
 *                it, as the Drone tile): no card, and the plan's header chip
 *                says so (src/core/planSteps.ts conditionChip). With no wind
 *                aloft in the forecast the 10 m gust is the floor it is
 *                compared on. No limit recorded: nothing is said about flying.
 *   airspace     the one read the Drone page and the home's tile make
 *                (src/core/droneAirRead.ts), in words: whether LAANC is
 *                needed. Never that the air is clear.
 *   battery      the rated minutes trimmed for the cold (src/core/droneNow.ts
 *                coldMinutes, the Preflight's row), against the window.
 */
import { clampAltitudeFeet, DEFAULT_ALTITUDE_FEET, MAX_ALTITUDE_FEET } from './air.ts'
import type { AirspaceRead } from './droneAirRead.ts'
import { windAtRow } from './droneHeight.ts'
import { AIR_3S_PHOTO_ASPECT, frameAngles } from './droneFootprint.ts'
import { coldMinutes, gustAloft } from './droneNow.ts'
import { compassPoint } from './field.ts'
import { footprintSize } from './footprint.ts'
import { bearingBetween } from './geo.ts'
import type { DroneCamera } from './kit.ts'
import type { ShootLayout } from './planPositions.ts'
import { icsCalendar, type DroneGrounded, type PlanWx } from './planSteps.ts'
import type { PlanMoment } from './shootPlan.ts'
import { getSunPosition } from './sun.ts'
import { formatShortClock } from './timezone.ts'
import { OUTSIDE_US_SHORT } from './usOnly.ts'
import { saneAloft } from './windProfile.ts'
import type { LatLon } from './geo.ts'

const MIN = 60_000
/** Landed this long before position 1's best time, to be at it. */
export const LAND_BEFORE_MIN = 10
/** Less than this in the air is not a drone window. */
export const MIN_FLIGHT_MIN = 10
/** A time typed by hand: this long either side of it. */
export const CUSTOM_HALF_MIN = 15
/** The calendar event starts this long before the window, for the preflight. */
export const PREFLIGHT_MIN = 15
/** The sun's height at golden hour's edge, degrees. */
export const GOLDEN_SUN_DEG = 6
/** The frame's long side spans the pier and this much more. */
export const PIER_MARGIN = 0.2
/** Heights are planned in steps of this many feet. */
export const HEIGHT_STEP_FT = 50
/** The rows of the wind by height, feet (the Drone page's grid). */
export const WIND_ROWS_FT = [0, 100, 200, 300, 400] as const

export interface SpotDrone {
  name: string
  /** The maker's published limit, m/s; null when none is recorded. */
  maxWindMps: number | null
  cameras: readonly DroneCamera[]
}

export interface DroneSpotInput {
  layout: ShootLayout
  moment: PlanMoment
  spot: LatLon
  /** The packed drone; null: no drone in the kit. */
  drone: SpotDrone | null
  wx: PlanWx | null
  /** The airspace read at the spot (src/lib/useAirspaceRead.ts); null while it is read. */
  air: AirspaceRead | 'outside-us' | null
  /** The battery's rated minutes (the Preflight's, src/lib/preflight/usePreflight.ts keptFlightMinutes). */
  ratedMin: number
}

export interface WindRow {
  ft: number
  /** The strongest wind at this height over the window, m/s; null where the forecast did not say. */
  mps: number | null
  gustMps: number | null
  /** Against the limit: under it, at it, over it; 'unknown' with no number or no limit. */
  vsLimit: 'under' | 'at' | 'over' | 'unknown'
}

export type DroneShot = 'pier-shadow' | 'waterline'

export interface DroneCard {
  kind: 'card'
  droneName: string
  shot: DroneShot
  /** "Top-down of the pier's shadow". */
  shotWords: string
  window: { from: Date; to: Date }
  heightFt: number
  /** Why this height, in words. */
  heightWhy: string
  camera: { name: string; equiv35: number }
  /** The frame on the ground straight down, metres: the long side and the short. */
  frame: { longM: number; shortM: number }
  /** The frame's long side along the pier, degrees; null with no pier. */
  alongDeg: number | null
  /** The shadows at the window's middle: where they fall, and how many times their height they are long. */
  shadow: { towardDeg: number; ratio: number } | null
  limitMps: number | null
  wind: WindRow[]
  /** The strongest gust at the planned height over the window; null where the forecast did not say. */
  gustAtHeightMps: number | null
  airspace: { laanc: 'needed' | 'not-needed' | 'authorization' | 'unknown'; words: string }
  battery: { usableMin: number; ratedMin: number; tempC: number | null; windowMin: number; batteries: number }
}

export type DroneSpot =
  /** No drone in the kit: no card, and nothing said. */
  | { kind: 'no-drone' }
  /** Gusts over the limit: no card; the header chip says why. */
  | ({ kind: 'grounded' } & DroneGrounded)
  /** No window for the shot (the sun down for it, or no sunrise or sunset that day): no card, one line saying why. */
  | { kind: 'none'; why: string }
  | DroneCard

const sunAlt = (t: Date, p: LatLon) => getSunPosition(t, p.lat, p.lon).altitude

/** The first minute from `from` (up to `spanMin` on) the sun is at or over `deg`; null if it is not. */
function sunReaches(from: Date, deg: number, p: LatLon, spanMin: number, rising: boolean): Date | null {
  for (let i = 0; i <= spanMin; i += 1) {
    const t = new Date(from.getTime() + i * MIN)
    const a = sunAlt(t, p)
    if (rising ? a >= deg : a <= deg) return t
  }
  return null
}

const isEvening = (m: PlanMoment, l: ShootLayout): boolean => {
  if (m.kind === 'full-moonrise' || m.kind === 'sunset' || m.kind === 'golden') return true
  if (m.kind === 'full-moonset' || m.kind === 'sunrise') return false
  const noon = l.events.sunrise !== null && l.events.sunset !== null ? (l.events.sunrise.getTime() + l.events.sunset.getTime()) / 2 : null
  return noon !== null && m.at >= noon
}

/** The drone's window, or why there is none. */
export function droneWindow(m: PlanMoment, l: ShootLayout, p: LatLon): { from: Date; to: Date } | { why: string } {
  const ev = l.events
  if (m.kind === 'custom') {
    const from = new Date(m.at - CUSTOM_HALF_MIN * MIN)
    const to = new Date(m.at + CUSTOM_HALF_MIN * MIN)
    if (sunAlt(from, p) <= 0 && sunAlt(to, p) <= 0) return { why: 'No drone spot: the sun is down at your time, and a top-down needs its shadows.' }
    return { from, to }
  }
  if (isEvening(m, l)) {
    if (ev.sunset === null) return { why: 'No drone spot: the sun does not set here that day.' }
    const from = ev.goldenStarts ?? new Date(ev.sunset.getTime() - 40 * MIN)
    let to = ev.sunset
    const first = l.spots[0]?.bestAt ?? null
    if (first !== null && first.getTime() < to.getTime()) {
      const land = first.getTime() - LAND_BEFORE_MIN * MIN
      if (land - from.getTime() >= MIN_FLIGHT_MIN * MIN) to = new Date(land)
    }
    return { from, to }
  }
  if (ev.sunrise === null) return { why: 'No drone spot: the sun does not rise here that day.' }
  const to = sunReaches(ev.sunrise, GOLDEN_SUN_DEG, p, 180, true) ?? new Date(ev.sunrise.getTime() + 40 * MIN)
  return { from: ev.sunrise, to }
}

/** The height for the frame's long side to span `spanM`, in HEIGHT_STEP_FT steps, at most `capFt`. */
export function heightFor(spanM: number, hFOV: number, capFt: number): number {
  const needM = spanM / (2 * Math.tan(((hFOV / 2) * Math.PI) / 180))
  const needFt = Math.ceil(needM / 0.3048 / HEIGHT_STEP_FT) * HEIGHT_STEP_FT
  return Math.max(HEIGHT_STEP_FT, Math.min(capFt, needFt))
}

/** The ceiling the fast route covers here: the grid's, where it lists LAANC auto approval and is under 400 ft; else null. */
const autoCeiling = (air: DroneSpotInput['air']): number | null => (air !== null && air !== 'outside-us' && air.controlled && air.laanc && air.ceilingFt !== null && air.ceilingFt > 0 && air.ceilingFt < MAX_ALTITUDE_FEET ? air.ceilingFt : null)

/** The airspace in words, from the one read. Never "clear": what the app's data says, and what it did not read. */
export function airspaceWords(air: DroneSpotInput['air'], heightFt: number): DroneCard['airspace'] {
  if (air === null) return { laanc: 'unknown', words: 'Reading the FAA data in the app…' }
  if (air === 'outside-us') return { laanc: 'unknown', words: `Airspace: ${OUTSIDE_US_SHORT['faa-airspace']} · check your local aviation authority` }
  const where = [air.cls === null ? null : `Class ${air.cls}`, air.icao].filter((x) => x !== null).join(', ')
  if (!air.controlled) return { laanc: 'not-needed', words: 'LAANC not needed: no class airspace in the app’s data here' }
  if (air.ceilingFt === 0) return { laanc: 'authorization', words: `FAA authorization needed: 0 ft grid, no auto approval${where === '' ? '' : ` (${where})`}` }
  if (air.ceilingFt === null) return { laanc: 'authorization', words: `FAA authorization needed: no grid square here${where === '' ? '' : ` (${where})`}` }
  if (!air.laanc) return { laanc: 'authorization', words: `FAA authorization needed: no LAANC auto approval at this facility${where === '' ? '' : ` (${where})`}` }
  const fits = heightFt <= air.ceilingFt
  return { laanc: 'needed', words: `LAANC needed: auto approval up to ${air.ceilingFt} ft here${fits ? '' : `, ${heightFt} ft is over it`}${where === '' ? '' : ` (${where})`}` }
}

const vs = (mps: number | null, limit: number | null): WindRow['vsLimit'] => {
  if (mps === null || limit === null || limit <= 0) return 'unknown'
  return mps > limit ? 'over' : mps === limit ? 'at' : 'under'
}

/** The wind at each height over the window: the strongest, every 15 minutes. */
export function windByHeight(wx: PlanWx | null, w: { from: Date; to: Date }, heightFt: number, limitMps: number | null): { rows: WindRow[]; gustAtHeight: number | null; gust10: number | null } {
  const heights = [...new Set<number>([...WIND_ROWS_FT.filter((ft) => ft < heightFt), heightFt])].sort((a, b) => a - b)
  const most = new Map<number, { mps: number | null; gust: number | null }>(heights.map((ft) => [ft, { mps: null, gust: null }]))
  let gust10: number | null = null
  const up = (a: number | null, b: number | null) => (b === null ? a : a === null || b > a ? b : a)
  for (let t = w.from.getTime(); t <= w.to.getTime(); t += 15 * MIN) {
    const at = new Date(t)
    const m10 = wx?.('wind_speed_10m', at) ?? null
    const g10 = wx?.('wind_gusts_10m', at) ?? null
    const m120 = saneAloft(m10, wx?.('wind_speed_120m', at) ?? null)?.mps ?? null
    gust10 = up(gust10, g10)
    for (const ft of heights) {
      const mps = windAtRow(ft, m10, m120)
      const gust = ft === 0 ? g10 : gustAloft(m10, g10, mps)
      const cur = most.get(ft) as { mps: number | null; gust: number | null }
      most.set(ft, { mps: up(cur.mps, mps), gust: up(cur.gust, gust) })
    }
  }
  const rows = heights.map((ft) => {
    const v = most.get(ft) as { mps: number | null; gust: number | null }
    return { ft, mps: v.mps, gustMps: v.gust, vsLimit: vs(v.gust ?? v.mps, limitMps) }
  })
  return { rows, gustAtHeight: most.get(heightFt)?.gust ?? null, gust10 }
}

export function droneSpot(i: DroneSpotInput): DroneSpot {
  if (i.drone === null) return { kind: 'no-drone' }
  const d = i.drone
  const cam = [...d.cameras].sort((a, b) => a.equiv35 - b.equiv35)[0]
  const limit = d.maxWindMps !== null && d.maxWindMps > 0 ? d.maxWindMps : null
  const win = droneWindow(i.moment, i.layout, i.spot)
  /* Gusts over the limit ground the drone whatever the window: with none, the plan's own window is what the chip reads. */
  const wFor = 'why' in win ? i.layout.window : win
  const pier = i.layout.target?.pier ?? null
  const angles = cam === undefined ? null : frameAngles(cam.equiv35, AIR_3S_PHOTO_ASPECT)
  const cap = autoCeiling(i.air) ?? MAX_ALTITUDE_FEET
  const heightFt = clampAltitudeFeet(angles !== null && pier !== null ? heightFor(pier.lengthM * (1 + PIER_MARGIN), angles.hFOV, cap) : Math.min(cap, DEFAULT_ALTITUDE_FEET))
  const wind = windByHeight(i.wx, wFor, heightFt, limit)
  const gustAt = wind.gustAtHeight ?? wind.gust10
  if (limit !== null && gustAt !== null && gustAt > limit) {
    return { kind: 'grounded', gustMps: gustAt, limitMps: limit, heightFt: wind.gustAtHeight === null ? null : heightFt, droneName: d.name }
  }
  if ('why' in win) return { kind: 'none', why: win.why }
  if (cam === undefined || angles === null) return { kind: 'none', why: `No drone spot: the ${d.name} has no camera in the kit.` }
  const size = footprintSize(heightFt, angles.hFOV, angles.vFOV)
  const mid = new Date((win.from.getTime() + win.to.getTime()) / 2)
  const sun = getSunPosition(mid, i.spot.lat, i.spot.lon)
  const shadow = sun.altitude > 0.5 ? { towardDeg: (sun.azimuth + 180) % 360, ratio: 1 / Math.tan((sun.altitude * Math.PI) / 180) } : null
  const windowMin = Math.round((win.to.getTime() - win.from.getTime()) / MIN)
  const tempC = i.wx?.('temperature_2m', win.from) ?? null
  const usableMin = coldMinutes(i.ratedMin, tempC)
  const heightWhy = pier !== null ? (heightFt >= cap ? (cap < MAX_ALTITUDE_FEET ? `the grid’s ceiling here; the frame spans what it can of the pier` : `the Part 107 top; the frame spans what it can of the pier`) : `the frame's long side spans the pier with room either side`) : 'a working height for the waterline, not a recommendation'
  return {
    kind: 'card',
    droneName: d.name,
    shot: pier !== null ? 'pier-shadow' : 'waterline',
    shotWords: pier !== null ? 'Top-down of the pier’s shadow' : 'Top-down of the waterline’s long shadows',
    window: win,
    heightFt,
    heightWhy,
    camera: { name: cam.name, equiv35: cam.equiv35 },
    frame: { longM: size.widthMeters, shortM: size.heightMeters },
    alongDeg: pier === null ? null : bearingBetween(pier.base, pier.end),
    shadow,
    limitMps: limit,
    wind: wind.rows,
    gustAtHeightMps: wind.gustAtHeight,
    airspace: airspaceWords(i.air, heightFt),
    battery: { usableMin, ratedMin: i.ratedMin, tempC, windowMin, batteries: usableMin <= 0 ? 0 : Math.max(1, Math.ceil(windowMin / usableMin)) },
  }
}

/** "4:12–4:25p", one meridiem when both share it. */
export function spanWords(w: { from: Date; to: Date }, timeZone: string): string {
  const a = formatShortClock(w.from, timeZone)
  const b = formatShortClock(w.to, timeZone)
  const tail = (s: string) => (/[ap]$/.test(s) ? s.slice(-1) : '')
  return tail(a) !== '' && tail(a) === tail(b) ? `${a.slice(0, -1)}–${b}` : `${a}–${b}`
}

/** "the shadows fall ENE, 9 times their height". */
export function shadowWords(s: DroneCard['shadow']): string | null {
  if (s === null) return null
  return `the shadows fall ${compassPoint(s.towardDeg)}, ${s.ratio >= 10 ? Math.round(s.ratio) : Math.round(s.ratio * 10) / 10} times their height`
}

/**
 * THE DRONE WINDOW AS A CALENDAR FILE, the plan's own builder
 * (src/core/planSteps.ts icsCalendar): from PREFLIGHT_MIN before the window
 * to its end, an alarm at the preflight and one at the window. The spot's
 * name only, no coordinates.
 */
export function droneIcs(c: DroneCard, spotName: string, date: string, timeZone: string, lines: readonly string[], stamp: Date): string {
  const start = new Date(c.window.from.getTime() - PREFLIGHT_MIN * MIN)
  return icsCalendar({
    uid: `scoutngo-drone-${date}`,
    stamp,
    start,
    end: c.window.to,
    summary: `Drone: ${c.shotWords} · ${spotName}`,
    notes: [`${spanWords(c.window, timeZone)} at ${c.heightFt} ft, ${c.droneName}.`, ...lines, '', 'Check the airspace, TFRs and NOTAMs before you fly; the app does not authorize a flight.'].join('\n'),
    alarms: [
      { afterStartMin: 0, words: `Drone: preflight, ${PREFLIGHT_MIN} min to the window` },
      { afterStartMin: PREFLIGHT_MIN, words: `Drone: the window opens, ${c.shotWords.toLowerCase()}` },
    ],
  })
}

export const droneIcsFilename = (date: string) => `scoutngo-drone-${date}.ics`
