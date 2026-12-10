/*
 * THE MARKER'S READOUT, AS WORDS (Batch DRONE, Section 3; board
 * docs/mockups/Map_Timeline_Wind.png). One marker on the map, the spot's by
 * default, moved by holding anywhere; the card beside it reads the layer at
 * the marker for the hour under the thumb:
 *
 *   wind    "9 kt NNW · gusts 13"
 *           "swell 0.7 ft 12 s ENE"           at sea only
 *           "Oceana airport 13 kt N · 1 h ago"  the nearest station, with its age
 *   tide    "2.4 ft · falling"
 *           "low 0.5 ft at 2:24 PM"
 *   clouds  "62% cloud"
 *
 * A value that is not known is a dash, never a zero (CLAUDE.md). The numbers
 * arrive already in the user's unit; times arrive already written by
 * src/core/timezone.ts. Nothing here says safe or clear.
 */
import { compassPoint } from './field.ts'
import { CALM_KT } from './markerWind.ts'
import { CALM_GLASSY_KT } from './surfCall.ts'
import { shortStationName } from './weatherMapRoute.ts'

const round = (v: number) => String(Math.round(v))

/*
 * NO SHORTHAND (SIMPLE-8, 3.4; 8 Dec the card said "5 kt SSW · g6" and
 * "2 kt · g2", and nobody reads "g6" as gusts to 6). The gusts are said in
 * words, "gusts 13"; gusts within GUST_SAY_SPREAD_KT of the wind are not
 * said at all ("5 kt SSW"), they add nothing; under CALM_KT the wind is
 * "Calm", the word the home and the Wind page say (src/lib/windNow.ts
 * windWords), with no direction and no gusts. Both rules in knots whatever
 * the user's unit: `unitPerKt` is one knot in that unit (1 for kt).
 */
export const GUST_SAY_SPREAD_KT = 3
/** Under CALM_KT (raw speed, in the user's unit with `unitPerKt` its knot). */
export const calmIn = (speed: number, unitPerKt = 1): boolean => speed / unitPerKt < CALM_KT
/** The gusts are worth a word: more than GUST_SAY_SPREAD_KT over the wind. */
export const gustSaid = (speed: number, gust: number | null, unitPerKt = 1): gust is number => gust !== null && Number.isFinite(gust) && (gust - speed) / unitPerKt > GUST_SAY_SPREAD_KT

/** "9 kt NNW · gusts 13", "5 kt SSW", "Calm", or "— kt" when the forecast did not say. */
export function windLine(speed: number | null, fromDeg: number | null, gust: number | null, unit: string, unitPerKt = 1): string {
  if (speed === null || !Number.isFinite(speed)) return `— ${unit}`
  if (calmIn(speed, unitPerKt)) return 'Calm'
  const dir = fromDeg === null ? '' : ` ${compassPoint(fromDeg)}`
  return `${round(speed)} ${unit}${dir}${gustSaid(speed, gust, unitPerKt) ? ` · gusts ${round(gust)}` : ''}`
}

/** "swell 0.7 ft 12 s ENE" (the way it comes from); null on land, where the sea forecast says nothing. */
export function swellLine(feet: number | null, periodS: number | null, fromDeg: number | null): string | null {
  if (feet === null || !Number.isFinite(feet)) return null
  return `swell ${feet.toFixed(1)} ft${periodS === null ? '' : ` ${round(periodS)} s`}${fromDeg === null ? '' : ` ${compassPoint(fromDeg)}`}`
}

/*
 * AT THE SPOT, THE CALL (Batch FIX, Section 3.3; 17 Nov 7:05 AM the map
 * said "swell 1.0 ft 3 s NE" beside a Surf page reading 44099's own parts).
 * With the marker on the spot the readout says the surf call for the hour
 * under the thumb, the one the home, the Surf page and the week say
 * (src/lib/useSurfNow.ts surfHourOf): "surf 1–2 ft · Poor · choppy".
 */
export function surfCallLine(call: { words: string; size: string; quality: string | null }): string {
  return `surf ${call.words} · ${call.quality ?? call.size}`
}

/*
 * OFF NOW (Batch SIMPLE-4, Section 2.5). An hour on the bar this far from now
 * is the forecast's alone: a station's reading, which is what it measured
 * now, does not stand for it and is not said beside it. The same hour the
 * one wind now stops standing for the bar's time (PlanMode's windHeadline).
 */
