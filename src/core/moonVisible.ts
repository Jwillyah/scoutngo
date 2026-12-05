/*
 * "MOON VISIBLE AT RISE?" (Batch SIMPLE-4, Section 4.5).
 *
 * The moon cards gave the moonrise's time, bearing and how lit it is, and
 * nothing about whether cloud would hide it. This is the sunset's gap toward
 * the sun (src/core/fireOutlook.ts throughCloud), pointed at the moon: the
 * forecast's cloud layers along the moon's bearing at the moonrise hour
 * (src/lib/skyFireData.ts, the same question as the sun's line, asked on the
 * moon's azimuth), the models' mean (meanPath), and the line of sight from
 * the ground at MOON_LOOK_DEG walked through the low and mid layers with the
 * Earth's curve and refraction. The share of the light that gets through
 * decides it, on the sunset gap's own thresholds:
 *
 *   GAP_OPEN or more     likely
 *   GAP_PARTIAL or more  possible
 *   less                 unlikely
 *   no cover asked or answered along the line: the forecast did not say
 *
 * Thin high cloud never counts against the light (as for the sun: a moon
 * shows through cirrus). A forecast, not a promise; never a number we guessed.
 */
import { meanPath, throughCloud } from './fireOutlook.ts'
import { GAP_OPEN, GAP_PARTIAL } from './skyColour.ts'
import type { ModelPath } from './skyFire.ts'

/** The moon's height the line of sight is walked at: just clear of the horizon's murk, the "2 degree time" the moonrise plan uses. */
export const MOON_LOOK_DEG = 2

export type MoonSeen = 'likely' | 'possible' | 'unlikely'

/** The models' paths along the moon's bearing at the moonrise hour in; null when the forecast did not say. */
export function moonSeenAtRise(paths: readonly ModelPath[]): MoonSeen | null {
  const p = meanPath(paths)
  if (p === null) return null
  const t = throughCloud(p, 0, 0, MOON_LOOK_DEG)
  /* Cover missing anywhere the line of sight crosses a layer: not read, not guessed. */
  if (t.pastPath || !Number.isFinite(t.open)) return null
  return t.open >= GAP_OPEN ? 'likely' : t.open >= GAP_PARTIAL ? 'possible' : 'unlikely'
}

/** Past this many days the cloud forecast is not asked (Batch SIMPLE-5, C2). */
export const CLOUD_FORECAST_DAYS = 7

/**
 * "Moon visible at rise: likely", "… the forecast did not say". A moonrise
 * more than CLOUD_FORECAST_DAYS out with no read says why there is none:
 * "Too far out for a cloud forecast" (Batch SIMPLE-5, C2).
 */
export function moonSeenWords(s: MoonSeen | null, rise: Date | null = null, now: Date | null = null): string {
  if (s === null && rise !== null && now !== null && rise.getTime() - now.getTime() > CLOUD_FORECAST_DAYS * 86_400_000) return 'Too far out for a cloud forecast'
  return `Moon visible at rise: ${s ?? 'the forecast did not say'}`
}
