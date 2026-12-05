/*
 * THE DRONE PAGE'S PREFLIGHT, AS ARITHMETIC (Batch SIMPLE-1, Section 1).
 *
 * A checklist: eight rows, each green or amber with one line. Every fact is the
 * code's from somewhere else (the airspace read, the wind at 400 ft, the cold
 * trim, the sun, the TFR fetch, the FRIA layer, NOAA's Kp); this file only
 * says which colour each one is.
 *
 *   green   the fact was read and sits under its line
 *   amber   the fact is over its line, needs something of the pilot, or WAS
 *           NOT READ. Amber is the default: an unknown is never green, and no
 *           row, in any wording, says an area is clear (docs/ux-rules.md 12).
 *
 * Green says "nothing to do about this row", never "go".
 */
import type { AirspaceRead } from './droneAirRead.ts'
import { coldMinutes, coldTrim, limitRole } from './droneNow.ts'
import { earliestStart, ROUTE_LABEL } from './laanc.ts'
import { tfrLine, type TfrRead } from './tfrLine.ts'
import { OUTSIDE_US_SHORT } from './usOnly.ts'

export type PreflightTone = 'green' | 'amber'
export type PreflightKey = 'airspace' | 'laanc' | 'special' | 'wind' | 'gusts' | 'battery' | 'sunset' | 'tfr' | 'remoteid' | 'kp'

export interface PreflightRow {
  key: PreflightKey
  label: string
  tone: PreflightTone
  line: string
}

/*
 * Batch SIMPLE-4, Section 1.3: the baked airspace is a chunk of the app that
 * did not load (or not within AIR_WAIT_MS); the row says so, and a tap on it
 * (it opens the Airspace tab) asks again. Amber: an unread row is never green.
 */
export const AIR_WAIT_MS = 10_000
export const AIR_FAILED = "Couldn't read the FAA data in the app · tap to try again"

/** Under this long to sunset, the row is amber: the light is what is left to plan. */
export const SUNSET_SOON_MIN = 60
/** NOAA's own line: a K index of 4 is active and 5 and over is a geomagnetic storm; either can degrade GPS. */
export const KP_AMBER_FROM = 4

export interface PreflightInput {
  /** The page's one airspace read, or null while it is being read. */
  air: AirspaceRead | null
  /** Restricted or prohibited areas and park land over the point (src/core/airspaceCard.ts), or null while unread. */
  marked: number | null
  /** Batch SIMPLE-4, Section 1.3: the baked data did not load, or did not in AIR_WAIT_MS. Never an endless "Still reading". */
  airFailed?: boolean
  mps400: number | null
  gust400: number | null
  limitMps: number | null
  /** m/s in the pilot's unit with the unit: "14 kt". */
  speed: (mps: number) => string
  ratedMin: number
  tempC: number | null
  /** "47°F". */
  temp: (c: number | null) => string
  now: Date
  sunset: Date | null
  /** Civil dusk: the sun 6° under. */
  dusk: Date | null
  clock: (d: Date) => string
  tfr: TfrRead
  timeZone: string
  /** In a FAA-Recognized Identification Area, or 'unknown' before that layer arrives. */
  fria: boolean | 'unknown'
  /** Batch SIMPLE-5, addendum B1: the point is outside the US, where no FAA layer answers (src/core/usOnly.ts). */
  outsideUs?: boolean
  /** A day and a clock in the venue's zone ("Dec 8, 2:00 PM": src/core/timezone.ts formatDayTime, built on formatClock). */
  dayClock?: (d: Date) => string
  /** The K index, or null when this phone has none. */
  kp: number | null
  kpWord: (kp: number) => string
}

const row = (key: PreflightKey, label: string, tone: PreflightTone, line: string): PreflightRow => ({ key, label, tone, line })

