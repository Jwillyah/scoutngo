/*
 * THE TIDE PAGE'S DAY (SIMPLE-8, 4.10; boards docs/mockups/tide_C2.png and
 * tide_7day.png). Everything the redesigned Tide page and its Next 7 days page
 * say beyond the curve itself, worked out here from three things only: NOAA's
 * highs and lows (the station's table), the sun (suncalc), and the surf
 * engine's one clean window (src/lib/surfTapIn.ts surfRuns). No model is asked
 * for any of it, and nothing here is a guess: a row that does not apply is
 * left out, never filled.
 *
 *   lightWords     "in full light" / "in golden hour" / "in twilight" / "in the dark":
 *                  the sun's band (src/core/sunPath.ts band) at an instant
 *   dayTurns       a day's highs and lows, in order
 *   turnsAhead     the next N highs and lows from now (they may cross midnight)
 *   goodWindows    up to GOOD_WINDOWS_MAX rows: the surf window, low-tide
 *                  reflections (a daylight low +-REFLECT_MIN), and sunrise or
 *                  sunset with the tide's state then
 *   dayMoment      a day's one best tide moment, for its 7-day card
 *   daytimeTurns   the first two turns in daylight, for the card's corner
 */
import { getPosition } from 'suncalc'
import { compassPoint8 } from './field.ts'
import { localDate } from './moonTimes.ts'
import { band } from './sunPath.ts'
import { horizonCrossing, sunAboveHorizon, sunriseOn } from './sunrise.ts'
import { directionAt, type TideDirection, type TideExtreme } from './tide.ts'
import { formatShortClock, zonedTimeToUtc } from './timezone.ts'

const MIN = 60_000
const DAY = 86_400_000

/** Reflections on the wet sand: a daylight low, this long either side (4.10: "daylight low ±45 min"). */
export const REFLECT_MIN = 45
/** A low this close to sunrise or sunset is "low at sunset" on the day's card. */
export const LOW_AT_SUN_MIN = 45
/** The Good windows card holds at most this many rows (4.10). */
export const GOOD_WINDOWS_MAX = 3
/** Below this the sun is "low" in the reflections' line (long light, glare off the wet sand: a December afternoon at Virginia Beach); at or above it, "high". */
export const SUN_LOW_DEG = 25

/** The line icon each row carries (src/components/LineIcons.tsx ids; core names them, the component draws them). */
export type TideIconId = 'wave' | 'aperture' | 'reflect' | 'sunset' | 'low' | 'high' | 'horizon'

const nextDate = (date: string) => new Date(Date.parse(`${date}T12:00:00Z`) + DAY).toISOString().slice(0, 10)

/** The venue's day, midnight to midnight; null where the zone cannot place it. */
export function dayWindow(date: string, timeZone: string): { from: Date; to: Date } | null {
  const from = zonedTimeToUtc(date, '00:00', timeZone)
  const to = zonedTimeToUtc(nextDate(date), '00:00', timeZone)
  return from === null || to === null ? null : { from, to }
}

/** The day `k` days after `date` (yyyy-mm-dd). */
export const addDays = (date: string, k: number): string => new Date(Date.parse(`${date}T12:00:00Z`) + k * DAY).toISOString().slice(0, 10)

/** The sunset on a venue's day: the last crossing from above the horizon to below it, to the second. Null in a polar day or night. */
export function sunsetOn(date: string, lat: number, lon: number, timeZone: string): Date | null {
  const w = dayWindow(date, timeZone)
  if (w === null) return null
  let was = sunAboveHorizon(w.from.getTime(), lat, lon)
  let found: Date | null = null
  for (let t = w.from.getTime() + MIN; t <= w.to.getTime(); t += MIN) {
    const now = sunAboveHorizon(t, lat, lon)
    if (was && !now) found = horizonCrossing(t - MIN, t, lat, lon)
    was = now
  }
  return found
}

export type LightWords = 'in full light' | 'in golden hour' | 'in twilight' | 'in the dark'

/** The light at an instant, in words: the sun's band there (day, golden, blue; darker is dark). */
export function lightWords(at: Date, lat: number, lon: number): LightWords {
  const b = band(getPosition(at, lat, lon).altitude)
  return b === 'day' ? 'in full light' : b === 'golden' ? 'in golden hour' : b === 'blue' ? 'in twilight' : 'in the dark'
}

/** In daylight: the sun above the horizon (the curve's own night is the rest). */
export const inDaylight = (at: Date, lat: number, lon: number): boolean => sunAboveHorizon(at.getTime(), lat, lon)

/** One turn per instant, in time order (the day's table and the month's overlap). */
export function uniqueTurns(extremes: readonly TideExtreme[]): TideExtreme[] {
  return [...new Map(extremes.map((e) => [e.at.getTime(), e])).values()].sort((a, b) => a.at.getTime() - b.at.getTime())
}

/** A venue day's highs and lows, in order. */
export function dayTurns(extremes: readonly TideExtreme[], date: string, timeZone: string): TideExtreme[] {
  return uniqueTurns(extremes).filter((e) => localDate(e.at, timeZone) === date)
}

