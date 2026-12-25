/*
 * THE HOME'S "THIS WEEK" STRIP (SIMPLE-8d-2, 3; option C, built from the
 * batch's words: the mockup surfweek2.png is not in the repo). The Surf
 * tile's picture on the Surf home is the week, one column a day:
 *
 *   Tue        the day
 *   3–4        its size, the call's words (the Surf page's week prints the same)
 *   ▬ ▬ ▬      morning · midday · afternoon, each its own quality step
 *              (src/core/surfDayParts.ts)
 *   Fair       the rating word, the step's (stepWord), the page's word
 *
 * and under it one line, "Best: Tue morning · 3–4 ft · Fair". Every number
 * here is the one surf read's (src/lib/useSurfNow.ts week: the same days the
 * Surf page draws), and the best day is bestWeekDay's with the inputs the
 * page's weekPick gives it (src/lib/surfGlass.ts): one pick, both screens.
 *
 * NWS advisory days: a day an NWS alert for the water (small craft, high
 * surf, rip current, gale, …) is in force is marked with the alert's name.
 * A day with none is not marked, and nothing here ever says a day is clear:
 * no alert seen is not no hazard.
 */
import { bestPart, type DayPart } from './surfDayParts.ts'
import { localDate } from './moonTimes.ts'
import { bestWeekDay, stepWord, surfQualityStep, type QualityStep } from './surfWeekRows.ts'
import { windSide } from './coastFacing.ts'

export interface StripDayIn {
  /** yyyy-mm-dd, the spot's day. */
  date: string
  call: { words: string; quality: string; confidence: 'firm' | 'guess' } | null
  /** The middle of the day's biggest hour, feet (the best-day tie-break). */
  centerFt: number | null
  parts?: readonly DayPart[]
  /** POLISH-3 2: the wind at the day's called hour (the one its size is from), where it blows from, degrees; absent or null: not known. */
  windFromDeg?: number | null
}

/*
 * POLISH-3 2: THE DAY'S WIND, ONE SMALL ARROW. The arrow points where the
 * wind blows to (from + 180), tinted by its side of this beach: offshore and
 * cross-offshore one tint, onshore and cross-onshore the other, cross-shore
 * plain. No wind direction or no beach facing: no arrow, never a guess.
 */
export type StripWindSide = 'offshore' | 'cross-shore' | 'onshore'
export interface StripWind {
  /** Where the wind blows to, degrees clockwise from north (the arrow's rotation). */
  towardDeg: number
  /** The tint: cross-offshore counts offshore, cross-onshore onshore. */
  side: StripWindSide
  /** "offshore", "cross-onshore", ... for the day's spoken name. */
  words: string
}
export function stripWind(fromDeg: number | null | undefined, facing: number | null): StripWind | null {
  if (fromDeg == null || !Number.isFinite(fromDeg) || facing === null) return null
  const s = windSide(fromDeg, facing)
  return { towardDeg: (((fromDeg + 180) % 360) + 360) % 360, side: s === 'offshore' || s === 'cross-offshore' ? 'offshore' : s === 'onshore' || s === 'cross-onshore' ? 'onshore' : 'cross-shore', words: s }
}

export interface StripDay {
  date: string
  /** "Tue". */
  name: string
  /** "3–4", "—" with no call. */
  size: string
  /** The day's step and its word ("Fair"); null and "" with no call. */
  step: QualityStep | null
  word: string
  /** Morning, midday, afternoon: each part's step, null where none of its hours was called. */
  parts: (QualityStep | null)[]
  /*
   * SIMPLE-8d-2i, 6: ONE today mark and ONE best mark, the same on Home and
   * the Surf page. 24 Dec 12:49 the Home strip boxed the best day (Thu) while
   * the Surf page boxes today, and the NWS days wore orange arcs (Fri, Sat)
   * read as two more bests. Now the box is today's on both, the best day is
   * an underline on both, and an NWS day says "NWS" in words only.
   */
  today: boolean
  best: boolean
  /** The NWS alerts in force that day, as the NWS names them; empty: none seen (never "clear"). */
  advisories: string[]
  /** POLISH-3 2: the day's wind arrow; null when not known. */
  wind: StripWind | null
}

