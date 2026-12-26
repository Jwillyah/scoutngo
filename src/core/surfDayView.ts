/*
 * THE SURF PAGE, ONE DAY (SIMPLE-8d-2, 4; built from the batch's words: the
 * mockup surfday.png is not in the repo). A day picked on the strip shows its
 * header, its three part cards and its hours; every word here is the one surf
 * read's (each hour's own call, src/core/surfCall.ts; the parts,
 * src/core/surfDayParts.ts), arithmetic only.
 *
 *   header   "Tuesday · 3–4 ft · Fair by midday"
 *   parts    Morning / Midday / Afternoon: the part's step word, and the
 *            biggest hour's size words in it; "—" and "not forecast" when no
 *            hour in it was called; on today, a part already over says
 *            "passed" (SIMPLE-8d-2h, 6: it said a dash and "not forecast")
 *   tiles    the picked day's Swell / Tide / Water / Light (dayTides,
 *            dayWater, dayLight; the swell is the page's own seaNow and
 *            swellRows, read at that day)
 *   cursor   one hour picked on the bars moves every row: the hour's wind,
 *            the tide's height at that hour (tideAt), where it sits between
 *            first and last light (lightAt)
 *   updated  "Updated 9:12 AM": when this app fetched the forecast
 *            (Jwilly, 21 Dec: no next-update estimate; the marine forecast
 *            gives no run time, so none is claimed)
 */
import { civilDawn, civilDusk, FIRST_LIGHT_WORD, LAST_LIGHT_WORD } from './lastLight.ts'
import { sunTicks } from './tideDay.ts'
import { localDate } from './moonTimes.ts'
import { DAY_PARTS, dayParts, dayQualityWords } from './surfDayParts.ts'
import { stepWord, type QualityStep } from './surfWeekRows.ts'

export interface ViewHourIn {
  at: Date
  /** Local clock hour, 0-23. */
  hour: number
  centerFt: number
  windKt: number | null
  /** The hour's call; null when not called. */
  call: { words: string; quality: string } | null
}

export interface PartCard {
  name: 'Morning' | 'Midday' | 'Afternoon'
  step: QualityStep | null
  /** The step's word, a dash with no step, "passed" for a part of today already over. */
  word: string
  /** The part's biggest hour's size words ("2–3 ft"), "not forecast" with no hour called, "" for a part already over. */
  size: string
}

const NAMES = ['Morning', 'Midday', 'Afternoon'] as const
/** A part of today already over. */
export const PART_PASSED = 'passed'

/**
 * The three part cards of one day, in order. `nowHour`: on today, the local clock hour now (null any other day); a
 * part whose last hour is before it has passed, and says so (SIMPLE-8d-2h, 6), never "not forecast".
 */
export function partCards(hours: readonly ViewHourIn[], nowHour: number | null = null): PartCard[] {
  const parts = dayParts(hours.map((h) => ({ hour: h.hour, quality: h.call?.quality ?? null })))
  return DAY_PARTS.map((p, i) => {
    if (nowHour !== null && nowHour > p.to) return { name: NAMES[i], step: null, word: PART_PASSED, size: '' }
    const inPart = hours.filter((h) => h.hour >= p.from && h.hour <= p.to && h.call !== null)
    const big = inPart.reduce<ViewHourIn | null>((b, h) => (b === null || h.centerFt > b.centerFt ? h : b), null)
    const step = parts[i].step
    return { name: NAMES[i], step, word: step === null ? '—' : stepWord(step), size: big?.call?.words ?? 'not forecast' }
  })
}

/**
 * The day's header: the day's name, its size words and its quality with when it comes. `rating`: today's, the
 * one the home's chip says (src/lib/useSurfNow.ts todayRating, SIMPLE-8d-2h 4), in place of the parts' word.
 */
export function dayHeader(dayName: string, words: string | null, hours: readonly ViewHourIn[], rating: string | null = null): string {
  const q = rating ?? dayQualityWords(dayParts(hours.map((h) => ({ hour: h.hour, quality: h.call?.quality ?? null }))))
  return [dayName, words ?? 'the forecast did not say', q].filter((x) => x !== null).join(' · ')
}

