/*
 * WHY THE PILL SAYS WHAT IT SAYS (SIMPLE-8b, 1.4; 9 Dec 10:10 AM, Sandbridge:
 * the cam glassy, a small shorebreak about ankle to knee; ours "1–2 ft ·
 * Poor–fair · ankle to knee · Calm · glassy"). "Poor" beside "glassy" read as
 * a contradiction: the pill is two things at once, the size and the surface,
 * and it named neither. Now the quality word carries its two reasons, worked
 * from the same inputs the pill is (src/core/surfCall.ts surfQuality):
 *
 *   size     under POOR_FAIR_MIN_FT "too small" (the 2 ft the pill needs to
 *            be more than Poor); a period under QUALITY_SHORT_PERIOD_S, or a
 *            driving part of SHORT_DRIVE_CAP_S or less, "short period" (the
 *            pill's own drop and cap); else "good size"
 *   surface  the chop rule fired, or Messy: "choppy"; Bumpy "bumpy"; offshore at
 *            HARD_OFFSHORE_KT or more "blown out" (the pill's own drop); under
 *            CALM_GLASSY_KT "glassy"; Clean "clean"; no wind known: nothing
 *
 * Said as "too small, but glassy" (a bad size on good water), "good size,
 * choppy" (the other way), "too small, choppy" (both). Both good: no reasons,
 * the word alone ("Good"). Nothing is guessed: an unknown surface leaves the
 * size alone.
 */
import { CALM_GLASSY_KT, HARD_OFFSHORE_KT, POOR_FAIR_MIN_FT, QUALITY_SHORT_PERIOD_S, shortDrive } from './surfCall.ts'
import type { SurfShape } from './surf.ts'

export type SizeWhy = 'too small' | 'short period' | 'good size'
export type SurfaceWhy = 'glassy' | 'clean' | 'bumpy' | 'choppy' | 'blown out'

export interface SurfWhyIn {
  centerFt: number
  chop: boolean
  shape: SurfShape | null
  windKt?: number | null
  /** The side in words ("offshore"); absent or null: not known. */
  side?: string | null
  periodS?: number | null
  drivingS?: number | null
}

export interface SurfWhy {
  size: SizeWhy | null
  surface: SurfaceWhy | null
  /** "too small, but glassy"; null when both are good or nothing is known. */
  words: string | null
}

const GOOD_SURFACE: ReadonlySet<SurfaceWhy> = new Set<SurfaceWhy>(['glassy', 'clean'])

export function surfWhy(i: SurfWhyIn): SurfWhy {
  const size: SizeWhy | null = !Number.isFinite(i.centerFt)
    ? null
    : i.centerFt < POOR_FAIR_MIN_FT
      ? 'too small'
      : (i.periodS != null && i.periodS > 0 && i.periodS < QUALITY_SHORT_PERIOD_S) || shortDrive(i.drivingS)
        ? 'short period'
        : 'good size'
  const kt = i.windKt ?? null
  /* The shape the pill read first (a Bumpy hour is bumpy whatever the speed), then the calm. */
  const surface: SurfaceWhy | null =
    i.chop || i.shape === 'Messy'
      ? 'choppy'
      : i.shape === 'Bumpy'
        ? 'bumpy'
        : kt !== null && kt >= HARD_OFFSHORE_KT && i.side === 'offshore'
          ? 'blown out'
          : kt !== null && Number.isFinite(kt) && kt < CALM_GLASSY_KT
            ? 'glassy'
            : i.shape === 'Clean'
              ? 'clean'
              : null
  const sizeOk = size === 'good size'
  const surfaceOk = surface !== null && GOOD_SURFACE.has(surface)
  let words: string | null
  if (size === null) words = surface
  else if (surface === null) words = sizeOk ? null : size
  else if (sizeOk && surfaceOk) words = null
  else if (!sizeOk && surfaceOk) words = `${size}, but ${surface}`
  else words = `${size}, ${surface}`
  return { size, surface, words }
}
