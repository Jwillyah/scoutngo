/*
 * THE PHYSICS CROSS-CHECK (SIMPLE-8d-1, Section 1.1): Komar–Gaughan breaking
 * height, beside the beach step (src/core/surfTransform.ts seaFaceFt), never
 * instead of it. docs/design/surf-transform.md says what each does.
 *
 * For each part of the sea, its height H0 (m), period T (s), direction:
 *
 *   window   the facing first: H0 × √partShare(off), the same cos² spread
 *            the beach step uses, so a sea from behind the beach is gone
 *   break    Hb = 0.39 · g^(1/5) · (T · H0²)^(2/5)
 *   sum      the parts by energy, √(Σ Hb²)
 *   shelf    × the shelf factor (SHELF_FACTOR): Komar–Gaughan is a planar
 *            beach; Virginia Beach's wide shallow shelf takes more off before
 *            the break, and it runs high there (Sandbridge 15 Dec: 7.4 ft
 *            against Surfline's 4–5, tests/data/surf-2026-12-replay/)
 *   faces    Hb to FACE_HIGH × Hb
 *
 * The phone holds no bathymetry, so the shelf is the region's, tuned on the
 * truth replay (tests/surfTruthReplay.test.ts) and nowhere else; a region
 * with no truth gets SHELF_UNCALIBRATED and the band says less sure.
 */
import { angleApart } from './coastFacing.ts'
import { partShare, type SeaPart } from './surfTransform.ts'

const FT = 3.28084
const G = 9.81
export const KOMAR_COEFF = 0.39
export const FACE_HIGH = 1.3

/*
 * THE SHELF, by beach region (src/data/beachObservations.ts ids). Tuned on the
 * replay: Komar's breaking height over Surfline's or the NWS's middle.
 *   vb    Sandbridge 15 Dec 7.4 ft (4–5); 1st St 12 Dec 4.5 ft (2–3): ≈ 0.6
 *   obx   Kitty Hawk 15 Dec 6.8–7.2 ft (5–7); Outer Banks Pier 14 Dec 1 PM
 *         7.4 ft (NWS 7–8): ≈ 0.9–1.0
 */
export const SHELF_FACTOR: Readonly<Record<string, number>> = { vb: 0.6, obx: 0.95 }
export const SHELF_UNCALIBRATED = 0.8

export function shelfFactor(regionId: string | null): number {
  return regionId === null ? SHELF_UNCALIBRATED : (SHELF_FACTOR[regionId] ?? SHELF_UNCALIBRATED)
}

/** One part's Komar–Gaughan breaking height, metres, after the facing window; null when it cannot be worked out. */
export function komarPartM(p: SeaPart, facing: number | null): number | null {
  if (p.heightM === null || !(p.heightM > 0) || p.periodS === null || !(p.periodS > 0)) return null
  if (facing !== null && p.fromDeg === null) return null
  const h0 = p.heightM * Math.sqrt(facing === null ? 1 : partShare(angleApart(p.fromDeg as number, facing)))
  return KOMAR_COEFF * G ** 0.2 * (p.periodS * h0 * h0) ** 0.4
}

/** The sea's breaking height at the beach, feet, by Komar–Gaughan, the parts by energy, × the shelf; null when no part can be worked out. */
export function komarFaceFt(parts: readonly SeaPart[], facing: number | null, shelf: number): number | null {
  const hb = parts.map((p) => komarPartM(p, facing)).filter((v): v is number => v !== null)
  if (hb.length === 0) return null
  return Math.sqrt(hb.reduce((m, v) => m + v * v, 0)) * FT * shelf
}
