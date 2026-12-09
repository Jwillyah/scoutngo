/*
 * THE SURF PAGE, "SKY GLASS" (SIMPLE-7, S2.3; mockup docs/mockups/simple7/
 * surf_A.png): the words and the picks the page shows, worked from the ONE
 * surf read (src/lib/useSurfNow.ts) and nothing else. Every number here is
 * one the read already holds; where it holds none, a dash or no line, never
 * a zero and never a guess.
 *
 *   hours     the next 24 hours, each its call's quality step
 *             (src/core/surfWeekRows.ts surfQualityStep), the one colour source
 *   summary   one plain sentence (the one surf window, src/lib/surfTapIn.ts
 *             surfWindow) and the week's pick (bestWeekDay)
 *   wind      the side now and the first hour it turns onshore, from the series
 *   swell     up to three parts, the one that drives the call (swellOf) first
 */
import type { SwellPart } from '../core/surfReads.ts'
import { swellOf } from '../core/surfReads.ts'
import { isCalmGlassy } from '../core/surfCall.ts'
import { bestWeekDay, surfQualityStep, type QualityStep } from '../core/surfWeekRows.ts'
import { formatShortHour } from '../core/timezone.ts'
import type { RangeHour } from './surfPageData.ts'
import { BARS_BEFORE_H, BARS_HOURS, stretchWords, type BestStretch } from './surfTapIn.ts'
import { callOf, sideWord, type SurfDay } from './useSurfNow.ts'

const HOUR = 3_600_000

export interface GlassHour {
  at: Date
  ft: number
  /** The hour's quality step; null when the call has none. */
  step: QualityStep | null
}

/** The 24 hours from an hour before now (the same span as the tap-in bars, src/lib/surfTapIn.ts surfBars), each with its step. */
export function glassHours(series: readonly RangeHour[], now: Date): { from: Date; to: Date; hours: GlassHour[] } {
  const from = new Date(Math.floor(now.getTime() / HOUR) * HOUR - BARS_BEFORE_H * HOUR)
  const to = new Date(from.getTime() + BARS_HOURS * HOUR)
  const hours = series
    .filter((h) => h.at.getTime() >= from.getTime() && h.at.getTime() < to.getTime())
    .map((h) => ({ at: h.at, ft: h.centerFt, step: surfQualityStep(callOf(h, 0)?.quality ?? null) }))
  return { from, to, hours }
}

/** Whole-foot ticks for a 0…top axis: 0, 1, 2, 3 under 4 ft, else every 2 ft. */
export function footTicks(topFt: number): number[] {
  const step = topFt <= 4 ? 1 : 2
  const out: number[] = []
  for (let ft = 0; ft <= topFt + 1e-9; ft += step) out.push(ft)
  return out
}

const weekday = (date: string) => new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))

/** The week's pick: the best day (src/core/surfWeekRows.ts bestWeekDay) and its call; null when no day was called. */
export function weekPick(week: readonly SurfDay[]): { index: number; day: SurfDay } | null {
  const i = bestWeekDay(week.map((d) => ({ quality: d.call?.quality ?? null, centerFt: d.hour?.centerFt ?? null })))
  return i === null || week[i]?.call == null ? null : { index: i, day: week[i] }
}

/**
 * The summary: one sentence on the window, then the pick.
 *   "Best 10a–12p, clean and offshore. Tuesday is the pick: 3–4 ft, Fair."
 * With no window: "No clean stretch with surf in the next 2 days." With no
 * pick, the pick sentence is left out.
 */
export function summaryWords(best: BestStretch | null, bestHour: RangeHour | null, week: readonly SurfDay[], now: Date, timeZone: string): { lead: string; pick: string | null } {
  const side = bestHour === null ? null : sideWord(bestHour)
  const lead = best === null ? 'No clean stretch with surf in the next 2 days.' : `Best ${stretchWords(best, now, timeZone)}, clean${side === null ? '' : ` and ${side}`}.`
  const p = weekPick(week)
  if (p === null || p.day.call === null) return { lead, pick: null }
  const name = p.index === 0 ? 'Today' : p.index === 1 ? 'Tomorrow' : weekday(p.day.date)
  return { lead, pick: `${name} is the pick: ${p.day.call.words}, ${p.day.call.quality}.` }
}

const ONSHORE = new Set(['onshore', 'cross-onshore'])

