/*
 * THE OVERCAST CAP, AND THE LAST HOUR (SIMPLE-8d-1, 3.2 and 3.3;
 * docs/design/found-2026-12-14.md 10). 14 Dec, the NC coast pin: "Some color
 * 3, Golden 4:18p" under a Flood Watch, rain 100% → 70% at 4 PM. 9 and 13
 * Dec near Norfolk: overcast, no colour. The call was lifted by what one
 * model or the opposite sky's pink saw, while the deck sat on the sun's line
 * all the way out and the station said overcast.
 *
 *   THE CAP (any lead). The models' mean low and mid cloud, combined, cover
 *   every point of the sun's line (src/core/skyFire.ts PATH_KM, 0-400 km,
 *   along suncalc's azimuth at the event: src/lib/skyFireData.ts) at
 *   LINE_DECK_PCT or more, AND a fresh station report says overcast (an OVC
 *   or VV group under 20,000 ft) or the satellite sees cloud all the way to
 *   the sun (deep cloud, or cold over you and along the line): the call is
 *   a Skip, its step 1 (src/core/skyStep.ts). Nothing the models see lit,
 *   toward the sun or on the opposite sky, gets under that.
 *
 *   NOT when what was seen says the way is open: the stations along the
 *   sun's line read open (src/core/gapWatch.ts), or the satellite sees the
 *   way to the sun open (at most GAP_OPEN_SHARE of 100-400 km cold). That is
 *   the light getting under a deck, 15 Nov's red-pink sky (src/core/
 *   briefing.ts observedDeck), and it is the observations' call.
 *
 *   THE LAST HOUR (3.3). From LIVE_LEAD_MS before the event until its
 *   colour is over, the live satellite and station override the forecast,
 *   up or down. Up was already there: briefing.ts makes a Go from a
 *   reported deck with the way to the sun open (observedDeck, inside T-90),
 *   and from the satellite's canvas over a clear-underneath station. Down
 *   is here: a station reporting overcast AND the satellite seeing the way
 *   to the sun shut is a Skip, whatever the models say, with or without
 *   their deck on the line.
 *
 * Code, never a model's claim: the azimuth is suncalc's, the covers are the
 * forecast's figures, the overcast is the report's group.
 */
import type { CallRead } from './briefing.ts'
import type { SatRead } from './goesNowcast.ts'
import type { MetarSky } from './metar.ts'
import { skyStation } from './stationNames.ts'

/** Combined low and mid cover, per cent, at or above which a point of the sun's line is under the deck. */
export const LINE_DECK_PCT = 80
/** A station report older than this says nothing about now (src/core/briefing.ts OBSERVED_FRESH_MS). */
export const CAP_FRESH_MS = 75 * 60_000
/** The satellite's cold share, over you and along the line, at or above which it sees overcast. */
export const SAT_OVERCAST_SHARE = 0.8
/** The satellite sees the way to the sun open at or under this cold share (src/core/briefing.ts GAP_OPEN_SHARE). */
export const SAT_OPEN_SHARE = 0.3
/** The last hour before the event, when what is seen overrides the forecast. */
export const LIVE_LEAD_MS = 60 * 60_000
/** And after the event, while its colour can still be on (src/core/skyCall.ts EVENT_LINGER_MS). */
export const LIVE_AFTER_MS = 20 * 60_000
const DECK_TOP_FT = 20_000

/** Low and mid together at one point: the share of the sky either covers, per cent; null when either is missing. */
export function lowMid(low: number | null, mid: number | null): number | null {
  if (low === null || mid === null) return null
  return 100 - ((100 - Math.min(100, Math.max(0, low))) * (100 - Math.min(100, Math.max(0, mid)))) / 100
}

/** The deck covers the sun's line out to its end: every point known, every point at LINE_DECK_PCT or more. Missing or empty: not shown, no cap. */
export function lineCovered(lineCover: readonly (number | null)[] | null | undefined): boolean {
  if (lineCover == null || lineCover.length === 0) return false
  return lineCover.every((c) => c !== null && c >= LINE_DECK_PCT)
}

