/*
 * HOW FAST THIS OPEN WAS (Batch SIMPLE-6, H7 step 1: Settings › Debug › Speed).
 *
 * The home marks two moments, once per page load: the first tile that shows
 * a value (`markHomeNumber`), and every tile drawn (`markHomeTiles`). With
 * the browser's own first paint and its list of requests, Debug shows one
 * line: "paint 0.8 s · first number 1.1 s · all tiles 2.4 s · 41 requests ·
 * 612 KB". Times are from the page's start (performance.now's origin).
 *
 * A number the phone did not give is said as a dash, never a zero: a browser
 * without paint timing has no first paint, and a host that does not allow
 * timing reports 0 bytes, so the KB count is the bytes the phone could see
 * ("at least"). In memory only, for this page load: nothing is kept or sent.
 *
 * scripts/measure-home-speed.mjs measures the same three moments from the
 * outside (the DOM, not these marks), for the numbers in measurements/.
 */

export interface SpeedFacts {
  /** First contentful paint, ms from the page's start; null when the browser has no paint timing. */
  paint: number | null
  /** The first tile with a value on show. */
  number: number | null
  /** Every tile drawn. */
  tiles: number | null
  /** Requests the page made (resource timing), the page itself included. */
  requests: number
  /** Bytes on the wire the phone could see. */
  bytes: number
  /** Some requests did not say their size (another host without timing allowed). */
  sizeHidden: boolean
}

let firstNumber: number | null = null
let allTiles: number | null = null

const nowMs = (): number | null => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : null)

/** The first tile with a value; only the first call counts. */
let numberShown = false
export function markHomeNumber(): void {
  if (numberShown) return
  numberShown = true
  firstNumber = nowMs()
  for (const w of numberWaiting.splice(0)) w()
}

/*
 * AFTER THE FIRST NUMBER (Batch SIMPLE-8, H7): what the home's clocks need
 * but its first number does not (the zone table, src/lib/useZoneTable.ts)
 * is asked for once a tile shows a value, so it does not share the slow line
 * with what that number waits on; at most `capMs` later when no number comes.
 * Returns a cancel.
 */
const numberWaiting: (() => void)[] = []
export function afterHomeNumber(run: () => void, capMs: number): () => void {
  let done = false
  const go = () => {
    if (done) return
    done = true
    clearTimeout(cap)
    const at = numberWaiting.indexOf(go)
    if (at !== -1) numberWaiting.splice(at, 1)
    run()
  }
  const cap = setTimeout(go, capMs)
  if (numberShown) go()
  else numberWaiting.push(go)
  return () => {
    done = true
    clearTimeout(cap)
    const at = numberWaiting.indexOf(go)
    if (at !== -1) numberWaiting.splice(at, 1)
  }
}

/** Every tile drawn; only the first call counts. */
export function markHomeTiles(): void {
  if (allTiles !== null) return
  allTiles = nowMs() ?? 0
  for (const w of waiting.splice(0)) w()
}

/** For tests. */
export function resetHomeSpeed(): void {
  firstNumber = null
  numberShown = false
  allTiles = null
  waiting.length = 0
  numberWaiting.length = 0
}

/*
 * AFTER THE HOME, NOT BEFORE IT (Batch SIMPLE-6, H7 step 4). What the home
 * does not draw (every page's code, the drone tile's airspace files) waits
 * until every tile is drawn and the phone is idle, so on a slow network it
 * does not share the line with the forecast the first number waits on.
 * measurements/2026-12-06-home-speed.md has the request log before and after.
 * `capMs`: when the home is not open, or never finishes, it runs anyway then.
 * Returns a cancel.
 */
const waiting: (() => void)[] = []
export const IDLE_WAIT_MS = 2_000
export function afterHomeDrawn(run: () => void, capMs: number): () => void {
  let done = false
  let idle: number | null = null
  const go = () => {
    if (done) return
    done = true
    clearTimeout(cap)
    const w = typeof window === 'undefined' ? null : (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number })
    if (w?.requestIdleCallback !== undefined) idle = w.requestIdleCallback(run, { timeout: IDLE_WAIT_MS })
    else idle = setTimeout(run, 0) as unknown as number
  }
  const cap = setTimeout(go, capMs)
  if (allTiles !== null) go()
  else waiting.push(go)
  return () => {
    done = true
    clearTimeout(cap)
    const i = waiting.indexOf(go)
    if (i >= 0) waiting.splice(i, 1)
    if (idle !== null) {
      const w = typeof window === 'undefined' ? null : (window as Window & { cancelIdleCallback?: (id: number) => void })
      if (w?.cancelIdleCallback !== undefined) w.cancelIdleCallback(idle)
      clearTimeout(idle)
    }
  }
}

/** What the browser and the marks say now. */
export function readSpeedFacts(): SpeedFacts {
  let paint: number | null = null
  let requests = 0
  let bytes = 0
  let sizeHidden = false
  try {
    paint = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null
    const nav = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
    const res = performance.getEntriesByType('resource') as PerformanceResourceTiming[]
    for (const e of [...nav, ...res]) {
      requests += 1
      /* transferSize 0 with a body: from the cache, or another host that does not allow timing. */
      if (e.transferSize > 0) bytes += e.transferSize
      else if (e.decodedBodySize === 0 && e.responseStart === 0) sizeHidden = true
    }
  } catch {
    /* No performance timeline: the line says what it has. */
  }
  return { paint, number: firstNumber, tiles: allTiles, requests, bytes, sizeHidden }
}

const secs = (ms: number | null): string => (ms === null ? '—' : `${(ms / 1000).toFixed(1)} s`)

/** The Debug line, pure (src/lib/homeSpeed.test.ts). */
export function speedLine(f: SpeedFacts): string {
  const kb = Math.round(f.bytes / 1024)
  return `paint ${secs(f.paint)} · first number ${secs(f.number)} · all tiles ${secs(f.tiles)} · ${f.requests} requests · ${f.sizeHidden ? 'at least ' : ''}${kb} KB`
}
