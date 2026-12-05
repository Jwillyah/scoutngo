import { describe, expect, it } from 'vitest'
import { createTapGuard, HOLD_MS, isEcho } from './tapGuard.ts'

/* Batch SIMPLE-5, C1: double taps never queue two navigations. */
describe('the tile tap guard', () => {
  it('takes the first tap and refuses a second inside the hold', () => {
    const g = createTapGuard()
    expect(g.take(1000)).toBe(true)
    expect(g.take(1000 + 80)).toBe(false)
    expect(g.take(1000 + HOLD_MS - 1)).toBe(false)
  })

  it('takes a tap once the hold is over', () => {
    const g = createTapGuard()
    expect(g.take(1000)).toBe(true)
    expect(g.take(1000 + HOLD_MS)).toBe(true)
  })

  it('a refused tap does not extend the hold', () => {
    const g = createTapGuard()
    g.take(0)
    expect(g.take(HOLD_MS - 10)).toBe(false)
    expect(g.last).toBe(0)
    expect(g.take(HOLD_MS)).toBe(true)
  })

  it('three taps in a burst open one page', () => {
    const g = createTapGuard()
    const opened = [0, 120, 240].filter((t) => g.take(t))
    expect(opened).toEqual([0])
  })
})

describe('echo clicks after a tile opened a page', () => {
  it('drops a click made before the page was on the glass, however late it is handled', () => {
    /* 4 Dec: the main thread was busy for seconds; the queued taps were made while the home still showed. */
    expect(isEcho(3_000, 100, null)).toBe(true)
    expect(isEcho(3_000, 100, 7_000)).toBe(true)
  })

  it('drops a quick second tap inside the hold even once the page shows', () => {
    expect(isEcho(300, 100, 250)).toBe(true)
  })

  it('lets a click on the page through once it showed and the hold is over', () => {
    expect(isEcho(100 + HOLD_MS + 1, 100, 250)).toBe(false)
  })

  it('never drops the tap that opened the page (or anything before it)', () => {
    expect(isEcho(99, 100, null)).toBe(false)
  })
})
