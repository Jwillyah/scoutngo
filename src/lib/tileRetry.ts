/*
 * A BASEMAP TILE THAT FAILED ONCE IS ASKED AGAIN (Batch SIMPLE-4, Section 2.7;
 * 26 Nov: "basemap seams / a blurry half").
 *
 * The map's tile loader fails fast on purpose (src/lib/offlineCache.ts
 * loadTile: 8 s, a refusal, or "offline" at once), and MapLibre marks such a
 * tile errored and never asks for it again while it is on screen: it draws
 * the nearest coarser tile it has in its place, or the z10 underlay, so a
 * block of the screen stays blurred, its edges hard along the tile lines,
 * until the map is panned far enough to drop it (maplibre-gl 6.8,
 * src/tile/tile_manager.ts: reload() passes errored tiles over; its own test
 * "does not reload errored tiles"). One slow moment on a phone's network
 * left a blurry half for the rest of the visit.
 *
 * This asks the failed source again: REASK_AFTER_MS after a failure while
 * the network is up, the wait doubling while the failures go on, up to
 * REASK_MAX_MS; and at once when the network comes back. Asking again is
 * MapLibre's own setTiles with the same tiles, which reloads the errored
 * tiles and re-reads the rest (Esri's tiles are cached for a day, so those
 * come from the phone). The loader itself still never waits.
 */
export const REASK_AFTER_MS = 15_000
export const REASK_MAX_MS = 120_000

export interface RetryDeps {
  /** Ask these sources' tiles again. */
  reask: (sources: string[]) => void
  online: () => boolean
  now: () => number
  setTimeout: (fn: () => void, ms: number) => unknown
  clearTimeout: (handle: unknown) => void
}

export function browserRetryDeps(reask: (sources: string[]) => void, online: () => boolean): RetryDeps {
  return {
    reask,
    online,
    now: () => Date.now(),
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  }
}

export class ErroredTiles {
  private failedSources = new Set<string>()
  private timer: unknown = null
  /** Re-asks in this run of failures: each waits twice the last. */
  private tries = 0
  private lastFailAt = -Infinity
  private readonly deps: RetryDeps

  constructor(deps: RetryDeps) {
    this.deps = deps
  }

  /** The wait before the next re-ask. */
  delay(): number {
    return Math.min(REASK_MAX_MS, REASK_AFTER_MS * 2 ** this.tries)
  }

  /** A tile of `source` failed. */
  failed(source: string): void {
    const now = this.deps.now()
    /* A failure long after the last is a new run: asked again soon, not after the longest wait. */
    if (now - this.lastFailAt > REASK_MAX_MS * 2) this.tries = 0
    this.lastFailAt = now
    this.failedSources.add(source)
    if (this.timer !== null) return
    this.timer = this.deps.setTimeout(() => {
      this.timer = null
      /* Offline: wait for the network to come back (online()), not the clock. */
      if (this.deps.online()) this.fire()
    }, this.delay())
  }

  /** The network is back: ask every failed source now. */
  online(): void {
    if (this.failedSources.size === 0) return
    if (this.timer !== null) this.deps.clearTimeout(this.timer)
    this.timer = null
    this.fire()
  }

  dispose(): void {
    if (this.timer !== null) this.deps.clearTimeout(this.timer)
    this.timer = null
    this.failedSources.clear()
  }

  private fire(): void {
    const sources = [...this.failedSources]
    this.failedSources.clear()
    if (sources.length === 0) return
    this.tries += 1
    this.deps.reask(sources)
  }
}
