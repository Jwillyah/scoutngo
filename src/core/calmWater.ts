/*
 * CALM WATER, FOR THE FISH ROW (Batch SIMPLE-4, Section 4.4).
 *
 * The home's fish row (src/components/Home.tsx windowRows, since 98bdbcc)
 * called "Calm water" the longest daylight run of hours with the mean wind
 * under 10 kt. Two things were wrong with it:
 *
 *   gusts    the mean alone: an hour at 8 kt gusting 15 or more was calm
 *            water. Now an hour is calm only with its gust, when the
 *            forecast gives one, under CALM_GUST_KT too.
 *   all day  the run was the window, so a light day read "Calm water 7 AM–
 *            9 PM", which says nothing about when to go. Now a run longer
 *            than FISH_WINDOW_MAX_H is cut to that many hours: centred on
 *            the tide's turn when the turn falls inside it (the turn is the
 *            computed reason to be there then), else its first hours.
 */
export const CALM_MEAN_KT = 10
export const CALM_GUST_KT = 15
export const FISH_WINDOW_MAX_H = 3

const KT = 0.514444
const HOUR = 3_600_000

/** Whether an hour's wind leaves the water calm: the mean under CALM_MEAN_KT and the gust, when given, under CALM_GUST_KT. Unknown mean: no. */
export function calmWaterHour(h: { mps: number | null; gustMps: number | null }): boolean {
  if (h.mps === null || !Number.isFinite(h.mps)) return false
  if (h.mps / KT >= CALM_MEAN_KT) return false
  return h.gustMps === null || !Number.isFinite(h.gustMps) || h.gustMps / KT < CALM_GUST_KT
}

/** A calm run cut to at most FISH_WINDOW_MAX_H hours, round the tide's turn when it falls inside. */
export function fishWindow(run: { from: Date; to: Date }, turnAt: Date | null): { from: Date; to: Date } {
  const span = FISH_WINDOW_MAX_H * HOUR
  const a = run.from.getTime()
  const b = run.to.getTime()
  if (b - a <= span) return run
  const t = turnAt?.getTime() ?? null
  if (t === null || t < a || t > b) return { from: run.from, to: new Date(a + span) }
  const start = Math.min(Math.max(a, Math.round((t - span / 2) / HOUR) * HOUR), b - span)
  return { from: new Date(start), to: new Date(start + span) }
}