/** The next `n` highs and lows after now, crossing midnight when the day runs out (4.10: the list under Good windows). */
export function turnsAhead(extremes: readonly TideExtreme[], now: Date, n = 3): TideExtreme[] {
  return uniqueTurns(extremes)
    .filter((e) => e.at.getTime() > now.getTime())
    .slice(0, n)
}

/** The first two turns of a venue day in daylight: the 7-day card's corner ("8:08a 3.5 · 2:22p 0.2"). */
export function daytimeTurns(extremes: readonly TideExtreme[], date: string, timeZone: string, lat: number, lon: number): TideExtreme[] {
  return dayTurns(extremes, date, timeZone)
    .filter((e) => inDaylight(e.at, lat, lon))
    .slice(0, 2)
}

/** "8:08a 3.5 · 2:22p 0.2": the 7-day card's corner words for its daytime turns. */
export function cornerWords(turns: readonly TideExtreme[], timeZone: string): string {
  return turns.map((e) => `${formatShortClock(e.at, timeZone)} ${e.feet.toFixed(1)}`).join(' · ')
}

/** A venue day's lows in daylight: the gold dots on the 7-day card's curve. */
export function daylightLows(extremes: readonly TideExtreme[], date: string, timeZone: string, lat: number, lon: number): TideExtreme[] {
  return dayTurns(extremes, date, timeZone).filter((e) => e.kind === 'low' && inDaylight(e.at, lat, lon))
}

const DIRECTION: Record<TideDirection, string> = { rising: 'rising', falling: 'falling', slack: 'turning' }

export interface GoodWindow {
  kind: 'surf' | 'reflections' | 'sunrise' | 'sunset'
  icon: TideIconId
  /** "Surf", "Low-tide reflections", "Sunset". */
  title: string
  from: Date
  to: Date
  /** The second line, words only: the component adds nothing but the time. */
  line: string
}

export interface GoodWindowsInput {
  /** The venue day the card is for (today, or a tapped day on the 7-day page). */
  date: string
  now: Date
  extremes: readonly TideExtreme[]
  /** The water level at an instant (src/core/tide.ts levelAt over the station's curve). */
  levelAt: (at: Date) => number | null
  /** The surf engine's clean windows (src/lib/surfTapIn.ts surfRuns); empty away from a surf beach. */
  surf: readonly { from: Date; to: Date; dark?: boolean }[]
  lat: number
  lon: number
  timeZone: string
  /** Heights in the user's unit: src/core/tideWindow.ts tideHeight. */
  height: (feet: number | null) => string
}

/**
 * GOOD WINDOWS (4.10): up to GOOD_WINDOWS_MAX rows for one venue day, in time
 * order, each one only when it applies and is not over:
 *
 *   surf         the surf engine's first clean window that day (its own
 *                rule: clean, surf in it, daylight), with the tide's way then
 *   reflections  a low in daylight, REFLECT_MIN either side: wet sand, and
 *                where the sun stands then (low or high, its compass point)
 *   sun          the day's sunrise or sunset still to come, with the tide's
 *                state then; with both to come, the one with the lower water
 *
 * No row is invented to fill the card: none applying, the card is empty and
 * the page leaves it out.
 */
export function goodWindows(i: GoodWindowsInput): GoodWindow[] {
  const now = i.now.getTime()
  const out: GoodWindow[] = []
  const stateAt = (at: Date) => DIRECTION[directionAt([...i.extremes], at)]
  const surf = [...i.surf].sort((a, b) => a.from.getTime() - b.from.getTime()).find((w) => w.to.getTime() > now && localDate(w.from, i.timeZone) === i.date)
  if (surf !== undefined) {
    const start = new Date(Math.max(surf.from.getTime(), now))
    out.push({ kind: 'surf', icon: 'wave', title: 'Surf', from: surf.from, to: surf.to, line: `Clean, tide ${stateAt(start)}` })
  }
  const low = dayTurns(i.extremes, i.date, i.timeZone).find((e) => e.kind === 'low' && inDaylight(e.at, i.lat, i.lon) && e.at.getTime() + REFLECT_MIN * MIN > now)
  if (low !== undefined) {
    const p = getPosition(low.at, i.lat, i.lon)
    /* This build's suncalc answers in degrees, the azimuth already a compass bearing (src/core/sunPath.ts says why). */
    const where = compassPoint8(p.azimuth)
    const high = p.altitude >= SUN_LOW_DEG ? 'high' : 'low'
    out.push({ kind: 'reflections', icon: 'reflect', title: 'Low-tide reflections', from: new Date(low.at.getTime() - REFLECT_MIN * MIN), to: new Date(low.at.getTime() + REFLECT_MIN * MIN), line: `Wet sand, sun ${high} in the ${where}` })
  }
  const rise = sunriseOn(i.date, i.lat, i.lon, i.timeZone)
  const set = sunsetOn(i.date, i.lat, i.lon, i.timeZone)
  const suns = [
    ...(rise === null ? [] : [{ kind: 'sunrise' as const, at: rise }]),
    ...(set === null ? [] : [{ kind: 'sunset' as const, at: set }]),
  ]
    .filter((s) => s.at.getTime() > now)
    .map((s) => ({ ...s, feet: i.levelAt(s.at) }))
  const lower = (a: { feet: number | null }, b: { feet: number | null }) => (a.feet ?? Infinity) - (b.feet ?? Infinity)
  const sun = suns.length === 2 ? [...suns].sort(lower)[0] : suns[0]
  if (sun !== undefined) {
    const feet = sun.feet === null ? '' : `, ${i.height(sun.feet)}`
    out.push({ kind: sun.kind, icon: 'sunset', title: sun.kind === 'sunrise' ? 'Sunrise' : 'Sunset', from: sun.at, to: sun.at, line: `Tide ${stateAt(sun.at)}${feet}` })
  }
  return out.sort((a, b) => a.from.getTime() - b.from.getTime()).slice(0, GOOD_WINDOWS_MAX)
}

