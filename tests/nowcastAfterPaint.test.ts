import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startNowcast } from '../src/lib/stormData.ts'

/*
 * THE PAGE FIRST, THE RADAR AFTER (SIMPLE-8d-2e 1, tap paint): the Weather
 * page's nowcast (27 radar tiles, the HRRR's 9, the lightning frames, each a
 * PNG decoded on the main thread) was asked in the effect of the page's first
 * render, and its decode ran in the frame the page first showed in. The first
 * ask now waits for the frame after that paint (src/lib/tapGuard.ts
 * afterPaint); a page closed before it asks nothing.
 */
describe('the nowcast is asked after the first paint', () => {
  let frames: (() => void)[] = []
  beforeEach(() => {
    vi.useFakeTimers()
    frames = []
    vi.stubGlobal('requestAnimationFrame', (cb: () => void) => {
      frames.push(cb)
      return frames.length
    })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })
  const paint = () => {
    const now = frames
    frames = []
    for (const f of now) f()
  }

  it('asks nothing in the render, nothing before the frame paints, then once, then every refresh', async () => {
    const ask = vi.fn(async () => undefined)
    const live = true
    const stop = startNowcast(ask, () => live, () => undefined, 1000)
    expect(ask).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(0)
    expect(ask, 'no paint yet').not.toHaveBeenCalled()
    paint()
    expect(ask, 'the frame itself: still not (a task after it)').not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(0)
    expect(ask).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1000)
    expect(ask).toHaveBeenCalledTimes(2)
    stop()
    await vi.advanceTimersByTimeAsync(5000)
    expect(ask).toHaveBeenCalledTimes(2)
  })

  it('a page closed before its first paint never asks', async () => {
    const ask = vi.fn(async () => undefined)
    let live = true
    const stop = startNowcast(ask, () => live, () => {
      live = false
    }, 1000)
    stop()
    paint()
    await vi.advanceTimersByTimeAsync(5000)
    expect(ask).not.toHaveBeenCalled()
  })
})
