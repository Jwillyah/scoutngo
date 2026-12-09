import { describe, expect, it } from 'vitest'
import { BACK_FRACTION, EDGE_ZONE_PX, FLICK_MIN_PX, FLICK_PX_PER_MS, crossedBackLine, decideSwipe, releaseSwipe, startsAtEdge, swipeOffset, swipeProgress, swipeVelocity } from './edgeSwipe.ts'

/* SIMPLE-8, 4.7: the edge swipe back's decision, from where the finger started, how far and how fast it went, and the width. */
const W = 390

describe('where a swipe back may start', () => {
  it('within 20 px of the left edge', () => {
    expect(EDGE_ZONE_PX).toBe(20)
    expect(startsAtEdge(0)).toBe(true)
    expect(startsAtEdge(12)).toBe(true)
    expect(startsAtEdge(20)).toBe(true)
  })
  it('never further in: the map, a chart, a slider or the hour strip own their sideways drags', () => {
    expect(startsAtEdge(21)).toBe(false)
    expect(startsAtEdge(60)).toBe(false)
    expect(startsAtEdge(W / 2)).toBe(false)
    expect(startsAtEdge(Number.NaN)).toBe(false)
    expect(startsAtEdge(-1)).toBe(false)
  })
})

describe('deciding the touch', () => {
  it('waits for a few pixels', () => {
    expect(decideSwipe(4, 3)).toBe('undecided')
  })
  it('rightwards and mostly sideways is the swipe', () => {
    expect(decideSwipe(12, 2)).toBe('swipe')
    expect(decideSwipe(10, 10)).toBe('swipe')
  })
  it('up, down or leftwards lets go: the page scrolls as it would have', () => {
    expect(decideSwipe(3, 14)).toBe('not')
    expect(decideSwipe(8, -12)).toBe('not')
    expect(decideSwipe(-12, 0)).toBe('not')
  })
})

describe('the page follows the finger', () => {
  it('1:1, never left of where it was, never past the width', () => {
    expect(swipeOffset(100, W)).toBe(100)
    expect(swipeOffset(-30, W)).toBe(0)
    expect(swipeOffset(500, W)).toBe(W)
    expect(swipeProgress(195, W)).toBe(0.5)
    expect(swipeProgress(10, 0)).toBe(0)
  })
})

describe('the release', () => {
  it('past 35% of the width goes back, slow or not', () => {
    expect(BACK_FRACTION).toBe(0.35)
    expect(releaseSwipe({ dx: 0.35 * W, velocity: 0, width: W })).toBe('back')
    expect(releaseSwipe({ dx: 300, velocity: -0.2, width: W })).toBe('back')
  })
  it('short of it and slow snaps back', () => {
    expect(releaseSwipe({ dx: 0.34 * W, velocity: 0.1, width: W })).toBe('snap')
    expect(releaseSwipe({ dx: 40, velocity: 0, width: W })).toBe('snap')
  })
  it('a fast flick goes back from short of the line', () => {
    expect(releaseSwipe({ dx: 60, velocity: FLICK_PX_PER_MS, width: W })).toBe('back')
    expect(releaseSwipe({ dx: 60, velocity: 1.2, width: W })).toBe('back')
  })
  it('a twitch is not a flick', () => {
    expect(releaseSwipe({ dx: FLICK_MIN_PX - 1, velocity: 2, width: W })).toBe('snap')
  })
  it('a flick back leftwards snaps', () => {
    expect(releaseSwipe({ dx: 100, velocity: -0.8, width: W })).toBe('snap')
  })
  it('no width, or no number, never navigates', () => {
    expect(releaseSwipe({ dx: 300, velocity: 1, width: 0 })).toBe('snap')
    expect(releaseSwipe({ dx: Number.NaN, velocity: 1, width: W })).toBe('snap')
  })
  it('the light tick: crossing the line either way, not moving past it', () => {
    expect(crossedBackLine(130, 140, W)).toBe(true)
    expect(crossedBackLine(140, 130, W)).toBe(true)
    expect(crossedBackLine(140, 200, W)).toBe(false)
    expect(crossedBackLine(10, 100, W)).toBe(false)
  })
})

describe('the finger speed', () => {
  it('is read over the last 100 ms', () => {
    const samples = [
      { t: 0, x: 10 },
      { t: 200, x: 20 },
      { t: 260, x: 50 },
      { t: 300, x: 90 },
    ]
    /* From t 200 to 300: 70 px in 100 ms; the slow start does not count. */
    expect(swipeVelocity(samples)).toBeCloseTo(0.7)
  })
  it('a long gap still gives the last two samples', () => {
    expect(swipeVelocity([{ t: 0, x: 10 }, { t: 500, x: 60 }])).toBeCloseTo(0.1)
  })
  it('one sample, or none, is still', () => {
    expect(swipeVelocity([{ t: 0, x: 10 }])).toBe(0)
    expect(swipeVelocity([])).toBe(0)
  })
})
