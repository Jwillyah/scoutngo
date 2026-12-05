/*
 * A TAP ON A HOME TILE: SEEN AT ONCE, OPENED ONCE (Batch SIMPLE-5, C1: "taps
 * feel frozen"; 4 Dec 6:01 PM, the Sky tile did nothing visible, Jwilly kept
 * tapping, the page came much later).
 *
 * Three things, none of them about what a page shows:
 *
 *  1. PRESSED AT ONCE. The finger going down marks the tile (data-pressed);
 *     src/styles/home-tiles.css draws it pressed. On an iPhone :active alone
 *     is not drawn for a div, and a browser tab showed nothing at all.
 *  2. THE PRESS IS PAINTED BEFORE THE PAGE IS BUILT. The page opens after the
 *     next frame (afterPaint), so even a slow page cannot swallow the press.
 *  3. ONE NAVIGATION PER TAP. A second tap within HOLD_MS of the first opens
 *     nothing, and a tap made before the page was on the glass (queued while
 *     the main thread was busy) is dropped rather than landing on whatever
 *     the new page put under the finger.
 */

/** How long after a tile opens a page another tap is taken as the same one, ms. */
export const HOLD_MS = 600

/**
 * The rule, pure: a tap at `at` (ms, the page clock) may navigate when no
 * navigation was taken in the HOLD_MS before it. Taking one starts the hold.
 */
export function createTapGuard(holdMs = HOLD_MS) {
  let last = Number.NEGATIVE_INFINITY
  return {
    take(at: number): boolean {
      if (at - last < holdMs && at >= last) return false
      last = at
      return true
    },
    /** When the last navigation was taken (tests). */
    get last() {
      return last
    },
  }
}

/**
 * Whether a click should be dropped as an echo of a navigation taken at `navAt`
 * whose page went on the glass at `shownAt` (null: not yet): its pointer went
 * down before the page could be seen, or within the hold.
 */
export function isEcho(clickAt: number, navAt: number, shownAt: number | null, holdMs = HOLD_MS): boolean {
  if (clickAt < navAt) return false
  if (shownAt === null || clickAt < shownAt) return true
  return clickAt - navAt < holdMs
}

const guard = createTapGuard()

/** The selector of what a press marks: the tiles, the Weather tile, the moment card. */
const PRESSABLE = '[data-tile], .hmoment'

let installed = false
/** When the last finger went down on a tile: the tap's own time, not the time its handler got to run. */
let downAt: number | null = null
/** Marks the pressed tile while a finger (or mouse) is down on it. Once, from App. */
export function installTilePress(): void {
  if (installed || typeof document === 'undefined') return
  installed = true
  let pressed: Element | null = null
  const clear = () => {
    pressed?.removeAttribute('data-pressed')
    pressed = null
  }
  document.addEventListener(
    'pointerdown',
    (e) => {
      clear()
      const t = e.target instanceof Element ? e.target.closest(PRESSABLE) : null
      if (t === null) return
      pressed = t
      downAt = e.timeStamp
      t.setAttribute('data-pressed', '')
    },
    { capture: true, passive: true },
  )
  /* Kept through the click (the page opens a frame later), let go after it. */
  for (const type of ['pointercancel', 'click'] as const) document.addEventListener(type, () => requestAnimationFrame(() => requestAnimationFrame(clear)), { capture: true, passive: true })
  document.addEventListener('pointerup', (e) => {
    if (pressed !== null && !(e.target instanceof Node && pressed.contains(e.target))) clear()
  }, { capture: true, passive: true })
}

/** Runs `fn` after the next frame has been painted (the press first, then the work). */
export function afterPaint(fn: () => void): void {
  if (typeof requestAnimationFrame !== 'function') {
    setTimeout(fn, 0)
    return
  }
  requestAnimationFrame(() => setTimeout(fn, 0))
}

/** Resolves after the next paint: a page's shell first, the heavy decode after it. */
export const nextPaint = (): Promise<void> => new Promise((done) => afterPaint(done))

/**
 * A tile's tap: false when it is the same tap again (do nothing). Otherwise
 * true, and every click until the page is on the glass, or within the hold,
 * is dropped before it reaches anything.
 */
export function takeTileTap(now: number = downAt ?? performance.now()): boolean {
  downAt = null
  if (!guard.take(now)) return false
  if (typeof window === 'undefined') return true
  const navAt = now
  let shownAt: number | null = null
  /* On the glass: two frames after the page's state is set (afterPaint, then its render). */
  afterPaint(() => requestAnimationFrame(() => requestAnimationFrame(() => (shownAt = performance.now()))))
  const drop = (e: Event) => {
    if (isEcho(e.timeStamp, navAt, shownAt)) {
      e.stopPropagation()
      e.preventDefault()
    }
  }
  window.addEventListener('click', drop, true)
  /* Gone once the hold is over and the page is up; a late timer only keeps it longer, and the rule above still reads the clicks' own times. */
  const off = () => {
    if (shownAt === null) {
      setTimeout(off, HOLD_MS)
      return
    }
    window.removeEventListener('click', drop, true)
  }
  setTimeout(off, HOLD_MS)
  return true
}