export const OFF_NOW_MS = 3_600_000
export function isOffNow(when: Date | null, now: Date): boolean {
  return when !== null && Math.abs(when.getTime() - now.getTime()) >= OFF_NOW_MS
}

/*
 * THE SEA LINE (Batch SIMPLE-4, Section 2.5; the map said "swell 0.3 ft" beside
 * a home Surf tile of "2–3 ft"). At the spot it is the surf call, the words the
 * home's Surf tile says (src/lib/useSurfNow.ts): the hour's call inside the
 * series, the day's call past it (the day's biggest hour, and it says so), and
 * a dash while the call is not in hand. It was a raw swell partition whenever
 * the bar was off now, because the call was only asked while the one wind now
 * stood for the bar's hour. Away from the spot there is no call: the swell at
 * the marker, at sea only.
 */
export interface CallWords {
  words: string
  size: string
  quality: string | null
}
export function seaLine(i: { atSpot: boolean; hourCall: CallWords | null; dayCall: CallWords | null; swell: { ft: number | null; s: number | null; fromDeg: number | null } | null }): string | null {
  if (i.atSpot) {
    if (i.hourCall !== null) return surfCallLine(i.hourCall)
    if (i.dayCall !== null) return `${surfCallLine(i.dayCall)} · day's peak`
    /* On land the sea says nothing and neither does this; at the coast, a dash, never the partition. */
    return i.swell === null ? null : 'surf —'
  }
  return i.swell === null ? null : swellLine(i.swell.ft, i.swell.s, i.swell.fromDeg)
}

/*
 * THE STATION LINE IN TWO PIECES (Batch 3D, Section 4.3; 17 Nov live, 390 px:
 * "14 / min ago"). The name is the part that may be cut ("Cape Henry"
 * becomes "Cape He…"); the reading and its age are not, a station's age is
 * what says whether to trust it (ux-rules 13). The card draws the name with
 * an ellipsis and the rest on one line that never breaks.
 */
export interface SplitLine {
  name: string
  rest: string
}

/** "Oceana airport" | "13 kt N · 1 h ago"; "calm" below a knot; "variable" when it gave no direction (SIMPLE-8, 3.4: never "var"). */
export function stationParts(id: string, speed: number | null, fromDeg: number | null, unit: string, age: string | null): SplitLine {
  const read = speed === null ? '—' : speed < 1 ? 'calm' : `${round(speed)} ${unit}${fromDeg === null ? ' variable' : ` ${compassPoint(fromDeg)}`}`
  return { name: id, rest: `${read}${age === null ? '' : ` · ${age}`}` }
}

/** "Oceana airport 13 kt N · 1 h ago". */
export function stationLine(id: string, speed: number | null, fromDeg: number | null, unit: string, age: string | null): string {
  const p = stationParts(id, speed, fromDeg, unit, age)
  return `${p.name} ${p.rest}`
}

/** One line of the card: words, or a name that may be cut beside the reading that may not. */
export interface ToneLine {
  text: string
  /** The style the line wears, when its place in the card is not what decides it. */
  tone: 'value' | 'second' | 'third'
}
export type ReadoutLine = string | SplitLine | ToneLine

/**
 * The wind's lines: "5 kt NNE · gusts 9" and, within 3 km of the spot where the
 * beach's facing is known, "cross-shore" on a line of its own, so neither
 * wraps mid-phrase ("cross-/shore here"). Calm has no side: a wind under
 * CALM_KT blows no way worth naming (the home's rule, src/core/homeDay.ts).
 */
/*
 * SIMPLE-8b, 1.12 (10 Dec: the map's readout "4 kt" beside Charts' "Calm"):
 * calm is the Wind page's calm, under CALM_WORD_KT (5 kt, src/core/windPage.ts
 * NOW_CALM_KT), decided from the same wind now. Between 3 and 5 kt the readout
 * says "Calm · 4 kt N" and no side, as Charts' rows do. `side` is the word the
 * At the beach card says (src/core/windPage.ts beachSideWord); the old three
 * ("cross" is "cross-shore") still read.
 */