export function preflightRows(i: PreflightInput): PreflightRow[] {
  const out: PreflightRow[] = []

  /*
   * THE FAA'S LAYERS, ONE ROW EACH (Batch SIMPLE-5, Section 3): the class and
   * the grid ceiling, the LAANC route with the earliest a flight on it could
   * start, special use (restricted, prohibited, parks, refuges); TFRs below.
   * Only a read point with nothing on it is green.
   */
  const reading = i.airFailed === true ? AIR_FAILED : 'Still reading the FAA data in the app'
  if (i.outsideUs === true) {
    const us = `Airspace: ${OUTSIDE_US_SHORT['faa-airspace']} · check your local aviation authority`
    out.push(row('airspace', 'Airspace', 'amber', us))
  } else if (i.air === null) {
    out.push(row('airspace', 'Airspace', 'amber', reading))
    out.push(row('laanc', 'LAANC', 'amber', reading))
  } else {
    const grid = i.air.ceilingFt === null ? 'no grid square here' : `${i.air.ceilingFt} ft grid${i.air.icao === null ? '' : ` · ${i.air.icao}`}`
    if (i.air.controlled) out.push(row('airspace', 'Airspace', 'amber', `${i.air.cls === null ? 'Controlled' : `Class ${i.air.cls}`} · ${grid}`))
    else out.push(row('airspace', 'Airspace', 'green', i.air.ceilingFt === null ? 'No class airspace in the app’s data here' : `No class airspace in the app’s data · ${grid}`))
    if (i.air.controlled) {
      const p = i.air.path
      const at = earliestStart(p.route, i.now)
      const when = at === null ? null : p.route === 'auto-approval' ? 'earliest now' : `earliest ${i.dayClock === undefined ? i.clock(at) : i.dayClock(at)}`
      const auto = i.air.laanc && p.route === 'auto-approval' ? `Auto approval up to ${i.air.ceilingFt ?? 0} ft` : 'No auto approval'
      out.push(row('laanc', 'LAANC', 'amber', [auto, p.route === 'auto-approval' ? null : ROUTE_LABEL[p.route], when].filter((x) => x !== null).join(' · ')))
    } else out.push(row('laanc', 'LAANC', 'green', 'Not needed outside class airspace in the app’s data'))
  }
  if (i.outsideUs !== true) {
    if (i.marked === null) out.push(row('special', 'Special use', 'amber', reading))
    else if (i.marked > 0) out.push(row('special', 'Special use', 'amber', 'A restricted area, park or wildlife refuge is over this point'))
    else out.push(row('special', 'Special use', 'green', 'None in the app’s data here'))
  }

  /* Wind at 400 ft against the pilot's limit: the home's own line (limitRole). */
  const lim = i.limitMps
  if (i.mps400 === null) out.push(row('wind', 'Wind at 400 ft', 'amber', 'The forecast did not say'))
  else if (lim === null || lim <= 0) out.push(row('wind', 'Wind at 400 ft', 'amber', `${i.speed(i.mps400)} · no wind limit in My gear`))
  else out.push(row('wind', 'Wind at 400 ft', limitRole(i.mps400, lim) === 'calm' ? 'green' : 'amber', `${i.speed(i.mps400)} against your ${i.speed(lim)} limit`))

  /* Gusts at 400 ft, the 10 m gust's excess carried up (droneNow.ts gustAloft). */
  if (i.gust400 === null) out.push(row('gusts', 'Gusts', 'amber', 'The forecast did not say'))
  else if (lim === null || lim <= 0) out.push(row('gusts', 'Gusts', 'amber', `${i.speed(i.gust400)} · no wind limit in My gear`))
  else out.push(row('gusts', 'Gusts', limitRole(i.gust400, lim) === 'calm' ? 'green' : 'amber', `${i.speed(i.gust400)} against your ${i.speed(lim)} limit`))

  /* Battery: the rated minutes, trimmed for the cold. */
  const min = coldMinutes(i.ratedMin, i.tempC)
  if (i.tempC === null) out.push(row('battery', 'Battery', 'amber', `~${min} min · ${i.ratedMin} min rated · no temperature`))
  else if (coldTrim(i.tempC) > 0) out.push(row('battery', 'Battery', 'amber', `~${min} min · ${i.ratedMin} min rated · ${i.temp(i.tempC)} cold`))
  else out.push(row('battery', 'Battery', 'green', `~${min} min · ${i.ratedMin} min rated · ${i.temp(i.tempC)}`))

  /* Sunset and civil twilight. */
  if (i.sunset === null) out.push(row('sunset', 'Sunset', 'amber', 'No sunset in the forecast’s days'))
  else {
    const left = Math.round((i.sunset.getTime() - i.now.getTime()) / 60_000)
    const dusk = i.dusk === null ? '' : ` · civil twilight ends ${i.clock(i.dusk)}`
    if (left <= 0) out.push(row('sunset', 'Sunset', 'amber', `Sunset was ${i.clock(i.sunset)}${dusk}`))
    else out.push(row('sunset', 'Sunset', left < SUNSET_SOON_MIN ? 'amber' : 'green', `Sunset ${i.clock(i.sunset)} · ${left < 90 ? `${left} min away` : `${Math.floor(left / 60)} h ${left % 60} min away`}${dusk}`))
  }

  /* TFRs: the one line (tfrLine.ts). Green only for a fetch that answered with none within the radius. Outside the US there is no FAA TFR feed to read. */
  if (i.outsideUs !== true) out.push(row('tfr', 'TFRs', i.tfr.kind === 'ok' && i.tfr.within === 0 && i.tfr.inside === 0 ? 'green' : 'amber', tfrLine(i.tfr, i.timeZone, i.now)))

  /* Remote ID: broadcast is required unless the pilot flies inside a FRIA. Never green on an unknown. A US rule: not said outside it. */
  if (i.outsideUs === true) {
    /* nothing: 14 CFR 89 is the FAA's */
  } else if (i.fria === true) out.push(row('remoteid', 'Remote ID', 'green', 'In a FRIA · no broadcast needed'))
  else if (i.fria === false) out.push(row('remoteid', 'Remote ID', 'amber', 'Broadcast needed here'))
  else out.push(row('remoteid', 'Remote ID', 'amber', 'Broadcast needed unless you fly inside a FRIA'))

  /* Kp: NOAA's planetary K index. */
  if (i.kp === null) out.push(row('kp', 'Kp', 'amber', 'Not received from NOAA'))
  else out.push(row('kp', 'Kp', i.kp >= KP_AMBER_FROM ? 'amber' : 'green', `Kp ${Math.round(i.kp)} · ${i.kpWord(i.kp)}${i.kp >= KP_AMBER_FROM ? ' · can degrade GPS' : ''}`))

  return out
}
