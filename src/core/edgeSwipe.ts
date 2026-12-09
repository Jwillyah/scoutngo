/*
 * SWIPE BACK FROM THE LEFT EDGE (SIMPLE-8, 4.7).
 *
 * In the installed iPhone app (standalone) iOS gives a web app no swipe-back:
 * the only way back was the ‹ at the top left, a long reach for a thumb. A
 * touch that starts within EDGE_ZONE_PX of the left edge and drags right now
 * slides the page off with the finger; released past BACK_FRACTION of the
 * width, or flicked, it goes back (the page's own ‹ is pressed); otherwise it
 * snaps back.
 *
 *   start     x <= EDGE_ZONE_PX, one finger. Anything that starts further in
 *             (the map, a chart, a slider, the hour strip) never navigates:
 *             those surfaces own their sideways drags (docs/gestures.md)
 *   decide    after DECIDE_PX of travel: rightwards and at least as much
 *             sideways as up or down is the swipe; anything else lets go
 *             and the page scrolls as it would have
 *   follow    the page sits under the finger, 1:1, never left of 0
 *   release   past BACK_FRACTION of the width, or faster than FLICK_PX_PER_MS
 *             rightwards (and past FLICK_MIN_PX): back; otherwise snap
 *
 * Pure: the browser half is src/lib/edgeSwipeBack.ts. Where it runs (only
 * the installed iPhone app, src/lib/displayMode.ts isIphoneInstalled) is not
 * decided here.
 */

/** How far in from the left edge a touch may start and still be a swipe back, px. */
export const EDGE_ZONE_PX = 20
/** Finger travel before the touch is decided: a swipe back, or not. */
export const DECIDE_PX = 10
/** Released past this share of the width, the page goes back. */
export const BACK_FRACTION = 0.35
/** A rightward flick at least this fast goes back from anywhere past FLICK_MIN_PX. */
export const FLICK_PX_PER_MS = 0.5
/** A flick shorter than this is a twitch, not a swipe. */
export const FLICK_MIN_PX = 30
/** The finger's speed is read over its last this many ms. */
export const VELOCITY_WINDOW_MS = 100
/** The page's slide out (back) or in (snap), in the CSS transition too. */
export const SWIPE_SETTLE_MS = 200

/** Whether a touch starting at `x` px from the left may become a swipe back. */
export function startsAtEdge(x: number): boolean {
  return Number.isFinite(x) && x >= 0 && x <= EDGE_ZONE_PX
}

/** After a move of (dx, dy) from the start: still deciding, the swipe back, or not ours. */
export function decideSwipe(dx: number, dy: number): 'undecided' | 'swipe' | 'not' {
  if (Math.hypot(dx, dy) < DECIDE_PX) return 'undecided'
  return dx > 0 && dx >= Math.abs(dy) ? 'swipe' : 'not'
}

/** Where the page sits for a finger `dx` px right of where it started: 1:1, between 0 and the width. */
export function swipeOffset(dx: number, width: number): number {
  return Math.min(Math.max(0, dx), Math.max(0, width))
}

/** How far the page is through the swipe, 0 → 1 (the dim under it follows this). */
export function swipeProgress(dx: number, width: number): number {
  return width > 0 ? swipeOffset(dx, width) / width : 0
}

/** Whether the page has crossed the back line, BACK_FRACTION of the width. */
export function pastBackLine(dx: number, width: number): boolean {
  return width > 0 && dx >= BACK_FRACTION * width
}

/** One finger sample: when (ms) and where (px from the left). */
export interface SwipeSample {
  t: number
  x: number
}

/** The finger's speed rightwards, px/ms, over its last VELOCITY_WINDOW_MS (0 with fewer than two samples). */
export function swipeVelocity(samples: readonly SwipeSample[]): number {
  if (samples.length < 2) return 0
  const last = samples[samples.length - 1]
  let first = samples[samples.length - 2]
  for (let i = samples.length - 2; i >= 0; i -= 1) {
    if (last.t - samples[i].t > VELOCITY_WINDOW_MS) break
    first = samples[i]
  }
  const dt = last.t - first.t
  return dt > 0 ? (last.x - first.x) / dt : 0
}

/** What a release does: back, or the page snaps back where it was. */
export function releaseSwipe(input: { dx: number; velocity: number; width: number }): 'back' | 'snap' {
  const { dx, velocity, width } = input
  if (!(width > 0) || !Number.isFinite(dx)) return 'snap'
  if (pastBackLine(dx, width)) return 'back'
  if (velocity >= FLICK_PX_PER_MS && dx >= FLICK_MIN_PX) return 'back'
  return 'snap'
}

/** Whether a move from `before` to `after` crossed the back line, either way: the moment for a light tick. */
export function crossedBackLine(before: number, after: number, width: number): boolean {
  return pastBackLine(before, width) !== pastBackLine(after, width)
}
