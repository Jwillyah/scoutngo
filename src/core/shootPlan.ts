/*
 * THE PLAN (PLAN A SHOOT v2; patch plan2-12 lays the foundation, sections 1
 * and 2; sections 3 to 8 build on it). Read this before adding to it.
 *
 *   ShootPlan
 *   ├─ spot       where: a name and a coordinate (never leaves the phone)
 *   ├─ moment     when: ONE instant and the zone it is read in, and why it
 *   │             was picked (kind). Everything else about "when" is derived:
 *   │             the venue's day (momentDate), the chips (src/core/
 *   │             shotMoments.ts momentChips), the map's day, window and
 *   │             time bar (mapHandoff). Nothing stores a second copy.
 *   ├─ kit        NOT a copy. The plan reads the one kit on the phone (the
 *   │             profile and the bag, src/lib/kitSelection.ts; src/core/
 *   │             kitPick.ts). A position names a lens by id.
 *   └─ positions  where to stand (section 3 fills these): a number, a point,
 *                 the lens and focal length, and the light, each computed in
 *                 code. Empty until then, and an empty list is a real state.
 *
 * THE MOMENT IS THE PLAN'S, EVERYWHERE. The 22 Dec test picked Wed 23 on the
 * Day sheet and the map opened on Tue 22 at 11:30 AM: the day picked was a
 * local value of one page and the planner read its own (the wizard's today).
 * Here the moment is one value, picked once (pickMoment), and the map is
 * handed what is derived from it (mapHandoff), never "now". A plan with no
 * moment says so; it never falls back to now.
 *
 * Numbers, bearings and times are code (suncalc through src/core/sun.ts,
 * src/core/moonTimes.ts, src/core/daySheet.ts). The model is never asked.
 */
import type { LatLon } from './geo.ts'
import { localDate } from './moonTimes.ts'
import { zonedTimeToUtc } from './timezone.ts'

export const SHOOT_PLAN_VERSION = 1

/** Why a moment was picked: a suggestion's kind, or a time typed by hand. */
export type MomentKind = 'full-moonrise' | 'full-moonset' | 'sunset' | 'sunrise' | 'golden' | 'custom'

export interface PlanMoment {
  kind: MomentKind
  /** The instant, ms since 1970: the one value every "when" is derived from. */
  at: number
  /** The zone the moment is read in (the spot's). */
  timeZone: string
}

/** How the light falls on the subject from a position (section 3 classifies it in code). */
export type PlanLight = 'front' | 'side' | 'back' | 'silhouette'

export interface PlanPosition {
  id: string
  /** 1, 2, 3: the number on the map and its card. */
  n: number
  at: LatLon
  /** A lens in the kit profile by id, or a drone camera's id; null when none fits. */
  opticId: string | null
  /** The planned focal length, mm (35mm equivalent for a drone camera). */
  focalMm: number | null
  /** Compass bearing the camera points, degrees. */
  aimDeg: number | null
  light: PlanLight | null
}

export interface ShootPlan {
  v: typeof SHOOT_PLAN_VERSION
  spot: { name: string } & LatLon
  moment: PlanMoment | null
  positions: PlanPosition[]
}

export function newPlan(spot: { name: string } & LatLon): ShootPlan {
  return { v: SHOOT_PLAN_VERSION, spot: { name: spot.name, lat: spot.lat, lon: spot.lon }, moment: null, positions: [] }
}

/** The venue's civil day of the moment, yyyy-mm-dd. */
export const momentDate = (m: PlanMoment): string => localDate(new Date(m.at), m.timeZone)

/**
 * A moment picked: it replaces whatever was there, a "now" included. Pure.
 * A new spot is a new plan; the positions belong to the spot they were
 * planned at, so they go when the spot changes.
 */
export function pickMoment(plan: ShootPlan, moment: PlanMoment, spot: { name: string } & LatLon = plan.spot): ShootPlan {
  const sameSpot = spot.lat === plan.spot.lat && spot.lon === plan.spot.lon
  return { ...plan, spot: { name: spot.name, lat: spot.lat, lon: spot.lon }, moment: { ...moment }, positions: sameSpot ? plan.positions : [] }
}

