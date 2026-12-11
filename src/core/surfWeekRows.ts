/*
 * SURF › WEEK, ONE ROW A DAY (Batch SIMPLE-4, Section 5.4). The Week tab drew
 * the seven bars and nothing under them: half the phone empty, and no wind
 * and no quality for any day. Under the bars now, a row for each day, from
 * the same day read the bars draw (src/lib/useSurfNow.ts SurfDay: the day's
 * biggest hour and its call):
 *
 *   Tue   1–2 ft · Fair        8 kt offshore
 *
 * The size and the quality are the call's (src/core/surfCall.ts), the wind
 * that hour's, on the water. A day with no forecast is a dash and says so,
 * never a zero. Days past SURF_SURE_DAYS say "rough guess", as the call is.
 */
import { chartTopFt } from './surfRange.ts'

export interface WeekDayIn {
  /** yyyy-mm-dd, the spot's day. */
  date: string
  /** The wind at the day's biggest hour, knots on the water; null when the forecast gave none. */
  windKt: number | null
  /** "offshore", "cross-shore", …; null when not known. */
  side: string | null
  call: { words: string; quality: string; confidence: 'firm' | 'guess' } | null
  /** SIMPLE-8c, 6: when the day's best part comes ("by afternoon", src/core/surfDayParts.ts bestWhen); absent or null: not said. */
  when?: string | null
}

export interface WeekRow {
  label: string
  value: string
  detail: string
}

const weekday = (date: string) => new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))

/** One row a day, in order; `wind` says a speed in the user's unit ("8 kt"). */
export function surfWeekRows(days: readonly WeekDayIn[], wind: (kt: number) => string): WeekRow[] {
  return days.map((d) => {
    if (d.call === null) return { label: weekday(d.date), value: '—', detail: 'the forecast did not say' }
    const windWords = d.windKt === null ? 'wind not forecast' : [wind(d.windKt), d.side].filter((x) => x !== null && x !== '').join(' ')
    return {
      label: weekday(d.date),
      value: `${d.call.words} · ${d.call.quality}${d.when == null ? '' : ` ${d.when}`}`,
      detail: d.call.confidence === 'guess' ? `${windWords} · rough guess` : windWords,
    }
  })
}

/*
 * SURF › WEEK, THE BARS READ (Addendum 5, F3; 6 Dec 8:32 AM, Sandbridge set
 * beside Surfline's week). The bars were grey or coloured by size, with no
 * scale and no word on how good a day was. Now:
 *
 *   colour   by the day's quality step (surfQualityStep; SIMPLE-7, S2.3:
 *            five colours, one source, below).
 *   scale    a light y axis, 0 / 1 / 2 / 3 ft, the top the week's biggest high
 *            rounded up and never under 3 ft (surfRange.ts chartTopFt), at
 *            most five ticks, every foot under 4 ft (weekScale).
 *   label    each day its size and its quality word ("1–2" · "Fair").
 *   best     one day marked (bestWeekDay): the best quality on
 *            QUALITY_SCALE (Poor < Poor-Fair < Fair < Good; a chop call
 *            ranks under its plain word: "Poor · choppy" under "Poor",
 *            "Fair · textured" under "Fair"), then the bigger day by its
 *            biggest hour's middle, then the earlier day. A day the forecast
 *            did not call is never best; no called day, no mark; every called
 *            day the same quality, no mark (SIMPLE-7b).
 */

/*
 * THE QUALITY COLOURS, ONE SOURCE (SIMPLE-7, S2.3; mockup surf_A.png). Five
 * steps, the same on the home's Surf tile, the Surf page's hours, its week
 * and its legend:
 *
 *   1 Very poor  red      "Poor · choppy" (the chop call, under plain Poor),
 *                          and "Very poor" (under a foot, SIMPLE-8c)
 *   2 Poor       orange   "Poor"
 *   3 Poor–fair  yellow   "Poor-Fair"
 *   4 Fair       green    "Fair", and "Fair · textured" (the word it prints is Fair)
 *   5 Good       blue     "Good"
 *
 * The step is worked here and nowhere else; its colour is the token
 * --sq-<step> (src/styles/tokens.css), applied by src/styles/surf-quality.css
 * through data-sq="<step>" and nothing else. A word not on the scale (no
 * call) has no step and no colour, never a made-up one.
 */
export type QualityStep = 1 | 2 | 3 | 4 | 5
export const SURF_QUALITY_STEPS: readonly { step: QualityStep; word: string; token: string }[] = [
  { step: 1, word: 'Very poor', token: '--sq-1' },
  { step: 2, word: 'Poor', token: '--sq-2' },
  { step: 3, word: 'Poor–fair', token: '--sq-3' },
  { step: 4, word: 'Fair', token: '--sq-4' },
  { step: 5, word: 'Good', token: '--sq-5' },
]
/* SIMPLE-8c, 6: "Very poor", a face under a foot (src/core/surfCall.ts VERY_POOR_UNDER_FT), is the first step too. */
const STEP_OF: Record<string, QualityStep> = { 'Very poor': 1, 'Poor · choppy': 1, Poor: 2, 'Poor-Fair': 3, 'Fair · textured': 4, Fair: 4, Good: 5 }
/** The step of a quality (surfCall's words); null for none. */
export const surfQualityStep = (quality: string | null | undefined): QualityStep | null => (quality == null ? null : (STEP_OF[quality] ?? null))
/** The step's word ("Poor–fair"). */
export const stepWord = (step: QualityStep): string => SURF_QUALITY_STEPS[step - 1].word

