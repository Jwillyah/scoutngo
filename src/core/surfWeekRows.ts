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
      value: `${d.call.words} · ${d.call.quality}`,
      detail: d.call.confidence === 'guess' ? `${windWords} · rough guess` : windWords,
    }
  })
}

/*
 * SURF › WEEK, THE BARS READ (Addendum 5, F3; 6 Dec 8:32 AM, Sandbridge set
 * beside Surfline's week). The bars were grey or coloured by size, with no
 * scale and no word on how good a day was. Now:
 *
 *   colour   by the day's quality, the Surf page pill's own mapping
 *            (surfQualityTone): Good the amber, Fair the teal, the rest plain.
 *   scale    a light y axis, 0 / 2 / 4 ft, the top the week's biggest high
 *            rounded up and never under 3 ft (surfRange.ts chartTopFt), at
 *            most three ticks (weekScale).
 *   label    each day its size and its quality word ("1–2" · "Fair").
 *   best     one day marked (bestWeekDay): the best quality on
 *            QUALITY_SCALE (Poor < Poor-Fair < Fair < Good; a chop call
 *            ranks under its plain word: "Poor · choppy" under "Poor",
 *            "Fair · textured" under "Fair"), then the bigger day by its
 *            biggest hour's middle, then the earlier day. A day the forecast
 *            did not call is never best; no called day, no mark.
 */

/** The class tone of a quality: the Surf page's pill (Good amber "firing", Fair teal "fun", the rest plain "small"). */
export type QualityTone = 'firing' | 'fun' | 'small'
export const surfQualityTone = (quality: string): QualityTone => (quality === 'Good' ? 'firing' : quality === 'Fair' ? 'fun' : 'small')

/** "Poor · choppy" → "Poor": the word a narrow column has room for. */
export const qualityWord = (quality: string): string => quality.split(' · ')[0]

const RANK = ['Poor', 'Poor-Fair', 'Fair', 'Good']
/** The rank of a quality on QUALITY_SCALE, two steps a word, a chop call one under its plain word; -1 for a word not on it. */
export function qualityRank(quality: string): number {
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
  return best
}

export interface WeekScale {
  /** The scale's top, whole feet: the week's biggest high rounded up, 3 ft or more. */
  topFt: number
  /** Each tick: feet, its share of the height (0 the foot, 1 the top) and its words ("0", "2", "4 ft": the unit on the top tick only). */
  ticks: { ft: number; share: number; text: string }[]
}

/** The tick steps, feet: the smallest that leaves at most three ticks (0 and two more). */
const STEPS = [2, 4, 5, 10, 20, 50]

/** The y axis for the week's bars, from each day's biggest high in feet (null: no call). */
export function weekScale(highsFt: readonly (number | null)[]): WeekScale {
  const topFt = chartTopFt(highsFt.filter((v): v is number => v !== null))
  const step = STEPS.find((s) => Math.floor(topFt / s) <= 2) ?? Math.ceil(topFt / 2)
  const fts: number[] = []
  for (let ft = 0; ft <= topFt; ft += step) fts.push(ft)
  return { topFt, ticks: fts.map((ft, i) => ({ ft, share: ft / topFt, text: i === fts.length - 1 ? `${ft} ft` : `${ft}` })) }
}
