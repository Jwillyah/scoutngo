/*
 * "TAP ANY TILE FOR THE FULL PICTURE" (Batch SIMPLE-5, addendum 4, E6).
 * Shown on the very first open only: once the first run has answered "What
 * do you do outside?" for the first time, the home says it once and pulses
 * the Weather tile once; the first tap on a tile ends it for good. Kept on
 * this phone (localStorage), nothing else.
 */
export const TILE_HINT_KEY = 'scoutngo.tileHint.v1'
export const TILE_HINT_WORDS = 'Tap any tile for the full picture'
/*
 * SIMPLE-8b 1.12 (10 Dec, the fresh-install test: "shows as a pill pushing
 * the home tiles down"): a tip over the top of the home with an ×, gone after
 * the first tile tap, the ×, or this long on screen, and never again.
 */
export const TILE_HINT_MS = 6000

/** The tip's own clock: `done` once it has been on screen TILE_HINT_MS; the returned function stops it (the tip went another way). */
export function tipClock(done: () => void, ms = TILE_HINT_MS): () => void {
  const t = setTimeout(done, ms)
  return () => clearTimeout(t)
}

/**
 * A tap that ends the tip: on a home tile ([data-tile]) or on a tile of the
 * Weather-first home (WeatherGlass, [data-tile-open]). Before 1.12 only the
 * first counted, so on a "Just weather" home no tile tap could end it.
 */
export function tileHintTap(target: EventTarget | null): boolean {
  return typeof Element !== 'undefined' && target instanceof Element && target.closest('[data-tile], [data-tile-open]') !== null
}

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