/** "Updated 9:12 AM": the time this app fetched the forecast; a dash when it has none (never a run time, never a next update). */
export function updatedLine(fetchedAt: Date | null, clock: (d: Date) => string): string {
  return `Updated ${fetchedAt === null ? '—' : clock(fetchedAt)}`
}

/* ------------------------------------------------------------ the day's tiles */

export interface TideTurn {
  at: Date
  feet: number
  kind: 'high' | 'low'
}

/** The picked day's highs and lows, in order: the turns whose local date is the day. */
export function dayTides(extremes: readonly TideTurn[], date: string, timeZone: string): TideTurn[] {
  return extremes.filter((e) => localDate(e.at, timeZone) === date).sort((a, b) => a.at.getTime() - b.at.getTime())
}

/** The water on the picked day: today's reading when there is one; any other day the forecast does not say. */
export function dayWater(readingC: number | null, isToday: boolean): { c: number | null; words: string | null } {
  return isToday && readingC !== null && Number.isFinite(readingC) ? { c: readingC, words: null } : { c: null, words: 'not known' }
}

export interface DayLight {
  firstLight: Date | null
  sunrise: Date | null
  sunset: Date | null
  lastLight: Date | null
}

const okDate = (d: unknown): Date | null => (d instanceof Date && !Number.isNaN(d.getTime()) ? d : null)

/**
 * The picked day's light: first and last light read at the day's solar noon (so the day suncalc reads is that
 * local day, src/core/lastLight.ts). POLISH-3 3 (sun times from one selector): sunrise and sunset are the venue
 * day's own on the calibrated horizon the time bar, the Tide page and the sunrise clock draw (src/core/tideDay.ts
 * sunTicks: sunriseOn / sunsetOn), never a second analytic answer a minute or two off them.
 */
export function dayLight(date: string, lat: number, lon: number, timeZone: string): DayLight {
  const [y, m, d] = date.split('-').map(Number)
  const noon = new Date(Date.UTC(y, m - 1, d, 12) - (lon / 15) * 3_600_000)
  const sun = sunTicks(date, lat, lon, timeZone)
  return { firstLight: civilDawn(noon, lat, lon), sunrise: okDate(sun.rise), sunset: okDate(sun.set), lastLight: civilDusk(noon, lat, lon) }
}

/**
 * POLISH-3 3 (the Light tile wrapped "sunrise / 7:14a"): the day's light as one row per event, in the day's
 * order, each its word and its time: First light, Sunrise, Sunset, Last light (src/core/lastLight.ts's words).
 * A time not known stays a row; the tile prints it as a dash.
 */
export function lightRows(light: DayLight): { word: string; at: Date | null }[] {
  return [
    { word: FIRST_LIGHT_WORD, at: light.firstLight },
    { word: 'Sunrise', at: light.sunrise },
    { word: 'Sunset', at: light.sunset },
    { word: LAST_LIGHT_WORD, at: light.lastLight },
  ]
}

/* ------------------------------------------------------------ the cursor */

/** The tide's height at one moment, straight between the curve's samples either side; null outside the curve (never a guess past it). */
export function tideAt(curve: readonly { at: Date; feet: number }[], at: Date): number | null {
  const t = at.getTime()
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1]
    const b = curve[i]
    const ta = a.at.getTime()
    const tb = b.at.getTime()
    if (t >= ta && t <= tb) return tb === ta ? a.feet : a.feet + ((b.feet - a.feet) * (t - ta)) / (tb - ta)
  }
  return null
}

/** Where one moment sits in the day's light: its share of first to last light (0-1), or before / after it; null without both edges. */
export function lightAt(light: DayLight, at: Date): { share: number; words: 'before first light' | 'after last light' | 'in daylight' | 'in twilight' } | null {
  const { firstLight: f, lastLight: l } = light
  if (f === null || l === null || l.getTime() <= f.getTime()) return null
  const t = at.getTime()
  const share = Math.max(0, Math.min(1, (t - f.getTime()) / (l.getTime() - f.getTime())))
  if (t < f.getTime()) return { share, words: 'before first light' }
  if (t > l.getTime()) return { share, words: 'after last light' }
  const lit = light.sunrise !== null && light.sunset !== null && t >= light.sunrise.getTime() && t <= light.sunset.getTime()
  return { share, words: lit ? 'in daylight' : 'in twilight' }
}
