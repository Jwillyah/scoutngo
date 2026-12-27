/*
 * THE SURF TILE'S CHART (Batch SIMPLE-5, addendum 3, D1.1; 5 Dec 8:42 PM:
 * flat grey bars, no scale, now → 7a, all dark hours, while the clean window
 * it named, "1p–5p tmrw", was off the chart).
 *
 *   the span     the next DAYLIGHT run: today's daylight hours still to
 *                come, else tomorrow's, so the window it names is on it
 *   the bars     coloured by the hour's quality, the Surf page's colours
 *                (src/core/surfWeekRows.ts surfQualityTone: Good the amber,
 *                Fair the teal, the rest plain)
 *   the axis     three time ticks (the first "now" when the span starts
 *                this hour) and ONE height label, the top of the scale
 *                ("2 ft"); no gridlines
 */
const HOUR = 3_600_000

/*
 * SIMPLE-8, 1.1 (8 Dec 3:42 PM, 1st Street Jetty: the chart was "one solid
 * green block" with "clean → dark" and "3 ft" on it). An hour before dark the
 * first daylight run is one hour long, and one bar drawn across the whole
 * span is the block, the window shaded over all of it. A run with fewer than
 * SURF_TILE_MIN_HOURS left is not a chart of hours: the next daylight run
 * (tomorrow's) is drawn instead, when the series has one.
 */
export const SURF_TILE_MIN_HOURS = 3

/** The series' daylight runs from this clock hour on, each a list of consecutive hours. */
function daylightRuns<T extends { at: Date }>(series: readonly T[], now: Date, daylight: (t: Date) => boolean): T[][] {
  const hour0 = Math.floor(now.getTime() / HOUR) * HOUR
  const lit = series.filter((h) => h.at.getTime() >= hour0 && daylight(new Date(h.at.getTime() + HOUR / 2)))
  const runs: T[][] = []
  for (const h of lit) {
    const run = runs[runs.length - 1]
    if (run !== undefined && h.at.getTime() - run[run.length - 1].at.getTime() <= HOUR) run.push(h)
    else runs.push([h])
  }
  return runs
}

/** The hours the tile draws: the first daylight run with an hour still to come (the next one when it has under SURF_TILE_MIN_HOURS left), at most `max`. */
export function surfTileSpan<T extends { at: Date }>(series: readonly T[], now: Date, daylight: (t: Date) => boolean, max = 14): T[] {
  const [first, second] = daylightRuns(series, now, daylight)
  if (first === undefined) return []
  const run = first.length < SURF_TILE_MIN_HOURS && second !== undefined ? second : first
  return run.slice(0, max)
}

/**
 * SIMPLE-8b, 1.10 (9 Dec, Everything home after dark: the bars began "Thu 7a"
 * with nothing to say today was over). The word over the bars when the span
 * is the next day's: "tomorrow" when its first hour is tomorrow's date; null
 * when it is today's (or later than tomorrow: the first tick names that day).
 * `dateOf` is the spot's calendar date ("2026-12-09"), src/core/timezone.ts.
 */
export function spanDayNote(span: readonly { at: Date }[], now: Date, dateOf: (t: Date) => string): 'tomorrow' | null {
  if (span.length === 0) return null
  const first = dateOf(span[0].at)
  if (first === dateOf(now)) return null
  /* Tomorrow's date: the date 24 h on, or 25 h when a clock change makes a 23 h day reach the same date. */
  const next = [24, 25].map((h) => dateOf(new Date(now.getTime() + h * HOUR))).find((d) => d !== dateOf(now))
  return first === next ? 'tomorrow' : null
}

/** The scale's top, whole feet, never under `floor`; its one label. */
export function surfScale(values: readonly (number | null)[], floor: number): { top: number; label: string } {
  const top = Math.max(floor, Math.ceil(Math.max(0, ...values.map((v) => v ?? 0))))
  return { top, label: `${top} ft` }
}

/**
 * Three ticks across the span's hours: its first (or "now"), its middle and
 * its last. `hour` writes an hour ("7a"); `day` names a day other than
 * today's ("Tue"), on the first tick only.
 */
export function surfTileTicks(span: readonly { at: Date }[], now: Date, hour: (t: Date) => string, day: (t: Date) => string | null): { x: number; text: string; tone?: 'now' }[] {
  if (span.length === 0) return []
  const n = span.length
  const at = (i: number) => span[i].at
  /* The series' hours are stamped mid-hour (9:30 for 9-10): "now" is the span starting in this clock hour. */
  const isNow = Math.floor(now.getTime() / HOUR) === Math.floor(at(0).getTime() / HOUR)
  const d = isNow ? null : day(at(0))
  const first = isNow ? { x: 0, text: 'now', tone: 'now' as const } : { x: 0, text: d === null ? hour(at(0)) : `${d} ${hour(at(0))}` }
  if (n === 1) return [first]
  const mid = Math.floor((n - 1) / 2)
  const out: { x: number; text: string; tone?: 'now' }[] = [first]
  if (n >= 3) out.push({ x: mid / n, text: hour(at(mid)) })
  out.push({ x: (n - 1) / n, text: hour(at(n - 1)) })
  return out
}

/*
 * POLISH-3b 3 (25 Dec 11:40, "near Norfolk": the Surf tile's strip was five
 * equal green boxes, no height, no best window). The tile is a mini version
 * of the Surf page's "Next 24 h · height and quality" chart: the same hours'
 * heights against the page's own scale (src/core/surfRange.ts chartTopFt,
 * never under 3 ft), a "now" line, and the one best window outlined with its
 * words. Here is where each mark goes, as a share of the span, 0 to 1.
 *
 * The series' hours are stamped mid-hour (9:30 for 9-10), so the span's left
 * edge is its first hour's start, half an hour before its stamp; the window's
 * ends are hour edges already (src/lib/surfTapIn.ts surfRuns). The tile drew
 * the window from the first stamp, half a bar late.
 */
export function surfTileMarks(span: readonly { at: Date }[], now: Date, window: { from: number; to: number } | null): { now: number | null; window: { from: number; to: number } | null } {
  if (span.length === 0) return { now: null, window: null }
  const start = span[0].at.getTime() - HOUR / 2
  const end = start + span.length * HOUR
  const share = (t: number) => Math.max(0, Math.min(1, (t - start) / (end - start)))
  const t = now.getTime()
  const on = window === null || window.to <= Math.max(start, t) || window.from >= end ? null : { from: share(Math.max(window.from, start)), to: share(window.to) }
  return { now: t >= start && t < end ? share(t) : null, window: on }
}

/** The best window's words on the tile: "Best 10a–dark", "Best 7a–12p tmrw" (the range in src/lib/surfTapIn.ts stretchWords' style). */
export const surfTileWindowWords = (stretch: string): string => `Best ${stretch}`
