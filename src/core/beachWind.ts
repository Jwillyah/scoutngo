/*
 * THE WIND AT THE BEACH, FOR THE SURF (SIMPLE-8d-2i, section 3).
 *
 * WHY. 24 Dec 11:56, Virginia Beach: Oceana (the inland airport) read 8 kt
 * SSW gusting 13; the beach had about 12 kt S gusting 23 (Surfline, the
 * cams). The surf call leaned its wind to the airport, so the Surf page said
 * "SSW 8 kt cross-offshore" and "Clean" on a choppy, blown-about day.
 *
 * NOW the surf's wind is, in this order:
 *   coastal  the nearest coastal or marine station with a fresh wind (for
 *            VB: Cape Henry, CO-OPS 8638999 / NDBC CHYV2; Duck DUKN7 for the
 *            Outer Banks; CHLV2 sends nothing today)
 *   model    the forecast at the beach cell
 *   inland   the airport, only when neither is known, and said "inland"
 * and an inland reading under INLAND_FLOOR (60%) of the coastal station or
 * the beach model is not used for the surf at all. Arithmetic only.
 */

/** An inland reading under this share of the coastal or the beach model's wind is not the beach's. */
export const INLAND_FLOOR = 0.6

export type BeachWindFrom = 'coastal' | 'model' | 'inland'

/** Under INLAND_FLOOR of the reference: not the beach's wind. A reference not known (or calm) refuses nothing. */
export function inlandTooLow(inlandKt: number, refKt: number | null): boolean {
  if (refKt === null || !Number.isFinite(refKt) || refKt <= 0 || !Number.isFinite(inlandKt)) return false
  return inlandKt < INLAND_FLOOR * refKt
}

export interface BeachWindIn {
  /** The nearest coastal station's fresh reading, knots; null none. */
  coastalKt: number | null
  /** The model at the beach cell for the hour, knots; null not known. */
  modelKt: number | null
  /** The inland station's fresh reading, knots; null none. */
  inlandKt: number | null
}

/** Which wind the surf reads; null when none is known or the only one is an inland reading refused. */
export function beachWindFrom(i: BeachWindIn): BeachWindFrom | null {
  if (i.coastalKt !== null && Number.isFinite(i.coastalKt)) return 'coastal'
  if (i.modelKt !== null && Number.isFinite(i.modelKt)) return 'model'
  if (i.inlandKt !== null && Number.isFinite(i.inlandKt)) return 'inland'
  return null
}

/**
 * May the surf lean to this station? A coastal one: yes. An airport (inland)
 * one: only when no coastal reading and no beach model is known, and never
 * under INLAND_FLOOR of either.
 */
export function surfMayLean(station: { kind: 'airport' | 'coastal'; kt: number }, coastalKt: number | null, modelKt: number | null): boolean {
  if (station.kind === 'coastal') return true
  if (inlandTooLow(station.kt, coastalKt) || inlandTooLow(station.kt, modelKt)) return false
  return beachWindFrom({ coastalKt, modelKt, inlandKt: station.kt }) === 'inland'
}

/** The surf wind line's source word: "inland" for an airport reading, else null (the coastal station's or the model's own label stands). */
export const beachWindTag = (from: BeachWindFrom | null): string | null => (from === 'inland' ? 'inland' : null)
