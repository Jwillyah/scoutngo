/*
 * "TAP ANY TILE FOR THE FULL PICTURE" (Batch SIMPLE-5, addendum 4, E6).
 * Shown on the very first open only: once the first run has answered "What
 * do you do outside?" for the first time, the home says it once and pulses
 * the Weather tile once; the first tap on a tile ends it for good. Kept on
 * this phone (localStorage), nothing else.
 */
export const TILE_HINT_KEY = 'scoutngo.tileHint.v1'
export const TILE_HINT_WORDS = 'Tap any tile for the full picture'

function read(): string | null {
  try {
    return localStorage.getItem(TILE_HINT_KEY)
  } catch {
    return null
  }
}
function write(v: 'due' | 'done'): void {
  try {
    localStorage.setItem(TILE_HINT_KEY, v)
  } catch {
    /* no storage: the hint is this session's only */
  }
}

/** The hint is waiting for its first tap. */
export const tileHintDue = (): boolean => read() === 'due'
/** The first run's first answer: due, unless it was ever shown and ended. */
export function markTileHintDue(): boolean {
  if (read() !== null) return false
  write('due')
  return true
}
/** The first tap on a tile: never again. */
export function doneTileHint(): void {
  write('done')
}
