import { FAILED_3D_KEY, parseFailed3D, serializeFailed3D, type Failed3D, type Failed3DWhere, type Failed3DWhy } from '../core/threeDGuard.ts'

/*
 * A 3D OR FLY FAILURE, KEPT ON THIS PHONE (Batch SIMPLE-4, Section 0; the
 * rule is src/core/threeDGuard.ts). localStorage, so a reload, a closed tab
 * and the home-screen icon all see it; nothing is sent anywhere. Only a tap
 * on Try again clears it. Imports nothing that logs, so src/lib/errorLog.ts
 * can keep a reload here at the moment it finds one.
 */

export function readFailed3D(): Failed3D | null {
  try {
    return parseFailed3D(localStorage.getItem(FAILED_3D_KEY))
  } catch {
    return null
  }
}

export function writeFailed3D(where: Failed3DWhere, why: Failed3DWhy, at: Date = new Date()): void {
  try {
    localStorage.setItem(FAILED_3D_KEY, serializeFailed3D({ at: at.toISOString(), where, why }))
  } catch {
    /* Storage refused: this session still closed the view; a reload may offer it again. */
  }
}

/** The user tapped Try again: the next open is theirs. */
export function clearFailed3D(): void {
  try {
    localStorage.removeItem(FAILED_3D_KEY)
  } catch {
    /* Nothing kept. */
  }
}