/** The wind's side now and, when it is not onshore now, the first hour within 24 h the series turns it onshore ("onshore by 6 PM"). */
export function windTurn(series: readonly RangeHour[], now: Date, timeZone: string): { side: string | null; turn: string | null } {
  const sorted = [...series].sort((a, b) => a.at.getTime() - b.at.getTime())
  const cur = sorted.find((h) => Math.abs(h.at.getTime() - now.getTime()) <= HOUR / 2) ?? null
  const side = cur === null ? null : sideWord(cur)
  if (side === null || ONSHORE.has(side)) return { side, turn: null }
  const next = sorted.find((h) => h.at.getTime() > now.getTime() + HOUR / 2 && h.at.getTime() <= now.getTime() + 24 * HOUR && ONSHORE.has(sideWord(h) ?? ''))
  /* The series' hours sit at half past; the turn is said at the hour it begins. */
  return { side, turn: next === undefined ? null : `${sideWord(next)} by ${formatShortHour(new Date(next.at.getTime() - HOUR / 2), timeZone)}` }
}

/** Up to three parts of the sea, the one that drives the call (swellOf) first, then the rest biggest first. */
export function swellRows(parts: readonly SwellPart[], facing: number | null = null): SwellPart[] {
  const lead = swellOf([...parts], facing) ?? null
  const rest = parts.filter((p) => p !== lead).sort((a, b) => b.ft - a.ft)
  return (lead === null ? rest : [lead, ...rest]).slice(0, 3)
}

/** Where the wind blows TO, degrees: the arrow's bearing (from + 180). */
export const blowsTo = (fromDeg: number): number => (((fromDeg + 180) % 360) + 360) % 360

/*
 * THE WEEK'S SIZE LABELS NEVER MEET (SIMPLE-7b, item 2). Each day's "1–2"
 * sits centred in its column; a label wider than its column less a gap is
 * squeezed to fit (SVG textLength), never let run into the next day's. The
 * width is an estimate on the safe side: 0.62 em a character (digits and the
 * en dash are narrower in the UI's numerals).
 */
export const WEEK_LABEL_EM = 0.62
export const WEEK_LABEL_GAP = 4
/** The length to squeeze a label to, or null when it fits its column as it is. */
export function weekLabelFit(text: string, colPx: number, fontPx: number): number | null {
  const room = colPx - WEEK_LABEL_GAP
  return text.length * fontPx * WEEK_LABEL_EM <= room ? null : Math.max(1, room)
}

/*
 * THE TAB FOLLOWS THE PAGE (SIMPLE-8, 1.3; 8 Dec 3:43 PM: "Cams" lit while the
 * page showed the Surf view). Surf, Week and Cams are places on one scroll,
 * and the lit tab was only ever set by a tap: tap Cams, scroll back up by
 * hand, and Cams stayed lit over the Surf view. Now the scroll decides: the
 * last place whose top has reached the reading line (TAB_LINE of the view
 * down from its top) is the lit tab; at the very end of the scroll, a place
 * whose top is on screen (it cannot rise further) wins. Nothing reached:
 * the first.
 *
 *   tops    each place's top, px, from the top of the scroll's view (above it: negative), page order
 *   viewH   the view's height, px
 *   atEnd   scrolled to the end (and not still at the start)
 */
export const TAB_LINE = 0.3
export function tabAtScroll<T extends string>(tops: readonly { tab: T; top: number }[], viewH: number, atEnd: boolean): T | null {
  if (tops.length === 0) return null
  let lit = tops[0].tab
  for (const p of tops) {
    if (!Number.isFinite(p.top)) continue
    if (p.top <= viewH * TAB_LINE || (atEnd && p.top < viewH)) lit = p.tab
  }
  return lit
}

/*
 * THE WIND TILE'S WORDS (SIMPLE-8, 1.2; 8 Dec: "3 kt · the side not known",
 * "0 kt · the side not known"). Under CALM_KT (3 kt) the one wind drops its
 * direction (src/core/markerWind.ts calmDirection: calm has no direction),
 * leanHourly writes that into the hour the surf read takes its side from, and
 * the tile said it did not know a side it had no use for. Under
 * CALM_GLASSY_KT (5 kt, the surf call's "Calm · glassy" and the home Wind
 * tile's "Calm ·", src/core/homeDay.ts windCalmSide) the tile leads with
 * "Calm", the side after it when the read has one; the speed goes to the
 * small line. From 5 kt the side is the read's (the beach's facing against
 * the wind), and when there is none the small line says which is missing.
 */
export interface WindTileWords {
  /** "Calm" under CALM_GLASSY_KT; null: the speed leads. */
  lead: string | null
  small: string
}
export function windTileWords(windKt: number | null, speed: string | null, side: string | null, turn: string | null, facing: number | null): WindTileWords {
  if (windKt === null || !Number.isFinite(windKt)) return { lead: null, small: 'the forecast did not say' }
  if (isCalmGlassy(windKt)) return { lead: 'Calm', small: [speed, turn].filter((x) => x !== null).join(' · ') || 'under 5 kt' }
  if (turn !== null) return { lead: null, small: turn }
  if (side === null) return { lead: null, small: facing === null ? 'the beach’s facing not known' : 'the forecast gave no direction' }
  return { lead: null, small: ONSHORE.has(side) ? 'onshore now' : 'no onshore turn in 24 h' }
}
