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
 *
 * TOO GENEROUS (SIMPLE-8d-2e 3; truth 22 Dec sunset: called "A little" 2,
 * the sky completely clear, a clean gradient, 1). Jwilly: "Pastel glow" (2)
 * needs thin high or mid cloud, or real haze, toward the sun or overhead.
 * With no cloud at all the sun side is 1, "Clean gradient". So the clear
 * line alone is no longer a floor of 2:
 *
 *   thin high (lineHigh) THIN_HIGH_FROM+ at any point -> 2, could go 2-3
 *   thin mid (lineMid) THIN_MID_FROM+ at any point   -> 2, a pastel glow
 *       (not when the airport reported clear in the last STATION_CLEAR_MS:
 *       its ceilometer sees to 12,000 ft, the mid band; high cloud is above
 *       what it can say, so a clear report never takes the high cloud away)
 *   real haze, AOD known, over HAZE_AOD, under MURK_AOD   -> 1, could be 2
 *   none of them                                         -> 1, "Clean gradient"
 *
 * NO CLOUD IN ANY MODEL (SIMPLE-8d-2f 2; Jwilly, 22 Dec). The 21 Dec sunset
 * (2-2.5, thin high streaks) and the 22 Dec sunrise (2-3) had the same
 * forecast as the 22 Dec sunset (1): no model had the cirrus. A data miss,
 * not a rule miss. So the 1 says so, a second line in place of "could go":
 * NO_CLOUD_NOTE, and the record grades the call as 1-2 (hi NO_CLOUD_HI;
 * src/core/skyStep.ts stepRecorded). The step stays 1: nothing computed
 * sees light, and the word never says more than its why. The satellite
 * check that could see the cirrus is an idea, not built:
 * docs/design/sky-satellite-cirrus.md.
 *
 * Haze is a line only from a known aerosol figure (Open-Meteo's AOD at
 * 550 nm, FireVerdict.aod). With none (null: the fetch did not answer, the
 * verdict assumed 0.1 for the light's colour) there is no haze line and the
 * assumed figure never lifts anything.
 *
 * HAZE NEVER MAKES A PLAIN 2 (SIMPLE-8d-2g 2; Jwilly, 23 Dec): with no cloud
 * on the line, real haze (a known AOD above HAZE_AOD, about 0.3, and under
 * MURK_AOD) gives "1, could be 2", the haze said as the why and HAZE_NOTE as
 * the second line, graded 1-2 like the no-cloud 1. It was a plain 2, "a
 * pastel glow", from 0.25.
 *
 * The Belt of Venus (the opposite sky) is not read here and never raises it.
 */
import type { SkyStep } from './skyStep.ts'

export const CLEAR_LINE_PCT = 20
export const CLEAN_AOD = 0.2
export const THIN_HIGH_FROM = 10
/** Mid cloud this much (mean, %) at a point of the line is a thin mid layer to colour. */
export const THIN_MID_FROM = 10
/**
 * Haze: aerosol thicker than this, known (never the assumed 0.1), softens the
 * light toward a pastel. SIMPLE-8d-2g 2 (Jwilly, 23 Dec): "real haze (above
 * about 0.3)". It sits over the air line's "muted (haze)" (src/core/vivid.ts
 * MUTED_AOD 0.25), so from 0.25 to 0.3 the air line says haze and the floor
 * says nothing of it.
 */
export const HAZE_AOD = 0.3
/** And this thick or more mutes it: no floor (the old rule's "hazy air"). */
export const MURK_AOD = 0.5
/** An airport report this recent saying clear (CLR, SKC) wins over a model's mid cloud. */
export const STATION_CLEAR_MS = 2 * 3_600_000

export interface SkyFloor {
  lo: SkyStep
  hi: SkyStep
  why: string
  /** The second line, said in place of "could go lo–hi" (the no-cloud 1): NO_CLOUD_NOTE. */
  note?: string
}

export interface FloorIn {
  /** The models' mean low+mid along the sun's line, % (FireVerdict.lineCover). */
  lineCover?: readonly (number | null)[]
  /** The models' mean high cloud along the sun's line, % (FireVerdict.lineHigh). */
  lineHigh?: readonly (number | null)[]
  /** The models' mean mid cloud along the sun's line, % (FireVerdict.lineMid). */
  lineMid?: readonly (number | null)[]
  aod?: number | null
}

const nums = (xs: readonly (number | null)[] | undefined) => (xs ?? []).filter((x): x is number => typeof x === 'number' && Number.isFinite(x))

export const CLEAN_GRADIENT = 'Clear toward the sun: a clean gradient, no cloud to catch the color.'
/** Jwilly, 22 Dec: the no-cloud 1's second line. */
export const NO_CLOUD_NOTE = 'Could be 2 if thin high cloud shows up · look at the sky'
/** SIMPLE-8d-2g 2: the no-cloud 1 in real haze, its why and its second line. */
export const HAZE_WHY = 'Clear toward the sun, with haze in the air: maybe a pastel glow.'
export const HAZE_NOTE = 'Could be 2 in the haze · look at the sky'
/** The step the no-cloud 1 is graded up to: the cirrus no model has (21 Dec, 22 Dec sunrise). */
export const NO_CLOUD_HI = 2

/**
 * The floor for a Skip, or null when the line is not clear or the air murky.
 * `stationClear`: the airport reported clear (nothing under 12,000 ft) in the
 * last STATION_CLEAR_MS.
 */
export function skyFloor(v: FloorIn | null | undefined, stationClear = false): SkyFloor | null {
  if (v == null) return null
  const line = nums(v.lineCover)
  /* At least half the line said: a floor needs the figures, never a guess. */
  if (line.length === 0 || line.length * 2 < (v.lineCover?.length ?? 0)) return null
  if (!line.every((x) => x < CLEAR_LINE_PCT)) return null
  if (v.aod != null && !(v.aod < MURK_AOD)) return null
  if (nums(v.lineHigh).some((x) => x >= THIN_HIGH_FROM)) return { lo: 2, hi: 3, why: 'Thin high cloud toward the sun, and the way clear under it: a pastel glow, maybe some color.' }
  if (!stationClear && nums(v.lineMid).some((x) => x >= THIN_MID_FROM)) return { lo: 2, hi: 2, why: 'Thin mid cloud toward the sun, and the way clear under it: a pastel glow.' }
  if (v.aod != null && v.aod > HAZE_AOD) return { lo: 1, hi: NO_CLOUD_HI, why: HAZE_WHY, note: HAZE_NOTE }
  return { lo: 1, hi: NO_CLOUD_HI, why: CLEAN_GRADIENT, note: NO_CLOUD_NOTE }
}
