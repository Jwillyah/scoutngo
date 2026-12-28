/*
 * FIND A LINE-UP (PLAN A SHOOT v2, section 5, board PS_Lineup; patch plan2-56).
 *
 * A target (any point; the spot's pier end by default) and a body (the moon
 * or the sun) rising or setting. Over the next 12 months: each time it does,
 * where on the beach to stand so it comes up (or goes down) right behind
 * the target.
 *
 * THE GEOMETRY. Near the target the body's bearing is the same from
 * anywhere (the moon is 380,000 km off, the beach a few hundred metres), so
 * the stand is on the line through the target at the body's bearing, on the
 * far side. From a target out at sea that is the plan's own landfall
 * (src/core/planPositions.ts): the first point out of the map's sea, then on
 * up to the map's sand, never in a building. From a target on land, the
 * nearest point on that line, LAND_TARGET_MIN_M or more off, that is
 * neither sea nor building. A line that reaches no such point has no stand,
 * and is counted, not listed.
 *
 * THE PIER is the map's, not a guess: the spot's pier from the map's own
 * vector tiles (src/core/planGround.ts spotPier; OSM man_made=pier). "Stand
 * about 270 ft south" is how far the stand is from the pier's own line,
 * along the beach.
 *
 * Times and bearings: suncalc through src/core/sun.ts, src/core/moonTimes.ts
 * and src/core/shotMoments.ts dayEvents (the venue's own day). Distances:
 * turf through src/core/geo.ts. The model is never asked.
 */
import { getMoonIllumination } from 'suncalc'
import { compassWord } from './compassWords.ts'
import { shiftDate } from './daySheet.ts'
import { bearingBetween, destinationPoint, distanceMeters, type LatLon } from './geo.ts'
import { localDate } from './moonTimes.ts'
import type { GroundTests, Pier } from './planGround.ts'
import { landfall, REACH_M } from './planPositions.ts'
import { dayEvents } from './shotMoments.ts'
import { bodyPosition, normalizeBearing } from './sun.ts'

export const FT = 0.3048
/** Twelve months of days. */
export const LINEUP_DAYS = 365
/** "Full only": more than this share lit. */
export const FULL_LIT = 0.9
/** "Near sunset": the moonrise within this many minutes of sunset (a moonset, of sunrise). */
export const NEAR_SUN_MIN = 60
/** Nearer the pier's own line than this, the stand is "at the pier base". */
export const AT_BASE_FT = 100
/** A land target: the stand is at least this far from it. */
export const LAND_TARGET_MIN_M = 30
const LAND_STEP_M = 5

export type LineBody = 'moon' | 'sun'
export type LineEvent = 'rise' | 'set'

export interface LineupEvent {
  /** The venue's day, yyyy-mm-dd. */
  date: string
  at: Date
  /** The body's bearing at the event, degrees. */
  azimuth: number
  /** Moon only: share lit, 0 to 1. */
  lit: number | null
  /** What the event is timed against: sunset for a moonrise, sunrise for a moonset; null for the sun itself. */
  sunRef: 'sunset' | 'sunrise' | null
  sunRefAt: Date | null
  /** Minutes the event is after sunRef (negative: before). */
  fromSunMin: number | null
}

export interface EventQuery {
  /** Where the times and bearings are worked out: the target. */
  at: LatLon
  timeZone: string
  body: LineBody
  event: LineEvent
  from: Date
  days?: number
}

/** Every rise (or set) of the body on each of the venue's days from `from`, for `days` days. */
export function lineupEvents(q: EventQuery): LineupEvent[] {
  const out: LineupEvent[] = []
  const first = localDate(q.from, q.timeZone)
  for (let i = 0; i < (q.days ?? LINEUP_DAYS); i += 1) {
    const date = shiftDate(first, i)
    const e = dayEvents(date, q.at.lat, q.at.lon, q.timeZone)
    const at = q.body === 'moon' ? (q.event === 'rise' ? e.moonrise : e.moonset) : q.event === 'rise' ? e.sunrise : e.sunset
    if (at === null || at.getTime() < q.from.getTime()) continue
    const sunRef = q.body === 'sun' ? null : q.event === 'rise' ? 'sunset' : 'sunrise'
    const sunRefAt = sunRef === null ? null : sunRef === 'sunset' ? e.sunset : e.sunrise
    out.push({
      date,
      at,
      azimuth: bodyPosition(q.body, at, q.at.lat, q.at.lon).azimuth,
      lit: q.body === 'moon' ? getMoonIllumination(at).fraction : null,
      sunRef,
      sunRefAt,
      fromSunMin: sunRefAt === null ? null : Math.round((at.getTime() - sunRefAt.getTime()) / 60_000),
    })
  }
  return out
}

export interface LineupFilter {
  /** Moon only: more than FULL_LIT lit. */
  fullOnly: boolean
  /** Moon only: within NEAR_SUN_MIN of sunset (a rise) or sunrise (a set). */
  nearSun: boolean
}
export const DEFAULT_FILTER: LineupFilter = { fullOnly: true, nearSun: true }

