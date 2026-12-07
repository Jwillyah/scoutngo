/*
 * PULL TO REFRESH, THE STANDARD WAY (Batch SIMPLE-6, H5; 6 Dec 4:17 PM: a
 * "Release to refresh" pill floated on top of the Weather tile's hour strip,
 * because the pill moved down over a page that stayed still).
 *
 * The whole page slides down with the finger and the indicator sits in the gap
 * it opens ABOVE the content, never over a tile:
 *
 *   pulling     the page's offset follows the finger (damped); one small
 *               spinner in the gap turns with the distance
 *   ready       past PULL_SNAP_PX of offset; a light buzz on the crossing
 *               (Android: navigator.vibrate; the iPhone has none for the web)
 *   refreshing  released past the snap: ONE refresh; the page settles to
 *               PULL_HOLD_PX and the spinner spins until the data lands
 *   updated     the data landed: "Updated 4:18 PM" in the gap for
 *               UPDATED_SHOW_MS, fading; then the page settles back
 *   settling    the page goes back to 0 (no indicator), then idle
 *
 * Pure: the hook (src/lib/usePullRefresh.ts) feeds it touches and the
 * engine's state, and does what it says. Only in the installed app
 * (src/lib/displayMode.ts): in a Safari or Chrome tab the browser owns the pull.
 */

/** Finger travel before a move down is a pull (a tap never gets this far). */
export const PULL_START_PX = 12
/** The page's offset at which a release refreshes. */
export const PULL_SNAP_PX = 70
/** The page never goes further down than this. */
export const PULL_MAX_PX = 120
/** The page's offset while the refresh runs: room for the spinner, or the one "Updated" line. */
export const PULL_HOLD_PX = 48
/** The spinner's full size. */
export const PULL_SPINNER_PX = 24
/** Clear space kept between the indicator and the content under it. */
export const PULL_CLEAR_PX = 4
/** How long "Updated 4:18 PM" shows, fading, before the page settles back. */
export const UPDATED_SHOW_MS = 1_000
/** The page's settle back, in the CSS too (src/styles/home-tiles.css .homep[data-pull]). */
export const SETTLE_MS = 280
/** A refresh that has not landed by then lets the page go back; the thin top line keeps running. */
export const HOLD_LONGEST_MS = 12_000
/** The finger's travel counts this much on the page: the page lags the finger, as it does on iOS. */
const DAMP = 0.6

/** The page's offset for a finger `down` px below where it started (0 until PULL_START_PX). */
export function pullOffset(down: number): number {
  const d = Math.max(0, down - PULL_START_PX) * DAMP
  if (d <= PULL_SNAP_PX) return d
  /* Past the snap the page resists more and more, never past PULL_MAX_PX. */
  const room = PULL_MAX_PX - PULL_SNAP_PX
  return PULL_SNAP_PX + room * (1 - Math.exp(-(d - PULL_SNAP_PX) / room))
}

/** Where the indicator is drawn for a page `offset` px down: inside the gap, centred, never reaching the content. */
export interface PullIndicatorBox {
  /** px below the top of the home's content box (under the status bar). */
  top: number
  /** The spinner's drawn size, px (smaller while the gap is too small for all of it; 0 hides it). */
  size: number
  /** The spinner's turn, degrees: 0 → 270 as the offset reaches the snap. */
  turn: number
  opacity: number
}

/**
 * The gap is the home's top padding (`padTop`, 6 px in app.css .home) plus the offset; the
 * indicator is centred in it and kept PULL_CLEAR_PX clear of the content's new top edge.
 */
export function pullIndicatorBox(offset: number, padTop = 6): PullIndicatorBox {
  const gap = padTop + Math.max(0, offset)
  const size = Math.max(0, Math.min(PULL_SPINNER_PX, gap - 2 * PULL_CLEAR_PX))
  const top = (gap - size) / 2
  const share = Math.min(1, Math.max(0, offset) / PULL_SNAP_PX)
  return { top, size, turn: Math.round(share * 270), opacity: size < 8 ? 0 : Math.max(0.35, share) }
}

export type PullPhase = 'idle' | 'pulling' | 'ready' | 'refreshing' | 'updated' | 'settling'

export interface PullState {
  phase: PullPhase
  /** The page's offset, px. */
  offset: number
  /** The finger's start, while a touch may become a pull. */
  start: { x: number; y: number; on: boolean } | null
  /** When the refresh was asked (ms), while it runs. */
  since: number | null
  /** When the current phase began (ms), for the timed phases. */
  at: number
  /** "Updated 4:18 PM": the landing time, while that line shows. */
  updatedAt: number | null
  /** The engine said refreshing since the pull was released. */
  seen: boolean
}