export interface DayMoment {
  icon: TideIconId
  kind: 'mirror' | 'low-at-sun' | 'daylight-low' | 'high-push'
  at: Date
  /** The words before and after the time ("Low", "· golden hour"); the component writes the time between. */
  before: string
  after: string
}

/**
 * A DAY'S BEST TIDE MOMENT (4.10, the 7-day card's one line), the first of:
 *
 *   mirror        a mirror morning that day (src/core/glassMornings.ts: a low
 *                 near sunrise and a glassy wind), its low: "Calm low 5:45a,
 *                 pre-dawn" (or ", at sunrise")
 *   low-at-sun    a low within LOW_AT_SUN_MIN of sunrise or sunset: "Low at sunset 4:22p"
 *   daylight-low  a low in daylight, said with its light: "Low 3:36p · golden hour",
 *                 "Low 2:59p in full light"
 *   high-push     no low in daylight, a high in it: "High 10:59a · surf push"
 *
 * Null when the day has no turn in daylight at all.
 */
export function dayMoment(i: { date: string; extremes: readonly TideExtreme[]; mirrorLow: Date | null; lat: number; lon: number; timeZone: string }): DayMoment | null {
  const turns = dayTurns(i.extremes, i.date, i.timeZone)
  const rise = sunriseOn(i.date, i.lat, i.lon, i.timeZone)
  const set = sunsetOn(i.date, i.lat, i.lon, i.timeZone)
  if (i.mirrorLow !== null) {
    const before = rise !== null && i.mirrorLow.getTime() < rise.getTime()
    return { icon: 'horizon', kind: 'mirror', at: i.mirrorLow, before: 'Calm low', after: before ? ', pre-dawn' : ', at sunrise' }
  }
  const near = (a: Date, b: Date | null) => b !== null && Math.abs(a.getTime() - b.getTime()) <= LOW_AT_SUN_MIN * MIN
  const lows = turns.filter((e) => e.kind === 'low')
  const atSun = lows.find((e) => near(e.at, set) || near(e.at, rise))
  if (atSun !== undefined) return { icon: 'sunset', kind: 'low-at-sun', at: atSun.at, before: near(atSun.at, set) ? 'Low at sunset' : 'Low at sunrise', after: '' }
  const lit = lows.find((e) => inDaylight(e.at, i.lat, i.lon))
  if (lit !== undefined) {
    const light = lightWords(lit.at, i.lat, i.lon)
    return { icon: 'reflect', kind: 'daylight-low', at: lit.at, before: 'Low', after: light === 'in golden hour' ? ' · golden hour' : ` ${light}` }
  }
  const high = turns.find((e) => e.kind === 'high' && inDaylight(e.at, i.lat, i.lon))
  if (high !== undefined) return { icon: 'wave', kind: 'high-push', at: high.at, before: 'High', after: ' · surf push' }
  return null
}

/** Sunrise and sunset on a venue day (the chart's ticks); either null in a polar day or night. */
export function sunTicks(date: string, lat: number, lon: number, timeZone: string): { rise: Date | null; set: Date | null } {
  return { rise: sunriseOn(date, lat, lon, timeZone), set: sunsetOn(date, lat, lon, timeZone) }
}

/** The sun's events inside a window (the rolling chart crosses midnight): each sunrise and sunset in it, the same scan the night shading and the sunrise clock use. */
export function sunEventsIn(from: Date, to: Date, lat: number, lon: number, timeZone: string): { kind: 'sunrise' | 'sunset'; at: Date }[] {
  const out: { kind: 'sunrise' | 'sunset'; at: Date }[] = []
  const first = localDate(from, timeZone)
  for (let k = 0; k <= Math.ceil((to.getTime() - from.getTime()) / DAY) + 1; k += 1) {
    const d = addDays(first, k)
    for (const [kind, at] of [['sunrise', sunriseOn(d, lat, lon, timeZone)], ['sunset', sunsetOn(d, lat, lon, timeZone)]] as const) {
      if (at !== null && at.getTime() >= from.getTime() && at.getTime() <= to.getTime()) out.push({ kind, at })
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime())
}