/** The report's overcast deck under 20,000 ft, when it is fresh at `now`; null otherwise. */
export function stationOvercast(st: { sky: MetarSky; at: Date } | null | undefined, now: Date): { baseFt: number; line: string } | null {
  if (st == null) return null
  const age = now.getTime() - st.at.getTime()
  if (age > CAP_FRESH_MS || age < -10 * 60_000) return null
  const g = st.sky.groups.filter((x) => (x.amount === 'OVC' || x.amount === 'VV') && x.baseFt < DECK_TOP_FT).sort((a, b) => a.baseFt - b.baseFt)[0]
  if (g === undefined) return null
  return { baseFt: g.baseFt, line: `${skyStation(st.sky)} reports ${g.amount === 'VV' ? 'the sky hidden' : 'overcast'} at ${g.baseFt.toLocaleString('en-US')} ft` }
}

/** The satellite sees overcast toward the sun: deep cloud on the line, or cold over you and along it. */
export function satOvercast(sat: SatRead | null | undefined): boolean {
  if (sat == null) return false
  return sat.blocked || (sat.overCold >= SAT_OVERCAST_SHARE && sat.farCold >= SAT_OVERCAST_SHARE)
}

/** The satellite sees the way to the sun open. */
export function satOpen(sat: SatRead | null | undefined): boolean {
  return sat != null && !sat.blocked && sat.farCold <= SAT_OPEN_SHARE
}

/** Inside the last hour before the event, or its colour after it. */
export function inLastHour(event: Date, now: Date): boolean {
  const lead = event.getTime() - now.getTime()
  return lead <= LIVE_LEAD_MS && lead >= -LIVE_AFTER_MS
}

export interface CapIn {
  /** The models' mean combined low and mid cover along the sun's line (src/core/fireOutlook.ts FireVerdict.lineCover). */
  lineCover: readonly (number | null)[] | null | undefined
  sat: SatRead | null
  station: { sky: MetarSky; at: Date } | null | undefined
  /** The stations along the sun's line read the gap open (src/core/gapWatch.ts). */
  lineOpen: boolean
  event: Date
  now: Date
}

const capped = (read: CallRead, why: string): CallRead => ({ ...read, call: 'Skip', confirmed: false, agree: 0, glowAgree: 0, meanLit: false, capped: why, why })

/**
 * The call after the cap and the last hour's override down. A call the
 * observations made (a Go from a reported deck with the way open) is left as
 * it is: that is the override up, and it already beat the models.
 */
export function capCall(read: CallRead, c: CapIn): CallRead {
  if (read.call === null) return read
  if (c.lineOpen || satOpen(c.sat)) return read
  const st = stationOvercast(c.station, c.now)
  const sat = satOvercast(c.sat)
  if (inLastHour(c.event, c.now) && st !== null && sat) {
    return capped(read, `Overcast: ${st.line}, and the satellite sees cloud all the way to the sun. What is seen in the last hour beats the forecast.`)
  }
  if (!lineCovered(c.lineCover) || (st === null && !sat)) return read
  const seen = st !== null ? st.line : 'the satellite sees cloud all the way to the sun'
  return capped(read, `Overcast to the horizon: the models' low and mid cloud cover the sun's line, and ${seen}.`)
}

/**
 * SIMPLE-8d-1, 3.4: the sun is not expected to be seen in its golden light.
 * The one sky call was capped for overcast, or the models' low and mid cloud
 * over the spot at that hour, combined, are at LINE_DECK_PCT or more.
 * Nothing known: not hidden (the minutes are the sun's, and stay said).
 */
export function sunBehindCloud(read: { capped?: string | null } | null | undefined, low: number | null, mid: number | null): boolean {
  if (read?.capped != null) return true
  const c = lowMid(low, mid)
  return c !== null && c >= LINE_DECK_PCT
}