export interface WeekStrip {
  days: StripDay[]
  /** "Best: Tue morning · 3–4 ft · Fair"; null when there is no best day. */
  bestLine: string | null
}

const PART_WORDS = ['morning', 'midday', 'afternoon'] as const
const short = (date: string) => new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))

/** The strip, from the week the Surf page draws, and the advisory days (advisoryDays). */
export function weekStrip(week: readonly StripDayIn[], advisories: ReadonlyMap<string, string[]> = new Map(), facing: number | null = null): WeekStrip {
  const best = bestWeekDay(week.map((d) => ({ quality: d.call?.quality ?? null, centerFt: d.centerFt })))
  const days = week.map((d, i): StripDay => {
    const step = d.call === null ? null : surfQualityStep(d.call.quality)
    return {
      date: d.date,
      name: short(d.date),
      size: d.call === null ? '—' : d.call.words.replace(/ ft$/, ''),
      step,
      word: d.call === null ? '' : step === null ? d.call.quality : stepWord(step),
      parts: d.call === null || d.parts === undefined ? [null, null, null] : d.parts.map((p) => p.step),
      today: i === 0,
      best: i === best,
      advisories: advisories.get(d.date) ?? [],
      wind: stripWind(d.windFromDeg, facing),
    }
  })
  return { days, bestLine: best === null ? null : bestLineOf(week[best], days[best], best) }
}

function bestLineOf(d: StripDayIn, s: StripDay, index: number): string | null {
  if (d.call === null) return null
  const b = d.parts === undefined ? null : bestPart(d.parts)
  const part = b === null ? null : PART_WORDS[b.index]
  const when = index === 0 ? (part === null ? 'today' : part === 'midday' ? 'today midday' : `this ${part}`) : part === null ? s.name : `${s.name} ${part}`
  const words = [d.call.words, s.word === '' ? null : s.word, d.call.confidence === 'guess' ? 'rough guess' : null].filter((x) => x !== null)
  return `Best: ${when} · ${words.join(' · ')}`
}

/*
 * The alerts that mark a day: the NWS's names for the water's (the marine
 * zone's, and the point's coastal ones). Matched on the event's own words.
 */
const WATER_EVENT = /small craft|high surf|rip current|gale|hazardous seas|beach hazards|coastal flood|special marine|hurricane|tropical storm|^storm (warning|watch)|marine weather/i

export interface AdvisoryIn {
  event: string
  onset: Date | null
  ends: Date | null
}

/**
 * Each day (yyyy-mm-dd, the spot's) an NWS water alert is in force, and the
 * alerts' names. An alert with no onset is in force now; with no end, only its
 * first day is marked (the NWS did not say how long). Passed alerts mark nothing.
 */
export function advisoryDays(alerts: readonly AdvisoryIn[], dates: readonly string[], now: Date, timeZone: string): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const a of alerts) {
    if (!WATER_EVENT.test(a.event)) continue
    if (a.ends !== null && a.ends.getTime() <= now.getTime()) continue
    const from = localDate(a.onset !== null && a.onset.getTime() > now.getTime() ? a.onset : now, timeZone)
    const to = a.ends === null ? from : localDate(new Date(a.ends.getTime() - 1), timeZone)
    for (const d of dates) {
      if (d < from || d > to) continue
      const list = out.get(d) ?? []
      if (!list.includes(a.event)) list.push(a.event)
      out.set(d, list)
    }
  }
  return out
}

/** POLISH-3 1: the day sheet's line for the NWS water alerts in force that day ("NWS: Small Craft Advisory"); none seen: null, never "clear". */
export const dayAlertLine = (names: readonly string[]): string | null => (names.length === 0 ? null : `NWS: ${names.join(', ')}`)

/** The size words under the tile's value: the body word left out when the value already says it in words ("Ankle high" over "ankle high · 8 s"). */
export function surfTileLine(value: string | null, line: string | null): string | null {
  if (value === null || line === null || /\d/.test(value)) return line
  const parts = line.split(' · ').filter((p) => p.toLowerCase() !== value.toLowerCase())
  return parts.length === 0 ? null : parts.join(' · ')
}
