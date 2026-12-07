import { describe, expect, it } from 'vitest'
import {
  HOLD_LONGEST_MS,
  PULL_CLEAR_PX,
  PULL_HOLD_PX,
  PULL_IDLE,
  PULL_MAX_PX,
  PULL_SNAP_PX,
  PULL_START_PX,
  SETTLE_MS,
  UPDATED_SHOW_MS,
  pullIndicatorBox,
  pullNextTick,
  pullOffset,
  pullStep,
  type PullEvent,
  type PullState,
} from './pullGesture.ts'

/*
 * Batch SIMPLE-6, H5 (6 Dec 4:17 PM): while pulling, a "Release to refresh"
 * pill floated ON TOP of the Weather tile's hour strip. The pill moved down
 * (translate up to 80 px) over a page that stayed still. Now the page slides
 * and the indicator is drawn in the gap above it; a release past the snap
 * refreshes exactly once.
 */

/** Runs events from idle; returns the final state, how many refreshes and buzzes were asked. */
function run(events: PullEvent[], from: PullState = PULL_IDLE) {
  let s = from
  let refreshes = 0
  let buzzes = 0
  for (const e of events) {
    const r = pullStep(s, e)
    s = r.state
    if (r.refresh) refreshes += 1
    if (r.buzz) buzzes += 1
  }
  return { s, refreshes, buzzes }
}

const finger = (ys: number[], x = 195, t0 = 0): PullEvent[] => [
  { kind: 'start', x, y: ys[0] ?? 0, touches: 1, now: t0 },
  ...ys.slice(1).map((y, i): PullEvent => ({ kind: 'move', x, y, now: t0 + (i + 1) * 16 })),
]

describe('the geometry: the indicator is in the gap above the content, never over it', () => {
  it('for every offset 0 to the most, the indicator ends at least PULL_CLEAR_PX above the content and starts inside the gap', () => {
    for (let off = 0; off <= PULL_MAX_PX; off += 0.5) {
      for (const pad of [0, 6, 12]) {
        const b = pullIndicatorBox(off, pad)
        const contentTop = pad + off
        expect(b.top).toBeGreaterThanOrEqual(0)
        if (b.size > 0) expect(b.top + b.size).toBeLessThanOrEqual(contentTop - PULL_CLEAR_PX + 1e-9)
        expect(b.size).toBeLessThanOrEqual(24)
      }
    }
  })
  it('at the hold the spinner is drawn whole and seen', () => {
    const b = pullIndicatorBox(PULL_HOLD_PX)
    expect(b.size).toBe(24)
    expect(b.opacity).toBeGreaterThan(0.5)
  })
  it('the spinner turns with the pull, 0 at rest to 270° at the snap, and no further', () => {
    expect(pullIndicatorBox(0).turn).toBe(0)
    expect(pullIndicatorBox(PULL_SNAP_PX / 2).turn).toBe(135)
    expect(pullIndicatorBox(PULL_SNAP_PX).turn).toBe(270)
    expect(pullIndicatorBox(PULL_MAX_PX).turn).toBe(270)
  })
  it('a gap too small for a spinner draws none (opacity 0), so nothing is squeezed against a tile', () => {
    expect(pullIndicatorBox(0).opacity).toBe(0)
    expect(pullIndicatorBox(4).opacity).toBe(0)
  })
  it('the page follows the finger, damped, from PULL_START_PX, never past PULL_MAX_PX', () => {
    expect(pullOffset(0)).toBe(0)
    expect(pullOffset(PULL_START_PX)).toBe(0)
    expect(pullOffset(-50)).toBe(0)
    let last = 0
    for (let d = 0; d <= 2000; d += 5) {
      const o = pullOffset(d)
      expect(o).toBeGreaterThanOrEqual(last)
      expect(o).toBeLessThan(PULL_MAX_PX)
      last = o
    }
    /* The refresh audit's finger: 140 px down snaps; the snap is ~70 px of page. */
    expect(pullOffset(140)).toBeGreaterThanOrEqual(PULL_SNAP_PX)
    expect(pullOffset(100)).toBeLessThan(PULL_SNAP_PX)
  })
})

