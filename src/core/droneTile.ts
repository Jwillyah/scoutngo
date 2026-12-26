/*
 * THE DRONE TILE'S Y-SCALE (Batch SIMPLE-7, S2.6, 7 Dec: the mini chart had
 * no scale, and with no drone a 15 kt floor left most of it empty).
 *
 * The top is the next step of SCALE_STEP above the most of the hours shown
 * and, when a drone is set, its limit, so the limit line always sits inside
 * the drawing. With no drone the hours alone set it: no room kept for a line
 * that is not there. Never under one step. Values are in the unit the tile
 * says (kt, mph or km/h); the label carries it ("30 kt").
 */
export const SCALE_STEP = 5

export function droneScale(values: readonly (number | null)[], limit: number | null, unit: string): { top: number; label: string } {
  const most = Math.max(0, ...values.map((v) => (v !== null && Number.isFinite(v) ? v : 0)), limit !== null && Number.isFinite(limit) ? limit : 0)
  /* Strictly above the most, so neither the tallest bar nor the limit line sits on the top edge. */
  const top = (Math.floor(most / SCALE_STEP) + 1) * SCALE_STEP
  return { top, label: `${top} ${unit}` }
}

/**
 * The words by the Drone chart's dashed limit line (SIMPLE-8d-2, 5, 14 Dec:
 * "25 kt" at the chart's top beside "limit 23" read as two numbers of one
 * kind, one with a unit and one without). Both say their unit now: the top
 * of the scale "25 kt", the drone's limit "limit 23 kt".
 */
export function droneLimitWords(limit: number, unit: string): string {
  return `limit ${Math.round(limit)} ${unit}`
}

/**
 * The Drone tile's value and line (Batch SIMPLE-7, S2.6, 7 Dec: "28 kt" over
 * "28 kt at 400 ft" said the speed twice). The speed is said once: under a
 * word ("Breezy", against the drone's limit) the line carries it, "28 kt at
 * 400 ft · limit 25"; with no word the value is the speed and the line only
 * "at 400 ft". A blocker in the FAA data leads ("FAA approval" / "needed ·
 * 0 ft zone"), unless it is also too windy: then "Too windy" leads, over "FAA
 * approval also needed" (SIMPLE-8d-1d, 7: both shown, the worst first). `speed` is the wind at 400 ft in words ("28 kt"), null when not
 * forecast: then no value and no line.
 */
/*
 * AT THE LIMIT IS NOT OVER IT (POLISH-3 6; 25 Dec: "Too windy" over "23 kt at
 * 400 ft · limit 23"). The words compare the two numbers the line prints, the
 * speed and the limit each rounded as shown: over the limit is "Too windy";
 * equal is "at the limit" on the line, and the word is "Breezy" (droneTag's
 * 85% step below the limit says Breezy too, never "Too windy" while the line
 * shows a speed at or under the limit). A number that does not parse leaves
 * the tag as it came.
 */
const shownNumber = (words: string | null): number | null => {
  const m = words === null ? null : /-?\d+(\.\d+)?/.exec(words)
  return m === null ? null : Number(m[0])
}
export const AT_THE_LIMIT = 'at the limit'
export function droneTileWords(speed: string | null, tagIn: string | null, blockerWhy: string | null, limitWords: string | null): { value: string | null; line: string | null } {
  const shown = shownNumber(speed)
  const lim = shownNumber(limitWords)
  const atLimit = shown !== null && lim !== null && shown === lim
  const tag = tagIn === 'Too windy' && shown !== null && lim !== null && shown <= lim ? 'Breezy' : tagIn
  /* SIMPLE-8d-1d, 7: too windy is the worse problem (no approval makes it flyable), so it leads and the approval follows: "Too windy" / "FAA approval also needed". */
  if (blockerWhy !== null && tag === 'Too windy') return { value: tag, line: 'FAA approval also needed' }
  if (blockerWhy !== null) return { value: 'FAA approval', line: `needed · ${blockerWhy}` }
  if (speed === null) return { value: tag, line: null }
  const limit = limitWords === null ? '' : atLimit ? ` · ${AT_THE_LIMIT}` : ` · limit ${limitWords}`
  return tag !== null ? { value: tag, line: `${speed} at 400 ft${limit}` } : { value: speed, line: `at 400 ft${limit}` }
}
