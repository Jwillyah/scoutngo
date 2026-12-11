import { HOLD_TIP_KEY } from '../core/weatherMapV3.ts'

/*
 * SIMPLE-8c, 1.6: "Hold anywhere to move the marker" is a first-use tip on
 * the Weather map: × closes it, a hold that moves the marker uses it; either
 * way it does not come back on this phone (localStorage, the phone's own).
 */
export function holdTipSeen(): boolean {
  try {
    return localStorage.getItem(HOLD_TIP_KEY) === 'seen'
  } catch {
    return false
  }
}
export function markHoldTipSeen(): void {
  try {
    localStorage.setItem(HOLD_TIP_KEY, 'seen')
  } catch {
    /* private mode: for this visit only */
  }
}