describe('the state machine', () => {
  it('a pull past the snap and a release: refresh fires once, the page holds while it runs', () => {
    const r = run([...finger([200, 230, 260, 300, 340]), { kind: 'end', now: 100 }])
    expect(r.refreshes).toBe(1)
    expect(r.buzzes).toBe(1)
    expect(r.s.phase).toBe('refreshing')
    expect(r.s.offset).toBe(PULL_HOLD_PX)
  })
  it('more moves past the snap buzz once, not on every move; back above and down again buzzes again', () => {
    expect(run(finger([200, 340, 360, 380, 400])).buzzes).toBe(1)
    expect(run(finger([200, 340, 250, 340])).buzzes).toBe(2)
  })
  it('a pull short of the snap: no refresh, the page settles back', () => {
    const r = run([...finger([200, 230, 260]), { kind: 'end', now: 100 }])
    expect(r.refreshes).toBe(0)
    expect(r.s.phase).toBe('settling')
    expect(r.s.offset).toBe(0)
  })
  it('pulled past the snap then back up before letting go: no refresh', () => {
    const r = run([...finger([200, 340, 210]), { kind: 'end', now: 100 }])
    expect(r.refreshes).toBe(0)
  })
  it('a tap, a sideways drag (the hour strip) and an upward one are not pulls', () => {
    expect(run([...finger([200, 203]), { kind: 'end', now: 50 }]).s.phase).toBe('idle')
    const side = run([{ kind: 'start', x: 100, y: 200, touches: 1, now: 0 }, { kind: 'move', x: 130, y: 203, now: 16 }, { kind: 'move', x: 130, y: 400, now: 32 }, { kind: 'end', now: 100 }])
    expect(side.refreshes).toBe(0)
    expect(side.s.phase).toBe('idle')
    const up = run([...finger([400, 380, 360, 500]), { kind: 'end', now: 100 }])
    expect(up.refreshes).toBe(0)
  })
  it('two fingers are a pinch, not a pull', () => {
    const r = run([{ kind: 'start', x: 195, y: 200, touches: 2, now: 0 }, { kind: 'move', x: 195, y: 400, now: 16 }, { kind: 'end', now: 30 }])
    expect(r.refreshes).toBe(0)
  })
  it('a cancelled touch (the system took it) never refreshes', () => {
    const r = run([...finger([200, 340]), { kind: 'cancel', now: 50 }, { kind: 'end', now: 60 }])
    expect(r.refreshes).toBe(0)
  })
  it('a second pull while one refresh runs asks nothing more', () => {
    const first = run([...finger([200, 340]), { kind: 'end', now: 50 }])
    const again = run([...finger([200, 340], 195, 100), { kind: 'end', now: 200 }], first.s)
    expect(first.refreshes + again.refreshes).toBe(1)
    expect(again.s.offset).toBe(PULL_HOLD_PX)
  })
  it('the data lands: "Updated" for a second, then the page settles, then idle', () => {
    let { s } = run([...finger([200, 340]), { kind: 'end', now: 1_000 }])
    s = pullStep(s, { kind: 'engine', state: 'refreshing', oldestAt: 500, now: 1_010 }).state
    expect(s.phase).toBe('refreshing')
    s = pullStep(s, { kind: 'engine', state: 'ok', oldestAt: 1_800, now: 1_900 }).state
    expect(s.phase).toBe('updated')
    expect(s.updatedAt).toBe(1_900)
    expect(pullNextTick(s)).toBe(1_900 + UPDATED_SHOW_MS)
    s = pullStep(s, { kind: 'tick', now: 1_900 + UPDATED_SHOW_MS }).state
    expect(s.phase).toBe('settling')
    expect(s.offset).toBe(0)
    s = pullStep(s, { kind: 'tick', now: 1_900 + UPDATED_SHOW_MS + SETTLE_MS }).state
    expect(s.phase).toBe('idle')
  })
  it('never "Updated" for data older than the pull: a refresh that left a source old, or failed, just closes the gap', () => {
    let { s } = run([...finger([200, 340]), { kind: 'end', now: 1_000 }])
    s = pullStep(s, { kind: 'engine', state: 'refreshing', oldestAt: 500, now: 1_010 }).state
    const old = pullStep(s, { kind: 'engine', state: 'ok', oldestAt: 900, now: 1_500 }).state
    expect(old.phase).toBe('settling')
    expect(old.updatedAt).toBeNull()
    const failed = pullStep(s, { kind: 'engine', state: 'failed', oldestAt: 500, now: 1_500 }).state
    expect(failed.phase).toBe('settling')
  })
  it('the view from before the pull (failed, or ok and older) does not end the refresh it has not seen start', () => {
    let { s } = run([...finger([200, 340]), { kind: 'end', now: 1_000 }])
    s = pullStep(s, { kind: 'engine', state: 'failed', oldestAt: 500, now: 1_001 }).state
    expect(s.phase).toBe('refreshing')
    s = pullStep(s, { kind: 'engine', state: 'ok', oldestAt: 500, now: 1_002 }).state
    expect(s.phase).toBe('refreshing')
  })
  it('a refresh that never lands lets the page go after HOLD_LONGEST_MS', () => {
    let { s } = run([...finger([200, 340]), { kind: 'end', now: 1_000 }])
    expect(pullNextTick(s)).toBe(1_000 + HOLD_LONGEST_MS)
    s = pullStep(s, { kind: 'tick', now: 1_000 + HOLD_LONGEST_MS - 1 }).state
    expect(s.phase).toBe('refreshing')
    s = pullStep(s, { kind: 'tick', now: 1_000 + HOLD_LONGEST_MS }).state
    expect(s.phase).toBe('settling')
  })
  it('a release past the snap refreshes once even when every move and the release come before a render (S0)', () => {
    /* The reducer is fed in order; nothing reads a render's state. */
    const r = run([{ kind: 'start', x: 195, y: 200, touches: 1, now: 0 }, { kind: 'move', x: 195, y: 340, now: 0 }, { kind: 'end', now: 0 }])
    expect(r.refreshes).toBe(1)
  })
})
