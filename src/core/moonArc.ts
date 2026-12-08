import { getMoonIllumination } from 'suncalc'
/*
 * MOONRISE AND MOONSET, AND WHERE ON THE HORIZON, for the map's moon rays.
 *
 * The moon's version of getSunArc in sun.ts: suncalc gives the times, and the
 * bearing is the moon's own azimuth at each. A day can have no moonrise or no
 * moonset -- the moon's day is about fifty minutes longer than ours -- and
 * that is null, said, never a borrowed time from the day before.
 */
import { getMoonPosition } from 'suncalc'
import { moonPass } from './moonPass.ts'
import { venueTimeZone, ZONE_NOT_KNOWN } from './timezone.ts'
import type { SunEvent } from './sun.ts'
import { normalizeBearing } from './sun.ts'

export interface MoonArc {
  rise: SunEvent | null
  set: SunEvent | null
  /** Where the moon is at the instant asked, and how high. */
  azimuth: number
  altitude: number
  /** suncalc's phase at the instant (0 new, 0.5 full) and the lit fraction: for the small moons drawn at its phase. */
  phase: number
  lit: number
}

const usable = (d: unknown): d is Date => d instanceof Date && !Number.isNaN(d.getTime())

export function getMoonArc(at: Date, lat: number, lon: number): MoonArc {
  /* The one moon (src/core/moonPass.ts): the pass the moon is in at `at`, so the
     map's rays, the time bar and the Sky card name the same rise and set. */
  /* Batch SIMPLE-8, H7: before the zone table is in, no rise or set (the venue's day is not known), never one on a guessed day. */
  const zone = venueTimeZone(lat, lon)
  const times = zone === ZONE_NOT_KNOWN ? { rise: null, set: null } : moonPass(at, lat, lon, zone ?? 'UTC')
  const event = (when: unknown): SunEvent | null =>
    usable(when) ? { at: when, azimuth: normalizeBearing(getMoonPosition(when, lat, lon).azimuth) } : null
  const now = getMoonPosition(at, lat, lon)
  const illum = getMoonIllumination(at)
  return { rise: event(times.rise), set: event(times.set), azimuth: normalizeBearing(now.azimuth), altitude: now.altitude, phase: illum.phase, lit: illum.fraction }
}