export const CALM_WORD_KT = CALM_GLASSY_KT
export function windLines(speed: number | null, fromDeg: number | null, gust: number | null, unit: string, side: string | null, unitPerKt = 1): string[] {
  const head = windLine(speed, fromDeg, gust, unit, unitPerKt)
  if (head === 'Calm' || head.startsWith('—')) return [head]
  if (speed !== null && speed / unitPerKt < CALM_WORD_KT) return [`Calm · ${head}`]
  return side === null ? [head] : [head, side === 'cross' ? 'cross-shore' : side]
}

/*
 * THE STATION'S NAME, FIRST (SIMPLE-8, 3.4: station ids only in secondary
 * text, a name first). An airport is said by its place, "Oceana airport",
 * never "KNTU" (src/lib/nearWind.ts gives every screen this as the station's
 * label); a coastal station by its name, "Cape Henry". The id stays only
 * when no name is known.
 */
export function stationName(kind: 'airport' | 'coastal' | string, id: string, name: string | null | undefined): string {
  const n = shortStationName(name ?? '')
  if (n === '' || n === id) return id
  return kind === 'airport' ? `${n} airport` : n
}

/** "2.4 ft · falling" and "low 0.5 ft at 2:24 PM". `nextAt` is already a written clock. */
export function tideLines(feet: number | null, direction: 'rising' | 'falling' | 'slack' | null, next: { kind: 'high' | 'low'; feet: number; at: string } | null): string[] {
  const head = feet === null ? '— ft' : `${feet.toFixed(1)} ft${direction === null ? '' : ` · ${direction === 'slack' ? 'turning' : direction}`}`
  return next === null ? [head] : [head, `${next.kind} ${next.feet.toFixed(1)} ft at ${next.at}`]
}

/** "62% cloud" or "40% chance of rain"; a dash when not known. */
export function percentLine(pct: number | null, what: 'cloud' | 'rain'): string {
  const v = pct === null || !Number.isFinite(pct) ? '—' : `${round(Math.max(0, Math.min(100, pct)))}%`
  return what === 'cloud' ? `${v} cloud` : `${v} chance of rain`
}

/*
 * HIGH CLOUD ONLY IS NOT A COVERED SKY (Batch SIMPLE-7, S2.11; 7 Dec 5:02 PM
 * near Norfolk the clouds map said "100% cloud · high 100%" under a mostly
 * blue sky with thin cirrus and contrails). The model's high cloud % is how
 * much of the sky has some cirrus in it, not how much is covered: with no low
 * or mid deck (each under HIGH_ONLY_UNDER) it is "Thin high cloud · sky shows
 * through", never a total.
 */
export const HIGH_ONLY_UNDER = 25
export const THIN_HIGH_LINE = 'Thin high cloud · sky shows through'
/** The layers are high cloud only: low and mid under HIGH_ONLY_UNDER, high at or over it. */
export const highOnly = (low: number | null, mid: number | null, high: number | null): boolean =>
  low !== null && mid !== null && high !== null && low < HIGH_ONLY_UNDER && mid < HIGH_ONLY_UNDER && high >= HIGH_ONLY_UNDER
/** The clouds readout: "62% cloud" and the layers, or THIN_HIGH_LINE and the layers when only high cloud is there. */
export function cloudLines(total: number | null, layers: readonly [number | null, number | null, number | null] | null): string[] {
  const known = layers !== null && layers.every((v) => v !== null && Number.isFinite(v))
  const split = known ? [`low ${round(layers[0] as number)}% · mid ${round(layers[1] as number)}% · high ${round(layers[2] as number)}%`] : []
  if (known && highOnly(layers[0], layers[1], layers[2])) return [THIN_HIGH_LINE, ...split]
  return [percentLine(total, 'cloud'), ...split]
}

/*
 * THE TIMELINE'S WORDS FOR ONE HOUR OF CLOUD (SIMPLE-8, 1.5; 8 Dec: the label
 * said "Thin high cloud · sky shows through" and the bar's header under it
 * "100% cloud cover" for the same hour). The same rule as the readout
 * (highOnly): high cloud only is THIN_HIGH_LINE, in the same words; otherwise
 * "40% cloud cover"; the forecast silent, the words for that, never a zero.
 */
