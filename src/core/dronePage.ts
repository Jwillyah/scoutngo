/*
 * THE DRONE PAGE'S ARITHMETIC (Batch Flow, Section 5; board D_Drone).
 *
 *   the air    the wind at the ground, 100, 200, 300 and 400 ft (between the
 *              forecast's 10 m and 120 m on a log of the height,
 *              src/core/homeCards.ts windAtFeet), each coloured by its share
 *              of the drone's limit: calm under CALM_SHARE, near under the
 *              limit, over at or past it
 *   the best   the next 18 hours as one bar: dark (the sun under -6°),
 *   time       twilight (-6° to 0°), golden (0° to +6°), the calm window
 *              (daylight, the wind at the planned height under CALM_SHARE
 *              of the limit), day; the first that applies, in that order
 *
 * Facts, never "safe" (rule 28): "calm" is a number under a share of the
 * drone's own limit, said with the limit.
 */
import { windAtFeet } from './homeCards.ts'

/** Calm: the wind at the planned height under this share of the drone's limit. */
export const CALM_SHARE = 0.6
/** The height the page plans for, feet, until the pilot sets one in Preflight. */
export const PLANNED_FT = 150
export const AIR_ROWS_FT = [400, 300, 200, 100, 0] as const

export type AirRole = 'calm' | 'near' | 'over' | 'unknown'

export function airRole(mps: number | null, limitMps: number | null): AirRole {
  if (mps === null) return 'unknown'
  if (limitMps === null) return 'calm'
  const share = mps / limitMps
  return share < CALM_SHARE ? 'calm' : share < 1 ? 'near' : 'over'
}

export interface AirRow {
  ft: number
  mps: number | null
  role: AirRole
  /** 0 to 1: the arrow's length, by speed against the strongest row (or the limit). */
  length: number
}

/** The air column, 400 ft at the top. */
export function airColumn(mps10: number | null, mps120: number | null, limitMps: number | null): AirRow[] {
  const speeds = AIR_ROWS_FT.map((ft) => (ft === 0 ? mps10 : ft === 400 ? mps120 : windAtFeet(mps10, mps120, ft)))
  const top = Math.max(limitMps ?? 0, ...speeds.map((v) => v ?? 0), 1)
  return AIR_ROWS_FT.map((ft, i) => ({ ft, mps: speeds[i], role: airRole(speeds[i], limitMps), length: speeds[i] === null ? 0 : Math.max(0.2, (speeds[i] as number) / top) }))
}

export type FlyBand = 'dark' | 'twilight' | 'golden' | 'calm' | 'day'

export interface FlySegment {
  band: FlyBand
  from: Date
  to: Date
}

/** The next `hours` as bands, every `stepMin` minutes, merged. `windAt` is the wind at the planned height, m/s. */
export function bestTimeBar(now: Date, hours: number, sunAlt: (t: Date) => number, windAt: (t: Date) => number | null, limitMps: number | null, stepMin = 15): FlySegment[] {
  const out: FlySegment[] = []
  const t0 = now.getTime()
  for (let m = 0; m < hours * 60; m += stepMin) {
    const t = new Date(t0 + m * 60_000)
    const alt = sunAlt(t)
    const w = windAt(t)
    const band: FlyBand = alt < -6 ? 'dark' : alt < 0 ? 'twilight' : alt < 6 ? 'golden' : limitMps !== null && w !== null && w < CALM_SHARE * limitMps ? 'calm' : 'day'
    const last = out[out.length - 1]
    const to = new Date(t.getTime() + stepMin * 60_000)
    if (last !== undefined && last.band === band) last.to = to
    else out.push({ band, from: t, to })
  }
  return out
}

/** The first calm window ahead, or null. */
export const calmWindow = (segs: readonly FlySegment[]): FlySegment | null => segs.find((s) => s.band === 'calm') ?? null

/* ----------------------------------------------- the drawing (Batch Polish 2, Section 5; board D_Drone) */

/** One wind streak in the air picture: a slight lift along its length, the head where the wind goes. */
export function arrowPath(x0: number, len: number, east: boolean): string {
  return east ? `M${x0} 2 q${len / 2} -5 ${len} -2 m-7 -4 l7 4 l-6 5` : `M${x0 + len} 2 q-${len / 2} -5 -${len} -2 m7 -4 l-7 4 l6 5`
}

/** The night sky's stars (decoration, the same every night) once the sun is past civil dusk. */
export const starsOut = (sunAltitudeDeg: number): boolean => sunAltitudeDeg < -6
export const NIGHT_STARS: readonly [number, number, number][] = [
  [14, 12, 0.8], [52, 30, 0.6], [88, 9, 0.9], [121, 41, 0.6], [160, 18, 0.7], [197, 35, 0.6], [232, 8, 0.9], [271, 27, 0.7],
  [31, 58, 0.6], [104, 70, 0.5], [176, 61, 0.6], [248, 74, 0.5], [289, 52, 0.6], [69, 96, 0.5], [214, 104, 0.5], [143, 118, 0.4],
]

/* ------------------------------------------- the tabs (Batch SIMPLE-1, Section 1) */

/** The Drone page's tabs: Preflight · Wind · Airspace (and Plan, behind src/config/flags.ts DRONE_PLAN_TAB). */
export type DroneTab = 'wind' | 'airspace' | 'preflight' | 'plan'
/** What a caller may still ask for: the old ids are mapped, so none of them breaks. */
export type DroneTabAsked = DroneTab | 'now' | 'height'

/** The tab a request lands on: Preflight unless a caller asks for another (Batch SIMPLE-2, Section 4: the page opens on its "should I go?" tab); now and height are Wind; plan is Plan only while its flag is on, else Preflight. */
export function droneTabFor(asked: DroneTabAsked | undefined, planOn: boolean): DroneTab {
  switch (asked) {
    case 'airspace':
      return 'airspace'
    case 'wind':
    case 'now':
    case 'height':
      return 'wind'
    case 'plan':
      return planOn ? 'plan' : 'preflight'
    default:
      return 'preflight'
  }
}

/** The tabs in order, with their words. */
export function droneTabs(planOn: boolean): readonly { id: DroneTab; label: string }[] {
  return [
    { id: 'preflight', label: 'Preflight' },
    { id: 'wind', label: 'Wind' },
    { id: 'airspace', label: 'Airspace' },
    ...(planOn ? [{ id: 'plan' as const, label: 'Plan' }] : []),
  ]
}

/**
 * FLY'S DOOR ON PREFLIGHT (SIMPLE-5 addendum 3, D2: "a Test flight button on
 * Drone › Preflight, the existing Fly view, not a new feature"). Shown on
 * every phone; whether Fly opens is the guards' call at the tap (Labs, the
 * memory guard of src/core/threeDGuard.ts, WebGL 2), so an iPhone sees the
 * button and gets "3D needs more memory than this phone allows" rather than
 * a reload. `labsOnly` (src/config/flags.ts DRONE_FLY_LABS_ONLY) brings back
 * the old door: "Plan the flight", only while Labs is on.
 */
export function flyDoor(labs3D: boolean, labsOnly: boolean): { label: string; note: string } | null {
  if (labsOnly) return labs3D ? { label: 'Plan the flight', note: 'in 3D · Labs, off in Settings' } : null
  return { label: 'Test flight', note: labs3D ? 'in 3D · testing' : 'in 3D · off on this phone · Settings › Labs' }
}
