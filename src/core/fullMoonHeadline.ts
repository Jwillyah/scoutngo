/*
 * THE FULL MOON HEADLINE (Batch SIMPLE-8d-2c, 6.2; Jwilly, 22 Dec 10:34 AM).
 *
 * On a day the full moon rises near sunset, Home and Sky say it in one line:
 *
 *   "Full moon rises 4:22 PM NE, 30 min before sunset."   (23 Dec 2026, VB)
 *   "Full moon rises 4:38 PM ENE, 12 min before sunset."  (24 Nov 2026, VB)
 *
 * This is the "moon + sunset combo" the batch names. No line by that name
 * was ever parked in the tree (grep of src/ and docs/ on 22 Dec); its
 * nearest kin is the home's Big moonrise moment (src/core/moonMoment.ts,
 * src/core/moonNights.ts moonMoments: full ±1 day, within 45 min of sunset),
 * which stays as it was. This line has the batch's own, wider rule:
 *
 *   FULL_MOON_MIN_LIT    the moon at least 95% lit at its rise
 *   FULL_MOON_SUNSET_MIN the rise within 90 min of the same day's sunset,
 *                        either side
 *
 * ONE SOURCE FOR EACH FACT, all on the phone, none asked of a model:
 *
 *   rise                 src/core/moonTimes.ts moonTimesOnLocalDay (the
 *                        Night tab's own, on the venue's calendar day)
 *   bearing, compass     suncalc getMoonPosition at the rise; field.ts
 *                        compassPoint (16 points)
 *   lit                  suncalc getMoonIllumination at the rise
 *   sunset               suncalc getTimes at the venue's local noon
 *   the clock            timezone.ts formatClock, in the venue's zone
 *
 * WHEN IT SHOWS: on the venue's calendar day of the rise, until
 * MOON_RISE_AFTER_MS after it (the moon low and big; the home's moon
 * moment's own rule). After the rise it says "rose".
 *
 * The rise time is held to the US Naval Observatory for 23 Dec 2026 at
 * Virginia Beach: measurements/2026-12-22-moonrise-usno.md.
 *
 * Never "clear": whether cloud hides the moon is the Sky page's call.
 */
import { getMoonIllumination, getMoonPosition, getTimes } from 'suncalc'
import { compassPoint } from './field.ts'
import { MOON_RISE_AFTER_MS, type MoonHomeMoment } from './moonMoment.ts'
import { localDate, moonTimesOnLocalDay } from './moonTimes.ts'
import { normalizeBearing } from './sun.ts'
import { formatClock, zonedTimeToUtc } from './timezone.ts'

const MIN = 60_000
const usable = (d: unknown): d is Date => d instanceof Date && !Number.isNaN(d.getTime())

/** The moon at least this lit at its rise (the batch: "≥95% lit"). */
export const FULL_MOON_MIN_LIT = 0.95
/** The rise within this many minutes of sunset, either side (the batch: "within 90 min"). */
export const FULL_MOON_SUNSET_MIN = 90

export interface FullMoonHeadline {
  /** yyyy-mm-dd, the venue's calendar day of the rise. */
  date: string
  rise: Date
  /** Degrees from true north at the rise. */
  azimuth: number
  /** "NE", the 16 points. */
  compass: string
  sunset: Date
  /** Positive: the moon rises this many minutes before sunset; negative, after. */
  leadMinutes: number
  /** 0–1 at the rise. */
  lit: number
  /** The one line. */
  text: string
}

/** "12 min before sunset", "49 min after sunset", "at sunset". */
export function sunsetLeadWords(leadMinutes: number): string {
  if (leadMinutes === 0) return 'at sunset'
  return leadMinutes > 0 ? `${leadMinutes} min before sunset` : `${-leadMinutes} min after sunset`
}

/**
 * The full moon headline for the venue's day holding `now`, or null when
 * the day has none (no rise, under 95% lit, or more than 90 min from
 * sunset), or once the rise is MOON_RISE_AFTER_MS past.
 */
export function fullMoonHeadline(now: Date, lat: number, lon: number, timeZone: string): FullMoonHeadline | null {
  const date = localDate(now, timeZone)
  const noon = zonedTimeToUtc(date, '12:00', timeZone)
  if (noon === null) return null
  const rise = moonTimesOnLocalDay(noon, lat, lon, timeZone).rise
  if (rise === null) return null
  if (now.getTime() >= rise.getTime() + MOON_RISE_AFTER_MS) return null
  const sunset = getTimes(noon, lat, lon).sunset
  if (!usable(sunset)) return null
  const lit = getMoonIllumination(rise).fraction
  if (lit < FULL_MOON_MIN_LIT) return null
  const leadMinutes = Math.round((sunset.getTime() - rise.getTime()) / MIN)
  if (Math.abs(leadMinutes) > FULL_MOON_SUNSET_MIN) return null
  const azimuth = normalizeBearing(getMoonPosition(rise, lat, lon).azimuth)
  const compass = compassPoint(azimuth)
  const verb = now.getTime() >= rise.getTime() ? 'rose' : 'rises'
  const text = `Full moon ${verb} ${formatClock(rise, timeZone)} ${compass}, ${sunsetLeadWords(leadMinutes)}.`
  return { date, rise, azimuth, compass, sunset, leadMinutes, lit, text }
}

/**
 * THE HOME'S CARD on a headline day: the home's moon moment
 * (src/core/moonMoment.ts) with the headline as its line, shown whatever the
 * persona's rank (`always`, as a Supermoon is), drawn as its line alone
 * (`oneLine`: the batch's "one line"; with an eyebrow over it the card did
 * not fit a 375 x 667 home screen). The eyebrow is kept for what reads the
 * moment as data: a Supermoon or Big moonrise moment for the same rise keeps
 * its own ("Supermoon tonight · Tue 24"); otherwise "Full moon tonight", or
 * "Full moon up now" once it has risen. Null when the day has no headline: the moon moment, if
 * any, stands as it was.
 */
export function fullMoonMoment(h: FullMoonHeadline | null, moon: MoonHomeMoment | null, now: Date): MoonHomeMoment | null {
  if (h === null) return moon
  const until = new Date(h.rise.getTime() + MOON_RISE_AFTER_MS)
  const same = moon !== null && moon.which !== 'moonset-at-sunrise' && Math.abs(moon.event.at.getTime() - h.rise.getTime()) < MIN ? moon : null
  const eyebrow = same !== null ? same.eyebrow : `Full moon ${now.getTime() >= h.rise.getTime() ? 'up now' : 'tonight'}`
  const event = { at: h.rise, azimuth: h.azimuth, compass: h.compass }
  return {
    kind: 'moonrise',
    at: h.rise,
    eyebrow,
    line: h.text,
    target: 'sky-night',
    which: same !== null ? same.which : 'big-moonrise',
    always: true,
    oneLine: true,
    event,
    from: same !== null ? same.from : now,
    until,
  }
}