export function cloudHourLine(total: number | null | undefined, layers: readonly [number | null | undefined, number | null | undefined, number | null | undefined] | null): string {
  const [low, mid, high] = layers ?? [null, null, null]
  if (highOnly(low ?? null, mid ?? null, high ?? null)) return THIN_HIGH_LINE
  return total === null || total === undefined || !Number.isFinite(total) ? 'cloud cover: no data' : `${round(Math.max(0, Math.min(100, total)))}% cloud cover`
}

/*
 * WHERE THE READOUT SITS (Batch FIX, Section 2.3). Beside the marker, never on
 * it: to the right when the card fits there, to the left when it fits there,
 * and otherwise on the side with more room, narrowed to that room (its lines
 * wrap at a space then, never mid-word, ux-rules 4). The old rule put the card
 * at the screen's left edge when it fitted on neither side, which on a 390 px
 * phone is the middle of the screen, where the spot's marker usually is: the
 * card covered it. Up and down it is held inside the map; beside the marker it
 * can be anywhere up and down without touching it.
 */
export interface ReadoutIn {
  /** The marker's centre in the map's box, px. */
  px: number
  py: number
  /** The card's own size with nothing narrowing it, px. */
  w: number
  h: number
  /** The map's box, px. */
  boxW: number
  boxH: number
  /** From the marker's centre to the card's near edge (past the ring), and the screen edge kept clear. */
  gap: number
  edge: number
  /**
   * Batch 3D, Section 4.2: boxes in the map's box the card must keep off (the
   * layer chip, "Wind · Blend · surface", under the search): at 390 x 664
   * the card beside a marker near the top covered it.
   */
  avoid?: readonly Rect[]
  /**
   * Batch SIMPLE-2, Section 5.5: the bands at the top and the foot of the
   * map's box the card is held out of, px: the status bar's safe area and the
   * bar over the map at the top, the sheet with the timeline at the foot. The
   * card stays between them, beside the marker, whatever the marker's height
   * (0 when not given: the map's own edges).
   */
  top?: number
  bottom?: number
}

/** A box in the map's box, px. */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** Beside a box's edge, px: the card keeps this much clear of an obstacle. */
export const AVOID_PAD = 6

export interface ReadoutAt {
  x: number
  y: number
  side: 'right' | 'left'
  /** The width the card is held to when it does not fit at its own; null when it does. */
  maxWidth: number | null
}

export function readoutBeside(r: ReadoutIn): ReadoutAt {
  const roomRight = r.boxW - r.edge - (r.px + r.gap)
  const roomLeft = r.px - r.gap - r.edge
  const fitsRight = r.w <= roomRight
  const side: 'right' | 'left' = fitsRight || (r.w > roomLeft && roomRight >= roomLeft) ? 'right' : 'left'
  const room = Math.max(0, side === 'right' ? roomRight : roomLeft)
  const width = Math.min(r.w, room)
  const x = side === 'right' ? r.px + r.gap : r.px - r.gap - width
  const lo = (r.top ?? 0) + r.edge
  const hi = Math.max(lo, r.boxH - (r.bottom ?? 0) - r.h - r.edge)
  const y0 = Math.max(lo, Math.min(hi, r.py - r.h / 2))
  const y = clearOf(r.avoid ?? [], x, width, y0, r.h, lo, hi)
  return { x, y, side, maxWidth: r.w <= room ? null : room }
}

/*
 * The card's top edge kept off the obstacles it would overlap: the nearest
 * place to `y0`, above or below each one, that is still inside the map and
 * touches none of them. The card moves along its own side only, so it never
 * reaches the marker. Where nowhere is clear, it stays put.
 */
function clearOf(avoid: readonly Rect[], x: number, w: number, y0: number, h: number, lo: number, hi: number): number {
  const hits = (y: number) => avoid.some((o) => x < o.x + o.w && x + w > o.x && y < o.y + o.h + AVOID_PAD && y + h > o.y - AVOID_PAD)
  if (!hits(y0)) return y0
  const tries = avoid.flatMap((o) => [o.y + o.h + AVOID_PAD, o.y - AVOID_PAD - h]).filter((y) => y >= lo && y <= hi && !hits(y))
  if (tries.length === 0) return y0
  return tries.reduce((a, b) => (Math.abs(b - y0) < Math.abs(a - y0) ? b : a))
}
