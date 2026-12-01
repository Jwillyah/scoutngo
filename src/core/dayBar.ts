import { barTicks, HOUR_MS, KT_PER_MPS, type BarSpan, type WindHour } from './layerTimeline.ts'
import { wallClock } from './timezone.ts'

/*
 * THE DAY BAR'S ARITHMETIC (Batch SIMPLE-3, Section 5b; board Wind_Bar_8).
 *
 * The map's timeline shows ONE day of hourly bars under day tabs, not five
 * days squeezed into one strip. Everything numeric about that is here: which
 * hours are a day, the tab's maximum, the hour under a finger, the pull past
 * an edge that changes the day, the arrows' cadence and where the drone
 * limit's words go. src/components/LayerTimeline.tsx only draws it.
 */

/** A day with a top wind under this is called "calm" on its tab: 5 kt, the same line the surf words use for glassy. */
export const DAY_CALM_KT = 5
/** A direction arrow every third hour of the day (00, 03, … 21 at the spot). */
export const DAY_ARROW_EVERY_H = 3
/** A label under the bars every sixth hour. */
export const DAY_LABEL_EVERY_H = 6
/** A drag that ends this many px past the bars' edge moves to the next or previous day. */
export const EDGE_SWIPE_PX = 28

export interface BarDay {
  /** Index into the bar's hours of the day's first hour, and one past its last. */
  from: number
  to: number
  /** Midnight at the spot, the instant the day starts. */
  at: Date
}

/** The days on the bar, from the hours: today (it may be cut short at the bar's start) to the last. Their length follows the clock changes (23, 24, 25 h). */
export function barDays(span: BarSpan, timeZone: string): BarDay[] {
  const { days } = barTicks(span, timeZone)
  const edges = days.map((d) => Math.round(d.x * span.hours))
  const out: BarDay[] = []
  const first = edges[0] ?? span.hours
  if (first > 0) out.push({ from: 0, to: first, at: span.from })
  for (let k = 0; k < edges.length; k += 1) out.push({ from: edges[k], to: edges[k + 1] ?? span.hours, at: days[k].at })
  return out
}

/** The day an hour of the bar falls in, or -1 when none. */
export function dayOfHour(days: readonly BarDay[], i: number): number {
  return days.findIndex((d) => i >= d.from && i < d.to)
}

export interface DayTab {
  /** The day's strongest hour, m/s, null when no hour of it has a reading. */
  maxMps: number | null
  /** True under DAY_CALM_KT, false at or over it, null when unknown (a dash, never "calm"). */
  calm: boolean | null
}

/** Each day's tab: its top wind from the hours (the speed, not the gust) and whether that is calm. */
export function dayTabs(mps: readonly (number | null)[], days: readonly BarDay[]): DayTab[] {
  return days.map((d) => {
    let max: number | null = null
    for (let i = d.from; i < Math.min(d.to, mps.length); i += 1) {
      const v = mps[i]
      if (v !== null && v !== undefined && Number.isFinite(v) && (max === null || v > max)) max = v
    }
    return { maxMps: max, calm: max === null ? null : max * KT_PER_MPS < DAY_CALM_KT }
  })
}

/** The hour under a finger across `n` hours drawn `width` px wide from the left edge, held to the day. */
export function hourIndexAt(x: number, width: number, n: number): number {
  if (n <= 0) return 0
  const f = x / Math.max(1, width)
  return Math.max(0, Math.min(n - 1, Math.floor(f * n)))
}

/** -1 (previous day), 1 (next day) or 0: the finger is more than `margin` px past an edge of the bars. */
export function edgeSwipe(x: number, width: number, margin: number = EDGE_SWIPE_PX): -1 | 0 | 1 {
  if (x < -margin) return -1
  if (x > width + margin) return 1
  return 0
}

/** The hour a tapped or swiped-to day opens on: the same hour of the day as before, held to the day's own hours. Returns an index into the bar. */
export function sameHourIn(day: BarDay, hourOfDay: number): number {
  return day.from + Math.max(0, Math.min(day.to - day.from - 1, hourOfDay))
}

/** Where a day's hour (0 to n-1 of n) is centred along the bars, 0 to 1. */
export const hourCentre = (h: number, n: number): number => (h + 0.5) / Math.max(1, n)

export interface DayArrow {
  /** The hour's centre along the day's bars. */
  x: number
  /** Where it blows TO, degrees: the arrow points downwind (FROM + 180). */
  toDeg: number
}

/** Arrows for one day only, every DAY_ARROW_EVERY_H hours of the spot's clock. `hours[i]` is span.from + i h. */
export function dayArrows(hours: readonly WindHour[], day: BarDay, span: BarSpan, timeZone: string): DayArrow[] {
  const out: DayArrow[] = []
  const n = day.to - day.from
  for (let k = 0; k < n; k += 1) {
    const from = hours[day.from + k]?.fromDeg
    if (from === null || from === undefined || !Number.isFinite(from)) continue
    const h = wallClock(new Date(span.from.getTime() + (day.from + k) * HOUR_MS), timeZone)?.hour
    if (h === undefined || h % DAY_ARROW_EVERY_H !== 0) continue
    out.push({ x: hourCentre(k, n), toDeg: (((from + 180) % 360) + 360) % 360 })
  }
  return out
}

/** The hours to name under the bars: every DAY_LABEL_EVERY_H-th of the spot's clock, with where they sit (the bar's left edge of that hour). */
export function dayHourLabels(day: BarDay, span: BarSpan, timeZone: string): { x: number; at: Date }[] {
  const out: { x: number; at: Date }[] = []
  const n = day.to - day.from
  for (let k = 0; k < n; k += 1) {
    const at = new Date(span.from.getTime() + (day.from + k) * HOUR_MS)
    const h = wallClock(at, timeZone)?.hour
    if (h !== undefined && h % DAY_LABEL_EVERY_H === 0) out.push({ x: k / n, at })
  }
  return out
}

/**
 * The drone limit's words sit at the RIGHT end of its dashed line; when the
 * now line (the thumb, at `thumbX` 0 to 1 of `width` px) would be under them,
 * at the left end instead (17 Nov and 23 Nov: "drone limit 23" under the line).
 */
export function limitSide(thumbX: number, width: number, labelPx: number, gapPx = 10): 'left' | 'right' {
  const x = thumbX * width
  return x >= width - labelPx - gapPx ? 'left' : 'right'
}

/** Each day's average of values by the hour (the clouds' %), null when no hour of it has one. */
export function dayAverages(values: readonly (number | null)[], days: readonly BarDay[]): (number | null)[] {
  return days.map((d) => {
    let sum = 0
    let n = 0
    for (let i = d.from; i < Math.min(d.to, values.length); i += 1) {
      const v = values[i]
      if (v !== null && v !== undefined && Number.isFinite(v)) {
        sum += v
        n += 1
      }
    }
    return n === 0 ? null : sum / n
  })
}
