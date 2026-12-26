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
 *   swell     up to three parts, the biggest heading for the beach (leadSwell) first
 */
import type { SwellPart } from '../core/surfReads.ts'
import { leadSwell } from '../core/surfReads.ts'
import { isCalmGlassy } from '../core/surfCall.ts'
import { bestWeekDay, surfQualityStep, type QualityStep } from '../core/surfWeekRows.ts'
import { formatHour } from '../core/timezone.ts'
import { localDate } from '../core/moonTimes.ts'
import { LEAN_BUOY_MAX_AGE_MS, type RangeHour } from './surfPageData.ts'
import { BARS_BEFORE_H, BARS_HOURS, stretchWords, type BestStretch } from './surfTapIn.ts'
import { compass } from './tideWords.ts'
import { callOf, sideWord, type SurfDay } from './useSurfNow.ts'
import type { SurfSea } from './useSurfSea.ts'
import { buoyFaceFt } from '../core/spotSkill.ts'
import { buoyVerdict, type BuoyVerdict } from '../core/buoyHeadline.ts'
import { buoyCard, type BuoyCard } from '../core/buoyCard.ts'
import { surfSizeWords } from '../core/surfSizeWords.ts'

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
 *
 * SIMPLE-8b, 1.12 (10 Dec: "Tuesday is the pick: 3–4 ft, Fair" over "possible
 * bigger swell Tue · models disagree · low confidence"): a pick the forecast
 * is not sure of, a day past the firm ones (the call's confidence 'guess') or
 * the day the swell watch flags (`watchDate`), is said as a maybe:
 * "Maybe Tuesday: 3–4 ft, Fair."
 */
export function summaryWords(best: BestStretch | null, bestHour: RangeHour | null, week: readonly SurfDay[], now: Date, timeZone: string, watchDate: string | null = null): { lead: string; pick: string | null } {
  const side = bestHour === null ? null : sideWord(bestHour)
  const lead = best === null ? 'No clean stretch with surf in the next 2 days.' : `Best ${stretchWords(best, now, timeZone)}, clean${side === null ? '' : ` and ${side}`}.`
  const p = weekPick(week)
  if (p === null || p.day.call === null) return { lead, pick: null }
  const name = p.index === 0 ? 'Today' : p.index === 1 ? 'Tomorrow' : weekday(p.day.date)
  const unsure = p.day.call.confidence === 'guess' || (watchDate !== null && p.day.date === watchDate)
  /* SIMPLE-8c, 6: the day's word is its best part, said with when it comes ("Good by afternoon", src/core/surfDayParts.ts). */
  const quality = p.day.bestWhen == null ? p.day.call.quality : `${p.day.call.quality} ${p.day.bestWhen}`
  return { lead, pick: unsure ? `Maybe ${name}: ${p.day.call.words}, ${quality}.` : `${name} is the pick: ${p.day.call.words}, ${quality}.` }
}

const ONSHORE = new Set(['onshore', 'cross-onshore'])
/* POLISH-3 3: the sides with the wind off the land, for "stays offshore all day". */
const OFFSHORE = new Set(['offshore', 'cross-offshore'])

/**
 * The wind's side now and, when it is not onshore now, the first hour within 24 h the series turns it onshore
 * ("turns onshore ~2 PM"). POLISH-3 3: `allDay` only when the side now and every forecast hour left in the
 * venue's day are offshore (or cross-offshore) and the series runs past the day's end; a day the forecast does
 * not cover to its end is never said to stay offshore.
 */
export function windTurn(series: readonly RangeHour[], now: Date, timeZone: string): { side: string | null; turn: string | null; allDay: boolean } {
  const sorted = [...series].sort((a, b) => a.at.getTime() - b.at.getTime())
  const cur = sorted.find((h) => Math.abs(h.at.getTime() - now.getTime()) <= HOUR / 2) ?? null
  const side = cur === null ? null : sideWord(cur)
  if (side === null || ONSHORE.has(side)) return { side, turn: null, allDay: false }
  const next = sorted.find((h) => h.at.getTime() > now.getTime() + HOUR / 2 && h.at.getTime() <= now.getTime() + 24 * HOUR && ONSHORE.has(sideWord(h) ?? ''))
  /* The series' hours sit at half past; the turn is said at the hour it begins. */
  const turn = next === undefined ? null : `turns ${sideWord(next)} ~${formatHour(new Date(next.at.getTime() - HOUR / 2), timeZone)}`
  const today = localDate(now, timeZone)
  const rest = sorted.filter((h) => h.at.getTime() > now.getTime() + HOUR / 2 && localDate(h.at, timeZone) === today)
  const covered = sorted.some((h) => h.at.getTime() > now.getTime() && localDate(h.at, timeZone) !== today)
  const allDay = turn === null && OFFSHORE.has(side) && covered && rest.every((h) => OFFSHORE.has(sideWord(h) ?? ''))
  return { side, turn, allDay }
}

/** Up to three parts of the sea, the swell that matters first (POLISH-3 3: src/core/surfReads.ts leadSwell, the biggest heading for the beach), then the rest biggest first. */
export function swellRows(parts: readonly SwellPart[], facing: number | null = null): SwellPart[] {
  const lead = leadSwell([...parts], facing) ?? null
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
/*
 * CALM CLAIMS NO SIDE (SIMPLE-8b, 1.12; 10 Dec 8:47 AM: "Calm · offshore").
 * Under CALM_GLASSY_KT the side of the beach a wind blows from means nothing
 * (src/core/surfCall.ts isCalmGlassy), so the tile no longer prints it after
 * "Calm": it says where the light air comes from instead, "Calm · light W",
 * or "Calm" alone when the calm has no direction. `side` is the side the tile
 * prints after the lead; null: none.
 */
/*
 * SAID ONCE (SIMPLE-8c, 6; the tile read "Calm · light N" and "4 kt N" under
 * it). Under CALM_GLASSY_KT the lead carries the speed itself, "Calm · 4 kt
 * N", and the small line only the turn, when there is one. With no speed
 * known the lead keeps "Calm · light N" (or "Calm"), and the small line says
 * "under 5 kt".
 */
export interface WindTileWords {
  /** "Calm · 4 kt N" (or "Calm · light W", "Calm" with no speed) under CALM_GLASSY_KT; null: the speed leads. */
  lead: string | null
  /** The side after the lead ("offshore"); null under CALM_GLASSY_KT or when not known. */
  side: string | null
  small: string
}
/** POLISH-3 3: the wind card's line when the wind stays off the land for the rest of the day (windTurn's allDay). */
export const STAYS_OFFSHORE = 'stays offshore all day'
export function windTileWords(windKt: number | null, speed: string | null, side: string | null, turn: string | null, facing: number | null, fromDeg: number | null = null, station: string | null = null, allDay = false): WindTileWords {
  if (windKt === null || !Number.isFinite(windKt)) return { lead: null, side, small: 'the forecast did not say' }
  if (isCalmGlassy(windKt)) {
    /* Under half a knot the speed would say "0 kt": "Calm" says it. */
    if (speed !== null && speed !== '' && windKt >= 0.5) return { lead: `Calm · ${speed}`, side: null, small: turn ?? '' }
    return { lead: fromDeg === null || !Number.isFinite(fromDeg) ? 'Calm' : `Calm · light ${compass(fromDeg)}`, side: null, small: turn ?? 'under 5 kt' }
  }
  /* POLISH-3 3: whose wind and when it turns, "Cape Henry · turns onshore ~2 PM". */
  if (turn !== null) return { lead: null, side, small: station === null ? turn : `${station} · ${turn}` }
  if (side === null) return { lead: null, side, small: facing === null ? 'the beach’s facing not known' : 'the forecast gave no direction' }
  /*
   * SIMPLE-8d-1d 1 (found 14 Dec, 4): "cross-onshore" over "onshore now" on one card. The side is said once, in
   * the one wordset (src/core/coastFacing.ts windSide); the line under it says when and whose: "now · Cape Henry".
   */
  if (ONSHORE.has(side)) return { lead: null, side, small: station === null ? 'now' : `now · ${station}` }
  /* POLISH-3 3 ("Cape Henry · no onshore turn" read as a missing fact): offshore for the rest of the day, said so; otherwise no onshore turn, as before. */
  if (allDay) return { lead: null, side, small: station === null ? STAYS_OFFSHORE : `${station} · ${STAYS_OFFSHORE}` }
  return { lead: null, side, small: station === null ? 'no onshore turn in 24 h' : `${station} · no onshore turn` }
}

/*
 * THE BUOY AGAINST THE RANGE THE HEADER PRINTS (SIMPLE-8b, 1.12; 10 Dec 8:47
 * AM: "≈ 1.5 ft at this beach · bigger than forecast" under a header of 1–2
 * ft). SIMPLE-8, 1.2 set the buoy's beach number against the forecast's range
 * "for the same hour": the series hour within half an hour of the reading.
 * But the live buoy leans the forecast only from a quarter hour before its
 * reading on (src/core/surfNowcast.ts surfLeanWeight), and buoys post 20 to
 * 50 minutes late: a reading at 8:50 found the 8:30 hour, which is not
 * leaned, the raw model's 0–1, while the header printed the leaned 1–2 of the
 * hour now. One page, two ranges. Now, while the reading is fresh enough to
 * lean the surf (LEAN_BUOY_MAX_AGE_MS), it is set against the range the
 * header prints (today's call); an older reading against its own hour's call,
 * as before. Null when neither is known.
 */
export function buoyAgainst(week: readonly SurfDay[], series: readonly RangeHour[], buoyAt: Date, now: Date): { lowFt: number; highFt: number } | null {
  const a = buoyAgainstCall(week, series, buoyAt, now)
  return a === null ? null : { lowFt: a.lowFt, highFt: a.highFt }
}

/** buoyAgainst's range with its size said as the header says it (src/core/surfSizeWords.ts surfSizeWords): "2–3 ft". */
function buoyAgainstCall(week: readonly SurfDay[], series: readonly RangeHour[], buoyAt: Date, now: Date): { lowFt: number; highFt: number; words: string | null } | null {
  const head = week[0]?.call ?? null
  const age = now.getTime() - buoyAt.getTime()
  if (head !== null && Number.isFinite(age) && age <= LEAN_BUOY_MAX_AGE_MS && age >= -HOUR) return { lowFt: head.lowFt, highFt: head.highFt, words: surfSizeWords(week[0]?.hour?.centerFt, head.words) }
  const there = series.find((h) => Math.abs(h.at.getTime() - buoyAt.getTime()) <= HOUR / 2) ?? null
  const c = callOf(there, 0)
  return c === null ? null : { lowFt: c.lowFt, highFt: c.highFt, words: surfSizeWords(there?.centerFt, c.words) }
}

/*
 * THE BUOY AGAINST THE FORECAST, ONE ANSWER (SIMPLE-8d-2h, 5). The Surf page's
 * buoy tile, its "More details" buoy card and the Buoys page all print this:
 * the read's own buoy at the read's own facing and factor (the Surf page's
 * reckoning), against buoyAgainst's range, the verdict decided once in
 * src/core/buoyHeadline.ts buoyVerdict. Null with no buoy reading or no beach
 * number (no facing, no period).
 */
export function buoyVsForecastNow(read: { week: readonly SurfDay[]; series: readonly RangeHour[]; sea: Pick<SurfSea, 'buoy' | 'facing' | 'factor'> }, now: Date): (BuoyVerdict & { buoyId: string; card: BuoyCard }) | null {
  const b = read.sea.buoy
  if (b === null || b.status !== 'ok') return null
  const face = buoyFaceFt(b, read.sea.facing, read.sea.factor ?? undefined)
  if (face === null) return null
  /* POLISH-3 0: a buoy whose sea mostly heads away from this beach (src/core/buoyCard.ts speaks) is not set against the forecast: no word. */
  const card = buoyCard(b, read.sea.facing)
  const v = buoyVerdict(face, buoyAgainstCall(read.week, read.series, b.at, now))
  return { ...v, word: card.speaks ? v.word : null, buoyId: b.buoy.id, card }
}
