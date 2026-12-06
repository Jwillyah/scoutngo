/* Batch SIMPLE-5 G1: whether the first open of Kit (the generic list) was skipped on this device. */
export const KIT_START_STORAGE_KEY = 'scoutngo.kitStart.v1'

export function readKitStartSkipped(): boolean {
  try {
    return localStorage.getItem(KIT_START_STORAGE_KEY) === 'skipped'
  } catch {
    return false
  }
}

export function writeKitStartSkipped(): void {
  try {
    localStorage.setItem(KIT_START_STORAGE_KEY, 'skipped')
  } catch {
    /* Storage refused: the list shows again next time, which costs a tap. */
  }
}
