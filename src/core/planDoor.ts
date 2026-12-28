/*
 * THE PLAN'S OTHER DOORS, INTO THE NEW FLOW (PLAN A SHOOT v2, 8; patch
 * plan2-78). Drone › Preflight's "Plan a shoot ›" and Sky › Night's "Plan ›"
 * opened the old setup wizard on today (sections 1 and 2 left them there),
 * and Sky Night's moment card dropped its own date: "Plan ›" on Wed 23's
 * moonrise opened a wizard set to now. Now both open Pick the shot
 * (src/components/PickShotPage.tsx) on the door's own day, and Sky Night's
 * moment is the plan's moment already picked, so "Plan this ›" is one tap.
 *
 * Which way the moon is going at the card's time is worked out (suncalc,
 * src/core/sun.ts bodyPosition): climbing is a moonrise, sinking a moonset.
 * The card's own time is the moment; nothing is "now".
 */
import { localDate } from './moonTimes.ts'
import type { PlanMoment } from './shootPlan.ts'
import { bodyPosition } from './sun.ts'

export type PlanDoorFrom = 'day-sheet' | 'drone-preflight' | 'sky-night'

export interface PlanDoorPick {
  /** The day Pick the shot opens on (its moments lead, Other time starts there). */
  focusDate: string
  /** The moment already picked, or null to pick one. */
  picked: PlanMoment | null
}

const LOOK_MS = 10 * 60_000

/** Drone › Preflight: the day the page was showing (today, or tomorrow once today's light is done). */
export function droneDoor(day: string): PlanDoorPick {
  return { focusDate: day, picked: null }
}

/** Sky › Night's moment card: its day, and its moonrise or moonset as the plan's moment. */
export function skyNightDoor(at: Date, spot: { lat: number; lon: number }, timeZone: string): PlanDoorPick {
  const now = bodyPosition('moon', at, spot.lat, spot.lon).altitude
  const later = bodyPosition('moon', new Date(at.getTime() + LOOK_MS), spot.lat, spot.lon).altitude
  return { focusDate: localDate(at, timeZone), picked: { kind: later >= now ? 'full-moonrise' : 'full-moonset', at: at.getTime(), timeZone } }
}
