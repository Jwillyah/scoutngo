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

/** The hours the tile draws: the first daylight run with an hour still to come, at most `max`. */
export function surfTileSpan<T extends { at: Date }>(series: readonly T[], now: Date, daylight: (t: Date) => boolean, max = 14): T[] {
  const hour0 = Math.floor(now.getTime() / HOUR) * HOUR
  const lit = series.filter((h) => h.at.getTime() >= hour0 && daylight(new Date(h.at.getTime() + HOUR / 2)))
  if (lit.length === 0) return []
  const run = [lit[0]]
  for (const h of lit.slice(1)) {
    if (h.at.getTime() - run[run.length - 1].at.getTime() > HOUR) break
    run.push(h)
  }
  return run.slice(0, max)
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
