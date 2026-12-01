import { describe, expect, it } from 'vitest'
import { ErroredTiles, REASK_AFTER_MS, REASK_MAX_MS, type RetryDeps } from './tileRetry.ts'

/*
 * Batch SIMPLE-4, Section 2.7 (26 Nov: "basemap seams / a blurry half"). A
 * basemap tile that failed once was never asked for again while on screen,
 * and MapLibre drew a coarser tile in its place for the rest of the visit.
 * Now a failed source is asked again, later while the network is up, and at
 * once when it comes back.
 */
function harness(online = true) {
  let t = 0
  const timers: { at: number; fn: () => void; id: number }[] = []
  let next = 1
  const asked: string[][] = []
  const state = { online }
  const deps: RetryDeps = {
    reask: (s) => asked.push(s),
    online: () => state.online,
    now: () => t,
    setTimeout: (fn, ms) => {
      const id = next++
      timers.push({ at: t + ms, fn, id })
      return id
    },
    clearTimeout: (id) => {
      const k = timers.findIndex((x) => x.id === id)
      if (k >= 0) timers.splice(k, 1)
    },
  }
  const advance = (ms: number) => {
    const until = t + ms
    for (;;) {
      timers.sort((a, b) => a.at - b.at)
      const due = timers[0]
      if (due === undefined || due.at > until) break
      timers.shift()
      t = due.at
      due.fn()
    }
    t = until
  }
  return { deps, asked, advance, state, pending: () => timers.length }
}

describe('a basemap tile that failed is asked again', () => {
  it('a failure is asked again after REASK_AFTER_MS, once for many failures of the same source', () => {
    const h = harness()
    const w = new ErroredTiles(h.deps)
    w.failed('esri')
    w.failed('esri')
    w.failed('esri-underlay')
    h.advance(REASK_AFTER_MS - 1)
    expect(h.asked).toEqual([])
    h.advance(1)
    expect(h.asked).toEqual([['esri', 'esri-underlay']])
    /* Nothing more failed: nothing more is asked. */
    h.advance(REASK_MAX_MS * 3)
    expect(h.asked).toHaveLength(1)
  })

  it('failing again waits twice as long each time, up to REASK_MAX_MS', () => {
    const h = harness()
    const w = new ErroredTiles(h.deps)
    const waits: number[] = []
    for (let k = 0; k < 6; k += 1) {
      w.failed('esri')
      waits.push(w.delay())
      h.advance(w.delay())
    }
    expect(waits).toEqual([REASK_AFTER_MS, REASK_AFTER_MS * 2, REASK_AFTER_MS * 4, REASK_MAX_MS, REASK_MAX_MS, REASK_MAX_MS])
    expect(h.asked).toHaveLength(6)
  })

  it('offline, the clock does not ask; the network coming back asks at once', () => {
    const h = harness(false)
    const w = new ErroredTiles(h.deps)
    w.failed('esri')
    h.advance(REASK_MAX_MS * 2)
    expect(h.asked).toEqual([])
    h.state.online = true
    w.online()
    expect(h.asked).toEqual([['esri']])
    /* Back online with nothing failed: nothing to ask. */
    w.online()
    expect(h.asked).toHaveLength(1)
  })

  it('a failure long after the last run is asked again soon, not after the longest wait', () => {
    const h = harness()
    const w = new ErroredTiles(h.deps)
    for (let k = 0; k < 4; k += 1) {
      w.failed('esri')
      h.advance(w.delay())
    }
    h.advance(REASK_MAX_MS * 3)
    w.failed('esri')
    expect(w.delay()).toBe(REASK_AFTER_MS)
  })

  it('gone with the map: nothing is asked after dispose', () => {
    const h = harness()
    const w = new ErroredTiles(h.deps)
    w.failed('esri')
    w.dispose()
    h.advance(REASK_MAX_MS)
    expect(h.asked).toEqual([])
    expect(h.pending()).toBe(0)
  })
})