export const PULL_IDLE: PullState = { phase: 'idle', offset: 0, start: null, since: null, at: 0, updatedAt: null, seen: false }

export type PullEvent =
  | { kind: 'start'; x: number; y: number; touches: number; now: number }
  | { kind: 'move'; x: number; y: number; now: number }
  | { kind: 'end'; now: number }
  | { kind: 'cancel'; now: number }
  /** The engine (src/lib/freshness.ts engineView): its state, and the oldest last-good time of what goes stale. */
  | { kind: 'engine'; state: 'ok' | 'refreshing' | 'failed'; oldestAt: number | null; now: number }
  | { kind: 'tick'; now: number }

export interface PullStep {
  state: PullState
  /** Ask every source again, now (exactly once per pull). */
  refresh: boolean
  /** A light buzz: the pull just crossed the snap. */
  buzz: boolean
}

const step = (state: PullState, refresh = false, buzz = false): PullStep => ({ state, refresh, buzz })

export function pullStep(s: PullState, e: PullEvent): PullStep {
  switch (e.kind) {
    case 'start': {
      /* A second pull waits until the first has settled; two fingers are a pinch, not a pull. */
      if (s.phase !== 'idle') return step(s)
      return step({ ...PULL_IDLE, start: e.touches === 1 ? { x: e.x, y: e.y, on: false } : null, at: e.now })
    }
    case 'move': {
      const st = s.start
      if (st === null || (s.phase !== 'idle' && s.phase !== 'pulling' && s.phase !== 'ready')) return step(s)
      const down = e.y - st.y
      const side = Math.abs(e.x - st.x)
      if (!st.on) {
        if (down > PULL_START_PX && down > side * 1.5) {
          /* fall through: a pull */
        } else if (side > PULL_START_PX || down < -PULL_START_PX) {
          /* Sideways (the hour strip) or up: not a pull, for the rest of this touch. */
          return step({ ...s, start: null })
        } else return step(s)
      }
      const offset = pullOffset(down)
      const phase: PullPhase = offset >= PULL_SNAP_PX ? 'ready' : 'pulling'
      return step({ ...s, start: { ...st, on: true }, offset, phase, at: e.now }, false, phase === 'ready' && s.phase !== 'ready')
    }
    case 'end': {
      if (s.phase === 'ready') return step({ ...s, phase: 'refreshing', offset: PULL_HOLD_PX, start: null, since: e.now, at: e.now }, true)
      if (s.phase === 'pulling') return step({ ...s, phase: 'settling', offset: 0, start: null, at: e.now })
      return step({ ...s, start: null })
    }
    case 'cancel': {
      if (s.phase === 'pulling' || s.phase === 'ready') return step({ ...s, phase: 'settling', offset: 0, start: null, at: e.now })
      return step({ ...s, start: null })
    }
    case 'engine': {
      if (s.phase !== 'refreshing' || s.since === null) return step(s)
      if (e.state === 'refreshing') return step(s.seen ? s : { ...s, seen: true })
      /* Landed. "Updated" only when every source that goes stale answered after the pull: never a time it did not get. */
      if (e.state === 'ok' && e.oldestAt !== null && e.oldestAt >= s.since) return step({ ...s, phase: 'updated', updatedAt: e.now, at: e.now })
      /* A failed refresh says so on the one line (RefreshLine), and one that ran but left a source older says nothing: the gap just closes. Not seen running yet (the view from before the pull, "failed" included): wait. */
      if (s.seen) return step({ ...s, phase: 'settling', offset: 0, at: e.now })
      return step(s)
    }
    case 'tick': {
      if (s.phase === 'refreshing' && e.now - s.at >= HOLD_LONGEST_MS) return step({ ...s, phase: 'settling', offset: 0, at: e.now })
      if (s.phase === 'updated' && e.now - s.at >= UPDATED_SHOW_MS) return step({ ...s, phase: 'settling', offset: 0, updatedAt: null, at: e.now })
      if (s.phase === 'settling' && e.now - s.at >= SETTLE_MS) return step({ ...PULL_IDLE, at: e.now })
      return step(s)
    }
  }
}

/** The next moment a 'tick' changes something, for the hook's one timer; null when nothing is timed. */
export function pullNextTick(s: PullState): number | null {
  if (s.phase === 'refreshing') return s.at + HOLD_LONGEST_MS
  if (s.phase === 'updated') return s.at + UPDATED_SHOW_MS
  if (s.phase === 'settling') return s.at + SETTLE_MS
  return null
}
