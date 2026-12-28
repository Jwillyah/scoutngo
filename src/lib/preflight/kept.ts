/*
 * WHAT PREFLIGHT KEEPS ON THIS PHONE: the approved height and the battery's
 * flight minutes (the slider on Preflight's card). Its own small file
 * (PLAN A SHOOT v2, 7; patch plan2-78) so the plan's drone card reads the
 * same minutes as the Drone page's Battery row without pulling Preflight's
 * hook and the baked facility map into the plan's chunk. One key, one reader:
 * src/lib/preflight/usePreflight.ts writes it.
 */
import { AIR3S } from '../../core/flight.ts'

export const PREFLIGHT_KEY = 'scoutngo.preflight.v1'
export const PART_107_FT = 400

export const readKept = (): { approvedFt: number; flightMinutes: number } => {
  try {
    const v = JSON.parse(localStorage.getItem(PREFLIGHT_KEY) ?? '{}') as { approvedFt?: number; flightMinutes?: number }
    return { approvedFt: v.approvedFt ?? PART_107_FT, flightMinutes: v.flightMinutes ?? AIR3S.flightMinutes }
  } catch {
    return { approvedFt: PART_107_FT, flightMinutes: AIR3S.flightMinutes }
  }
}

/** Batch Flow, Section 5: the Drone page's Battery tile: the flight minutes kept for Preflight, else the Air 3S's. */
export function keptFlightMinutes(): number {
  return readKept().flightMinutes
}
