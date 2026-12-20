/*
 * AFTER DARK, "NOW" IS NOT A SHOOT (SIMPLE-8d-1b, 2; the 11 Dec 8:23 PM
 * walkthrough). Picking Now at 8 PM produced a 6:03–7:45 AM window and "That
 * window is not now". When the light is over, the wizard defaults to the next
 * light ("Sunrise tomorrow 7:07a") and Now says "Now (dark)"; the map's night
 * state says "Sun's down · next light 7:07a".
 *
 * Arithmetic only: the sun's altitude from suncalc (src/core/sun.ts), the
 * next sunrise from the same, the venue's wall clock from timezone.ts.
 */
import { getSunArc, getSunPosition } from './sun.ts'
import { formatShortClock } from './timezone.ts'

/** The light is over when the sun is this far under the horizon: the end of civil twilight, the blue hour gone. */
export const LIGHT_OVER_DEG = -6

export interface NextLight {
  /** The next sunrise. */
  at: Date
  /** Its date at the venue, yyyy-mm-dd, as the plan's date field stores it. */
  date: string
  /** True when that is not today at the venue. */
  tomorrow: boolean
}

const venueDate = (at: Date, timeZone: string): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)

/** Null while there is light (or where the sun does not rise in the next two days). */
export function nextLight(now: Date, lat: number, lon: number, timeZone: string): NextLight | null {
  if (!(getSunPosition(now, lat, lon).altitude <= LIGHT_OVER_DEG)) return null
  let best: Date | null = null
  for (const hours of [0, 12, 24, 36]) {
    const at = getSunArc(new Date(now.getTime() + hours * 3_600_000), lat, lon).sunrise?.at ?? null
    if (at !== null && at.getTime() > now.getTime() && (best === null || at.getTime() < best.getTime())) best = at
  }
  if (best === null) return null
  const date = venueDate(best, timeZone)
  return { at: best, date, tomorrow: date !== venueDate(now, timeZone) }
}

/** "Sunrise tomorrow 7:07a", "Sunrise 7:07a" before dawn. */
export function nextLightWords(light: NextLight, timeZone: string): string {
  return `Sunrise ${light.tomorrow ? 'tomorrow ' : ''}${formatShortClock(light.at, timeZone)}`
}

/** The map's night line: "Sun's down · next light 7:07a". */
export function nightLine(light: NextLight, timeZone: string): string {
  return `Sun’s down · next light ${formatShortClock(light.at, timeZone)}`
}