/** The tone of a quality, as a class and data-tone: "q1" … "q5", "none" off the scale (surfQualityStep). */
export type QualityTone = `q${QualityStep}` | 'none'
export const surfQualityTone = (quality: string): QualityTone => {
  const s = surfQualityStep(quality)
  return s === null ? 'none' : `q${s}`
}

/** "Poor · choppy" → "Poor": the word a narrow column has room for. */
export const qualityWord = (quality: string): string => quality.split(' · ')[0]

const RANK = ['Poor', 'Poor-Fair', 'Fair', 'Good']
/** The rank of a quality on QUALITY_SCALE, two steps a word, a chop call one under its plain word; -1 for a word not on it. */
export function qualityRank(quality: string): number {
  /* SIMPLE-8c, 6: "Very poor" ranks with the chop call, the first step. */
  if (quality === 'Very poor') return 0
  const i = RANK.indexOf(qualityWord(quality))
  if (i < 0) return -1
  return i * 2 + (quality.includes(' · ') ? 0 : 1)
}

export interface BestDayIn {
  /** The day's call quality; null when the forecast did not call the day. */
  quality: string | null
  /** The middle of the day's biggest hour, feet; null when not known. */
  centerFt: number | null
}

/** The index of the week's best day (see above), or null when no day was called. Ties go to the earliest day. */
export function bestWeekDay(days: readonly BestDayIn[]): number | null {
  let best: number | null = null
  for (let i = 0; i < days.length; i += 1) {
    const q = days[i].quality
    if (q === null || qualityRank(q) < 0) continue
    if (best === null) {
      best = i
      continue
    }
    const dr = qualityRank(q)
    const br = qualityRank(days[best].quality ?? '')
    if (dr > br || (dr === br && (days[i].centerFt ?? -1) > (days[best].centerFt ?? -1))) best = i
  }
  /*
   * SIMPLE-7b, item 2 (8 Dec, 7:56 AM: "Best" on Saturday among seven days of
   * 0–1 ft Poor). A best day is one better than another; when every called
   * day is the same quality there is none, and no mark and no "pick".
   */
  const ranks = new Set(days.filter((d) => d.quality !== null && qualityRank(d.quality) >= 0).map((d) => qualityRank(d.quality ?? '')))
  if (ranks.size < 2 || best === null) return null
  /*
   * SIMPLE-8b, 1.4 (9 Dec: "Tuesday is the pick: 1–2 ft, Poor-Fair" when today
   * was the same 1–2 ft Poor-Fair; a Poor day elsewhere in the week made the
   * ranks differ). A pick is a day that beats the day it is read against by
   * PICK_MIN_STEPS quality step (surfQualityStep, the five colours) or
   * PICK_MIN_FT of its biggest hour's middle: today, or, when today is the
   * best, the next best day. Not that much better: no pick, no mark.
   */
  const ref = best !== 0 && days[0] !== undefined && days[0].quality !== null && qualityRank(days[0].quality) >= 0 ? 0 : runnerUp(days, best)
  if (ref === null) return best
  const stepGap = (surfQualityStep(days[best].quality) ?? 0) - (surfQualityStep(days[ref].quality) ?? 0)
  const ftGap = (days[best].centerFt ?? Number.NaN) - (days[ref].centerFt ?? Number.NaN)
  return stepGap >= PICK_MIN_STEPS || (stepGap >= 0 && ftGap >= PICK_MIN_FT - 1e-9) ? best : null
}

/** A pick beats the day it is read against by this many quality steps, or by PICK_MIN_FT. */
export const PICK_MIN_STEPS = 1
export const PICK_MIN_FT = 1

/** The best called day other than `skip`, by bestWeekDay's own order; null when none. */
function runnerUp(days: readonly BestDayIn[], skip: number): number | null {
  let out: number | null = null
  for (let i = 0; i < days.length; i += 1) {
    const q = days[i].quality
    if (i === skip || q === null || qualityRank(q) < 0) continue
    if (out === null) {
      out = i
      continue
    }
    const dr = qualityRank(q)
    const br = qualityRank(days[out].quality ?? '')
    if (dr > br || (dr === br && (days[i].centerFt ?? -1) > (days[out].centerFt ?? -1))) out = i
  }
  return out
}

export interface WeekScale {
  /** The scale's top, whole feet: the week's biggest high rounded up, 3 ft or more. */
  topFt: number
  /** Each tick: feet, its share of the height (0 the foot, 1 the top) and its words ("0", "2", "4 ft": the unit on the top tick only). */
  ticks: { ft: number; share: number; text: string }[]
}

/*
 * The tick steps, feet: the smallest that leaves at most five ticks (0 and
 * four more). SIMPLE-7b, item 2: a week of small surf reads 0 / 1 / 2 / 3 ft,
 * every foot, not 0 and 2 (the three-tick rule of SIMPLE-5 F3 left a 0–1 ft
 * week against one gridline).
 */
const STEPS = [1, 2, 4, 5, 10, 20, 50]
export const MAX_WEEK_TICKS = 5

/** The y axis for the week's bars, from each day's biggest high in feet (null: no call). */
export function weekScale(highsFt: readonly (number | null)[]): WeekScale {
  const topFt = chartTopFt(highsFt.filter((v): v is number => v !== null))
  const step = STEPS.find((s) => Math.floor(topFt / s) <= MAX_WEEK_TICKS - 1) ?? Math.ceil(topFt / (MAX_WEEK_TICKS - 1))
  const fts: number[] = []
  for (let ft = 0; ft <= topFt; ft += step) fts.push(ft)
  return { topFt, ticks: fts.map((ft, i) => ({ ft, share: ft / topFt, text: i === fts.length - 1 ? `${ft} ft` : `${ft}` })) }
}
