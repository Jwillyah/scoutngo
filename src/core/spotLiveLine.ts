/*
 * ONE LIVE LINE UNDER A SPOT (SIMPLE-5, addendum 6, G4): "0–1 ft · Poor · 9 kt
 * onshore" under a spot in "Where do you go?", from what the app already
 * holds and nothing asked for it.
 *
 * The only place the app holds a surf call and a wind for is the spot the
 * home is reading: one call per spot would be a new forecast request per row.
 * So the home leaves its own words here (src/lib/homeLine.ts), with the place
 * and the time they are for, and a row gets a line only when it is that place
 * (within LIVE_LINE_KM) and the words are under LIVE_LINE_MAX_AGE_MS old.
 * Anything else: no line, the distance alone. Never a guess for another beach.
 */
import { distanceMeters, type LatLon } from './geo.ts'

export interface HomeLine {
  /** The spot the home read. */
  at: LatLon
  /** When the home read it, ms. */
  when: number
  /** "0–1 ft", the home Surf tile's own words; null off the coast or before the call settled. */
  surf: string | null
  /** "Poor", the Surf tile's tag. */
  quality: string | null
  /** "9 kt" or "Calm", the Wind tile's speed. */
  wind: string | null
  /** "onshore" / "offshore" / "cross-shore", for the spot's beach. */
  side: string | null
}

/** A row within this of the home's spot is that spot: the forecast is asked rounded to about a kilometre (src/core/knownSpots.ts roundToKm). */
export const LIVE_LINE_KM = 1
/** Older than this, the home's words are not "live": no line. */
export const LIVE_LINE_MAX_AGE_MS = 60 * 60_000

/** "0–1 ft · Poor · 9 kt onshore", or null when nothing is held for this place, or it is too old. */
export function spotLiveLine(at: LatLon, held: HomeLine | null, now: number): string | null {
  if (held === null) return null
  if (now - held.when > LIVE_LINE_MAX_AGE_MS || held.when - now > 5 * 60_000) return null
  if (distanceMeters(at, held.at) / 1000 > LIVE_LINE_KM) return null
  const wind = held.wind === null ? null : [held.wind, held.wind === 'Calm' ? null : held.side].filter((x) => x !== null).join(' ')
  const parts = [held.surf, held.surf === null ? null : held.quality, wind].filter((x): x is string => x !== null && x !== '')
  return parts.length === 0 ? null : parts.join(' · ')
}
