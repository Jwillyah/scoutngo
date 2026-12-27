/*
 * PLAN A SHOOT v2, 1 (plan2-12): the kit is asked for once on this phone,
 * the first time a plan needs a lens (src/core/kitPick.ts kitAskDue). This is
 * that one fact, in localStorage, and nothing else.
 */
export const KIT_ASKED_STORAGE_KEY = 'scoutngo.kitAsked.v1'

export function readKitAsked(): boolean {
  try {
    return localStorage.getItem(KIT_ASKED_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function writeKitAsked(): void {
  try {
    localStorage.setItem(KIT_ASKED_STORAGE_KEY, '1')
  } catch {
    /* A phone that keeps nothing asks again next time; nothing else changes. */
  }
}
