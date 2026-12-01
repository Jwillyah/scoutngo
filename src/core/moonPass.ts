/*
 * THE MOON, ONCE (Batch SIMPLE-4, Section 3.1).
 *
 * WHY THIS EXISTS. Every screen read moonrise and moonset from the same
 * function (src/core/moonTimes.ts), but each chose WHICH rise and set to show
 * by its own rule, so they disagreed:
 *
 *   the Sky card's Moon tab, the map's rays and time bar (moonArc.ts) and the
 *   Fish page took the first rise and the first set on today's calendar
 *   page -- at 5 PM on 24 Nov that was "set 7:00 AM", that morning's, already
 *   past and printed with no day;
 *   the Night page (sunMoonNight.ts moonTonight) took the set after tonight's
 *   rise -- 8:15 AM on Wed 25;
 *   the Fish tile took whatever came next within 12 hours.
 *
 * Three answers to "when does the moon set", all from correct times. One rule
 * now, here, and every screen that prints the moon's rise or set reads it:
 *
 *   THE MOON'S PASS. Up now: the rise it came up at and the set it will go
 *   down at. Down now: its next rise and the set after that rise.
 *
 * The times are moonTimes.ts's (suncalc on the venue's own day, rounded to
 * the minute), held to a second ephemeris (src/core/ephemeris2.ts) within
 * 5 minutes in src/core/moonPass.test.ts. Share lit and phase are suncalc's
 * getMoonIllumination, as everywhere else. The calendar's per-day rows
 * (src/core/calendarMonth.ts, the Fish week) stay per day: they are labelled
 * by their date and are a different question.
 */
import { getMoonIllumination, getMoonPosition } from 'suncalc'
import { localDate, moonTimesOnLocalDay } from './moonTimes.ts'
import { zonedTimeToUtc } from './timezone.ts'

const HOUR = 3_600_000

export interface MoonPass {
  /** The moon is above the horizon now (the last event was a rise). */
  up: boolean
  /** Up: the rise it came up at. Down: its next rise. Null when the moon's day has none in reach. */
  rise: Date | null
  /** The set after that rise (up: the set still to come). */
  set: Date | null
  /** 0..1 lit, now when up, at the rise when down (suncalc). */
  lit: number
  /** suncalc's phase at the same instant, 0 new, 0.5 full. */
  phase: number
}

interface MoonEvent {
  kind: 'rise' | 'set'
  at: Date
}

function nextDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
}

/** Every moonrise and moonset between two instants, on the venue's own days (moonTimes.ts), sorted. */
export function moonEventsBetween(from: Date, to: Date, lat: number, lon: number, timeZone: string): MoonEvent[] {
  const out: MoonEvent[] = []
  let date = localDate(from, timeZone)
  const last = localDate(to, timeZone)
  for (let i = 0; i < 40 && date <= last; i += 1, date = nextDate(date)) {
    const noon = zonedTimeToUtc(date, '12:00', timeZone)
    if (noon === null) continue
    const t = moonTimesOnLocalDay(noon, lat, lon, timeZone)
    if (t.rise !== null) out.push({ kind: 'rise', at: t.rise })
    if (t.set !== null) out.push({ kind: 'set', at: t.set })
  }
  return out.filter((e) => e.at.getTime() >= from.getTime() && e.at.getTime() <= to.getTime()).sort((a, b) => a.at.getTime() - b.at.getTime())
}

/** The moon's pass at `now`: the one rise and set every screen shows. */
export function moonPass(now: Date, lat: number, lon: number, timeZone: string): MoonPass {
  const ev = moonEventsBetween(new Date(now.getTime() - 30 * HOUR), new Date(now.getTime() + 54 * HOUR), lat, lon, timeZone)
  const last = [...ev].reverse().find((e) => e.at.getTime() <= now.getTime()) ?? null
  const up = last !== null ? last.kind === 'rise' : getMoonPosition(now, lat, lon).altitude > 0
  const rise = up ? (last?.at ?? null) : (ev.find((e) => e.kind === 'rise' && e.at.getTime() > now.getTime())?.at ?? null)
  const from = rise ?? now
  const set = ev.find((e) => e.kind === 'set' && e.at.getTime() > from.getTime())?.at ?? null
  const ill = getMoonIllumination(up ? now : (rise ?? now))
  return { up, rise, set, lit: ill.fraction, phase: ill.phase }
}

const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/**
 * A yyyy-mm-dd as a card says it: "Tue 24" inside the coming week, "Wed 23
 * Dec" beyond it. A card that said "WED 23" on 24 Nov meant 23 December, and
 * read as a day that does not exist this month (Batch SIMPLE-4, 3.1).
 */
export function cardDay(date: string, today: string): string {
  const t = Date.parse(`${date}T12:00:00Z`)
  const d = new Date(t)
  const base = `${WEEKDAY[d.getUTCDay()]} ${d.getUTCDate()}`
  const ahead = Math.round((t - Date.parse(`${today}T12:00:00Z`)) / 86_400_000)
  return ahead >= 0 && ahead < 7 ? base : `${base} ${MONTH[d.getUTCMonth()]}`
}

/** '' on the same local day as `ref`, else " tomorrow", " yesterday" or " Wed 25": for a time printed next to a moon event. */
export function dayWord(at: Date, ref: Date, timeZone: string): string {
  const a = localDate(at, timeZone)
  const r = localDate(ref, timeZone)
  if (a === r) return ''
  if (a === nextDate(r)) return ' tomorrow'
  if (nextDate(a) === r) return ' yesterday'
  return ` ${cardDay(a, r)}`
}
