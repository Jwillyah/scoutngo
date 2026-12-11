/*
 * THE SAVED FORECAST, OFFLINE (Batch SIMPLE-5, addendum A4). Pure.
 *
 * Offline, the home keeps showing what was last fetched, and says when that
 * was: "Forecast from 4:02 PM · may have changed". It fades with age:
 *
 *   under 24 h   as it is, with the label
 *   24 h to 72 h the forecast's values dimmed, the label kept
 *   72 h and on  only what is computed on the phone up front (the sun, the
 *                moon, the tide from its month of predictions); the saved
 *                forecast behind a tap, "Old forecast · 3 days"
 *
 * A saved radar nowcast is never shown as live: only inside its window (up to
 * an hour past its own time); after that, offline, "Radar needs a connection".
 */
import { getMoonIllumination, getTimes } from 'suncalc'
import { localDate } from './moonTimes.ts'
import { formatClock } from './timezone.ts'

const HOUR = 3_600_000
const DAY = 24 * HOUR
export const DIM_AFTER_MS = 24 * HOUR
export const OLD_AFTER_MS = 72 * HOUR
/** A saved nowcast is shown up to this long past its own time. */
export const NOWCAST_VALID_MS = HOUR

export type ForecastAge = 'fresh' | 'dim' | 'old'

/** How old the saved forecast is, offline; 'fresh' online or with no time known (nothing to fade). */
export function forecastAge(savedAt: number | null, now: Date, online: boolean): ForecastAge {
  if (online || savedAt === null) return 'fresh'
  const age = now.getTime() - savedAt
  return age >= OLD_AFTER_MS ? 'old' : age >= DIM_AFTER_MS ? 'dim' : 'fresh'
}

/** "4:02 PM" today, "Thu 4:02 PM" another day: the saved time, said so it cannot be read as today's. */
export function savedTimeWords(savedAt: number, now: Date, timeZone: string): string {
  const at = new Date(savedAt)
  const clock = formatClock(at, timeZone)
  if (localDate(at, timeZone) === localDate(now, timeZone)) return clock
  const day = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone }).format(at)
  return `${day} ${clock}`
}

/*
 * SIMPLE-8c, P0 (c): WHAT THE WEATHER PAGE SAYS ABOUT ITS FORECAST. Pure.
 * 10 Dec on LTE the page said "…" and "Reading the forecast…" for ever: it
 * could not tell asking from failed. Now:
 *   asking, nothing kept      "…" and "Reading the forecast…"
 *   failed, nothing kept      "—" and "The forecast did not arrive." (never a number it does not have)
 *   failed, a kept forecast   the kept forecast, and "Forecast as of 7:46 AM" (another day: "Thu 7:46 AM")
 */
export type ForecastLoad = { state: 'asking' } | { state: 'failed' } | { state: 'ok'; fetchedAt: number; stale: boolean }
export interface ForecastSays {
  /** In place of a value the forecast would give. */
  missing: string
  /** In place of the forecast's words. */
  words: string
  /** "Forecast as of 7:46 AM" when a kept forecast stands in for one that failed; else null. */
  asOf: string | null
}
export const FORECAST_ASKING = 'Reading the forecast…'
export const FORECAST_FAILED = 'The forecast did not arrive.'
export function forecastSays(load: ForecastLoad, now: Date, timeZone: string): ForecastSays {
  if (load.state === 'asking') return { missing: '…', words: FORECAST_ASKING, asOf: null }
  if (load.state === 'failed') return { missing: '—', words: FORECAST_FAILED, asOf: null }
  return { missing: '—', words: 'The forecast did not say.', asOf: load.stale ? `Forecast as of ${savedTimeWords(load.fetchedAt, now, timeZone)}` : null }
}

/** The one line, offline: "Offline · forecast from 4:02 PM · may have changed"; no time known, "Offline". */
export function offlineLine(savedAt: number | null, now: Date, timeZone: string): string {
  return savedAt === null ? 'Offline' : `Offline · forecast from ${savedTimeWords(savedAt, now, timeZone)} · may have changed`
}

/** "Old forecast · 3 days": whole days, never fewer than 3 (it is only said from 72 h). */
export function oldForecastWords(savedAt: number, now: Date): string {
  const days = Math.max(3, Math.floor((now.getTime() - savedAt) / DAY))
  return `Old forecast · ${days} days`
}

/**
 * Whether the rain nowcast may be said at `now`. Online it is the live one. Offline it is a saved
 * one, dated by the saved forecast's time (the oldest source's last answer, so never newer than it
 * is): said up to an hour past that, never after. Its bars cannot date it: they are cut against now.
 */
export function nowcastValid(savedAt: number | null, now: Date, online: boolean): boolean {
  if (online) return true
  return savedAt !== null && now.getTime() - savedAt <= NOWCAST_VALID_MS
}

/** The sun and moon, computed now on the phone: "Sunrise 6:58 AM · sunset 4:48 PM · moon 63%". Times outside a normal day are left out, never guessed. */
export function sunMoonWords(at: { lat: number; lon: number }, now: Date, timeZone: string): string {
  const t = getTimes(new Date(now.getTime()), at.lat, at.lon)
  const ok = (d: Date | null | undefined) => (d instanceof Date && !Number.isNaN(d.getTime()) ? d : null)
  const rise = ok(t.sunrise)
  const set = ok(t.sunset)
  const moon = Math.round(getMoonIllumination(now).fraction * 100)
  return [rise === null ? null : `Sunrise ${formatClock(rise, timeZone)}`, set === null ? null : `sunset ${formatClock(set, timeZone)}`, `moon ${moon}%`].filter((x) => x !== null).join(' · ')
}
