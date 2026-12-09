import { describe, expect, it } from 'vitest'
import { PAGE_BACKS, edgeSwipeTracker, type SwipePage } from './edgeSwipeBack.ts'
import { BACK_CONTROLS } from './systemBack.ts'

/* SIMPLE-8, 4.7: the finger through the edge swipe, with a page that records what it was told. */
function rig(opts: { page?: boolean } = {}) {
  let t = 0
  const log = { follows: [] as number[], settled: [] as string[], presses: 0, ticks: 0 }
  const pending: (() => void)[] = []
  const page: SwipePage = {
    follow: (offset) => log.follows.push(offset),
    settle: (to, done) => {
      log.settled.push(to)
      pending.push(done)
    },
    press: () => {
      log.presses += 1
    },
  }
  const tracker = edgeSwipeTracker({
    width: () => 390,
    page: () => (opts.page === false ? null : page),
    now: () => t,
    tick: () => {
      log.ticks += 1
    },
  })
  /** A finger from (x0, y) to x1 in `steps` moves of `ms` each, then lifted. */
  const drag = (x0: number, x1: number, steps = 10, ms = 16, y = 400) => {
    const claimed = tracker.start(x0, y)
    const moves: string[] = []
    for (let i = 1; i <= steps; i += 1) {
      t += ms
      moves.push(tracker.move(x0 + ((x1 - x0) * i) / steps, y))
    }
    t += ms
    const end = tracker.end()
    return { claimed, moves, end }
  }
  const finish = () => {
    while (pending.length > 0) pending.shift()?.()
  }
  return { tracker, log, drag, finish, at: (ms: number) => (t += ms) }
}

describe('a swipe from the left edge', () => {
  it('past 35% of the width presses the page’s Back once the page has slid out', () => {
    const r = rig()
    const { claimed, moves, end } = r.drag(8, 8 + 200, 10, 40)
    expect(claimed).toBe(true)
    expect(moves.at(-1)).toBe('swipe')
    expect(end).toBe('back')
    expect(r.log.presses).toBe(0)
    r.finish()
    expect(r.log.presses).toBe(1)
  })
  it('the page follows the finger 1:1', () => {
    const r = rig()
    r.drag(10, 110, 10, 40)
    expect(r.log.follows.at(-1)).toBe(100)
  })
  it('short and slow snaps back and presses nothing', () => {
    const r = rig()
    const { end } = r.drag(10, 80, 10, 60)
    expect(end).toBe('snap')
    r.finish()
    expect(r.log.presses).toBe(0)
  })
  it('a fast flick short of the line goes back', () => {
    const r = rig()
    const { end } = r.drag(10, 100, 5, 16)
    expect(end).toBe('back')
    r.finish()
    expect(r.log.presses).toBe(1)
  })
  it('ticks once on crossing the line', () => {
    const r = rig()
    r.drag(5, 250, 20, 30)
    expect(r.log.ticks).toBe(1)
  })
})

describe('never anywhere else', () => {
  it('a swipe that starts beyond 20 px (the map, a chart, the hour strip) is never ours and never navigates', () => {
    for (const x0 of [21, 40, 120, 200]) {
      const r = rig()
      const { claimed, moves, end } = r.drag(x0, x0 + 300, 10, 16)
      expect(claimed).toBe(false)
      expect(moves.every((m) => m === 'pass')).toBe(true)
      expect(end).toBe('none')
      r.finish()
      expect(r.log.presses).toBe(0)
      expect(r.log.follows).toEqual([])
    }
  })
  it('no page on top (the home, a sheet over the page): nothing', () => {
    const r = rig({ page: false })
    const { claimed, end } = r.drag(5, 300)
    expect(claimed).toBe(false)
    expect(end).toBe('none')
    expect(r.log.presses).toBe(0)
  })
  it('up or down from the edge lets go: the page scrolls, nothing moves', () => {
    const r = rig()
    expect(r.tracker.start(6, 400)).toBe(true)
    expect(r.tracker.move(8, 420)).toBe('pass')
    expect(r.tracker.holding()).toBe(false)
    expect(r.tracker.end()).toBe('none')
    expect(r.log.follows).toEqual([])
  })
  it('a tap at the edge (on the ‹ itself) is not a swipe', () => {
    const r = rig()
    expect(r.tracker.start(12, 60)).toBe(true)
    expect(r.tracker.move(13, 61)).toBe('hold')
    expect(r.tracker.end()).toBe('none')
    expect(r.log.presses).toBe(0)
  })
  it('a cancelled touch snaps back', () => {
    const r = rig()
    r.tracker.start(5, 400)
    r.tracker.move(300, 400)
    expect(r.tracker.end(true)).toBe('snap')
    r.finish()
    expect(r.log.presses).toBe(0)
  })
  it('a second swipe while the first settles is not taken', () => {
    const r = rig()
    r.drag(5, 300)
    expect(r.tracker.start(5, 400)).toBe(false)
    r.finish()
    expect(r.tracker.start(5, 400)).toBe(true)
  })
})

describe('what it presses', () => {
  it('only a page’s Back, each one the system Back also knows', () => {
    for (const s of PAGE_BACKS) expect(BACK_CONTROLS as readonly string[]).toContain(s)
    expect(PAGE_BACKS as readonly string[]).not.toContain('.menu__x')
  })
})