export function passes(e: LineupEvent, f: LineupFilter): boolean {
  if (e.lit === null) return true
  if (f.fullOnly && !(e.lit > FULL_LIT)) return false
  if (f.nearSun && (e.fromSunMin === null || Math.abs(e.fromSunMin) > NEAR_SUN_MIN)) return false
  return true
}

export type Stand =
  | {
      kind: 'beach'
      at: LatLon
      /** What the stand was checked against: the map's sand, just up from the mapped sea, or open ground (a land target). */
      ground: 'sand' | 'shore' | 'open'
      /** From the target, metres. */
      fromTargetM: number
      /** Along the beach from the pier's own line (or from the target with no pier), feet; 0 at the line. */
      offsetFt: number
      /** Which way along the beach: "south", "north"; null at the pier base. */
      side: string | null
      words: string
    }
  | { kind: 'none'; reason: string }

/**
 * Where to stand so the body at `azimuth` sits behind `target`: on the line
 * through the target at that bearing, on the far side, on the beach. `pier`
 * measures the stand along the beach from the pier's own line.
 */
export function standFor(target: LatLon, azimuth: number, t: GroundTests, pier: Pier | null): Stand {
  const back = normalizeBearing(azimuth + 180)
  if (t.sea(target)) {
    const fall = landfall(target, back, t)
    if (fall === null) return { kind: 'none', reason: 'The line behind it comes ashore on no open beach: out to sea, or into the town.' }
    return { kind: 'beach', at: fall.at, ground: fall.ground, fromTargetM: distanceMeters(target, fall.at), ...offsetOf(fall.at, target, pier) }
  }
  for (let d = LAND_TARGET_MIN_M; d <= REACH_M; d += LAND_STEP_M) {
    const p = destinationPoint(target, back, d)
    if (!t.sea(p) && !t.building(p)) return { kind: 'beach', at: p, ground: 'open', fromTargetM: d, ...offsetOf(p, target, null) }
  }
  return { kind: 'none', reason: 'No open ground on the line behind it.' }
}

/** How far along the beach from the pier's line, and which way, in words. */
function offsetOf(at: LatLon, target: LatLon, pier: Pier | null): { offsetFt: number; side: string | null; words: string } {
  if (pier === null) {
    const ft = distanceMeters(target, at) / FT
    const side = compassWord(bearingBetween(target, at))
    return { offsetFt: ft, side, words: `Stand ≈ ${roundFt(ft)} ft ${side} of it` }
  }
  const axis = bearingBetween(pier.base, pier.end)
  const r = distanceMeters(pier.base, at)
  const cross = r * Math.sin(((bearingBetween(pier.base, at) - axis) * Math.PI) / 180)
  const ft = Math.abs(cross) / FT
  if (ft < AT_BASE_FT) return { offsetFt: 0, side: null, words: 'Stand at the pier base' }
  const side = compassWord(axis + (cross > 0 ? 90 : -90))
  return { offsetFt: ft, side, words: `Stand ≈ ${roundFt(ft)} ft ${side}` }
}

/** To the nearest 10 ft: the beach is not surveyed finer than that, and the waterline moves with the tide. */
export const roundFt = (ft: number): string => (Math.round(ft / 10) * 10).toLocaleString('en-US')

export interface LineupRow extends LineupEvent {
  stand: Stand & { kind: 'beach' }
}

export interface LineupQuery extends Omit<EventQuery, 'at'> {
  target: LatLon
  pier: Pier | null
  filter: LineupFilter
  ground: GroundTests
}

/**
 * The line-ups: every event that passes the filter, each with its stand.
 * The stand is only worked out for those (the walk is the costly part).
 * `noStand` counts the ones whose line reaches no beach: from the beach the
 * body is never behind the target then.
 */
export function findLineups(q: LineupQuery): { rows: LineupRow[]; noStand: number } {
  const events = lineupEvents({ at: q.target, timeZone: q.timeZone, body: q.body, event: q.event, from: q.from, days: q.days }).filter((e) => passes(e, q.filter))
  const rows: LineupRow[] = []
  let noStand = 0
  for (const e of events) {
    const stand = standFor(q.target, e.azimuth, q.ground, q.pier)
    if (stand.kind === 'none') noStand += 1
    else rows.push({ ...e, stand })
  }
  return { rows, noStand }
}

/** "31 min before sunset", "at sunset", "12 min after sunrise"; null with nothing to time against. */
export function sunWords(e: Pick<LineupEvent, 'fromSunMin' | 'sunRef'>): string | null {
  if (e.fromSunMin === null || e.sunRef === null) return null
  if (e.fromSunMin === 0) return `at ${e.sunRef}`
  return `${Math.abs(e.fromSunMin)} min ${e.fromSunMin < 0 ? 'before' : 'after'} ${e.sunRef}`
}

/** "Wed 23 Dec 2026" for a yyyy-mm-dd: the year said, since the list runs a year on. */
export function lineDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(y, m - 1, d)))
    .replace(/,/g, '')
}