/** The map's window either side of the moment, so the middle of the bar is the moment itself. */
export const HANDOFF_HALF_MS = 60 * 60_000

export interface MapHandoff {
  /** The venue's day, yyyy-mm-dd: the map's date. */
  date: string
  /** The window, HH:MM on the venue's clock. */
  startTime: string
  endTime: string
  /** Where the time bar sits: the moment, ms since 1970. */
  at: number
  /** The same, as a fraction of the window (0 to 1): the bar's thumb. */
  scrub: number
}

const MIN = 60_000
const pad = (n: number) => String(n).padStart(2, '0')
/* clock-audit: data, an <input type="time"> value for the venue's window, not text on screen. */
const hhmm = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`

/**
 * WHAT THE MAP IS HANDED for a moment: its day, a window of an hour either
 * side (clamped to the day), and the time bar on the moment. Null when the
 * zone cannot place the day. The bar's thumb is the moment whether the map
 * reads `at` or the window's middle (a resume, src/lib/backToNow.ts
 * openingScrub, opens a day that is not today at 0.5).
 */
export function mapHandoff(m: PlanMoment): MapHandoff | null {
  const date = momentDate(m)
  const midnight = zonedTimeToUtc(date, '00:00', m.timeZone)
  if (midnight === null) return null
  /* Minutes past the venue's midnight. On a daylight saving day the window's wall times shift by the hour; `scrub` is worked from the real instants, so the thumb is still the moment. */
  const minuteOf = (t: number) => Math.round((t - midnight.getTime()) / MIN)
  const at = Math.floor(m.at / MIN) * MIN
  const from = Math.max(0, minuteOf(at - HANDOFF_HALF_MS))
  const to = Math.min(23 * 60 + 59, minuteOf(at + HANDOFF_HALF_MS))
  const startTime = hhmm(from)
  const endTime = hhmm(to)
  const s = zonedTimeToUtc(date, startTime, m.timeZone)
  const e = zonedTimeToUtc(date, endTime, m.timeZone)
  if (s === null || e === null) return null
  const span = Math.max(MIN, e.getTime() - s.getTime())
  return { date, startTime, endTime, at, scrub: (at - s.getTime()) / span }
}

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const KINDS: readonly MomentKind[] = ['full-moonrise', 'full-moonset', 'sunset', 'sunrise', 'golden', 'custom']

/** A stored plan back, or null; anything malformed is dropped, never patched up. */
export function revivePlan(raw: unknown): ShootPlan | null {
  if (typeof raw !== 'object' || raw === null) return null
  const p = raw as Partial<ShootPlan>
  if (p.v !== SHOOT_PLAN_VERSION || typeof p.spot !== 'object' || p.spot === null) return null
  const { name, lat, lon } = p.spot
  if (typeof name !== 'string' || !isNum(lat) || !isNum(lon)) return null
  const m = p.moment as Partial<PlanMoment> | null | undefined
  const moment = m != null && isNum(m.at) && typeof m.timeZone === 'string' && KINDS.includes(m.kind as MomentKind) ? { kind: m.kind as MomentKind, at: m.at, timeZone: m.timeZone } : null
  const positions = Array.isArray(p.positions)
    ? p.positions.filter((x): x is PlanPosition => typeof x === 'object' && x !== null && typeof x.id === 'string' && isNum(x.n) && typeof x.at === 'object' && x.at !== null && isNum(x.at.lat) && isNum(x.at.lon))
    : []
  return { v: SHOOT_PLAN_VERSION, spot: { name, lat, lon }, moment, positions }
}

/**
 * The plan's moment for the map at this venue and day, or null. The map
 * shows the moment's chips only while it is on the moment's spot and day: a
 * venue moved or a day changed by hand is no longer this plan's moment, and
 * nothing has to remember to clear it.
 */
export function momentOnMap(plan: ShootPlan | null, at: LatLon | null, date: string): PlanMoment | null {
  if (plan === null || plan.moment === null || at === null) return null
  const near = Math.abs(plan.spot.lat - at.lat) < 1e-5 && Math.abs(plan.spot.lon - at.lon) < 1e-5
  return near && momentDate(plan.moment) === date ? plan.moment : null
}
