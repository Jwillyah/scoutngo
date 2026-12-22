/*
 * THE SKY FLOOR (SIMPLE-8d-2c 2.6; truth 21 Dec sunset: called Flat 1,
 * "little cloud now"; Jwilly's photo looking WSW at about 5:00 PM showed
 * pastel pink and lavender on thin high streaks and an orange-gold band at
 * the horizon, "maybe 2.5 or 2ish"). The opposite of the overcast misses: a
 * clear sky with the light getting through still colours.
 *
 * A Skip whose cap did not fire (src/core/overcastCap.ts: the cap still wins
 * when the gap is shut) is floored:
 *
 *   clear line + clean air -> at least 2, "A little" (a pastel glow): the
 *       models' mean low and mid cloud, combined (FireVerdict.lineCover, the
 *       cap's own figures), under CLEAR_LINE_PCT at every point of the sun's
 *       line it has, and the air clean (AOD under CLEAN_AOD; none known is
 *       the clean-air 0.1 the verdict already assumes, said as assumed)
 *   ...and thin high cloud overhead or toward the sun -> 2, could go 2-3:
 *       the mean high cloud (FireVerdict.lineHigh) THIN_HIGH_FROM or more
 *       at any point of the line
 *
 * Computed here from the verdict's figures, never a model's word.
 */
import type { SkyStep } from './skyStep.ts'

export const CLEAR_LINE_PCT = 20
export const CLEAN_AOD = 0.2
export const THIN_HIGH_FROM = 10

export interface SkyFloor {
  lo: SkyStep
  hi: SkyStep
  why: string
}

export interface FloorIn {
  /** The models' mean low+mid along the sun's line, % (FireVerdict.lineCover). */
  lineCover?: readonly (number | null)[]
  /** The models' mean high cloud along the sun's line, % (FireVerdict.lineHigh). */
  lineHigh?: readonly (number | null)[]
  aod?: number | null
}

const nums = (xs: readonly (number | null)[] | undefined) => (xs ?? []).filter((x): x is number => typeof x === 'number' && Number.isFinite(x))

/** The floor for a Skip, or null when the line is not clear or the air not clean. */
export function skyFloor(v: FloorIn | null | undefined): SkyFloor | null {
  if (v == null) return null
  const line = nums(v.lineCover)
  /* At least half the line said: a floor needs the figures, never a guess. */
  if (line.length === 0 || line.length * 2 < (v.lineCover?.length ?? 0)) return null
  if (!line.every((x) => x < CLEAR_LINE_PCT)) return null
  if (v.aod != null && !(v.aod < CLEAN_AOD)) return null
  const thin = nums(v.lineHigh).some((x) => x >= THIN_HIGH_FROM)
  return thin
    ? { lo: 2, hi: 3, why: 'Thin high cloud toward the sun, and the way clear under it: a pastel glow, maybe some color.' }
    : { lo: 2, hi: 2, why: 'Clear toward the sun and clean air: a pastel glow.' }
}
