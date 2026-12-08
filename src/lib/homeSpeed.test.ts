import { afterEach, describe, expect, it, vi } from 'vitest'
import { afterHomeDrawn, afterHomeNumber, IDLE_WAIT_MS, markHomeNumber, markHomeTiles, readSpeedFacts, resetHomeSpeed, speedLine } from './homeSpeed.ts'

/* Batch SIMPLE-6, H7: Settings › Debug › Speed. */
describe('the Debug speed line', () => {
  afterEach(() => resetHomeSpeed())

  it('says each moment in seconds, the requests and the KB', () => {
    expect(speedLine({ paint: 812, number: 1130, tiles: 2420, requests: 41, bytes: 612 * 1024, sizeHidden: false })).toBe('paint 0.8 s · first number 1.1 s · all tiles 2.4 s · 41 requests · 612 KB')
  })

  it('says a dash for a moment it does not know, never a zero', () => {
    const line = speedLine({ paint: null, number: null, tiles: null, requests: 3, bytes: 0, sizeHidden: true })
    expect(line).toBe('paint — · first number — · all tiles — · 3 requests · at least 0 KB')
    expect(line).not.toMatch(/0\.0 s/)
  })

  it('keeps only the first mark of each moment in a page load', () => {
    markHomeNumber()
    const first = readSpeedFacts().number
    expect(first).not.toBeNull()
    markHomeNumber()
    expect(readSpeedFacts().number).toBe(first)
    expect(readSpeedFacts().tiles).toBeNull()
    markHomeTiles()
    expect(readSpeedFacts().tiles).not.toBeNull()
  })
})

/* Batch SIMPLE-6, H7 step 4: the pages' code and the drone tile's airspace files wait for the home. */
describe('after the home is drawn', () => {
  afterEach(() => {
    resetHomeSpeed()
    vi.useRealTimers()
  })

  it('runs only once every tile is drawn, then when idle', () => {
    vi.useFakeTimers()
    const run = vi.fn()
    afterHomeDrawn(run, 20_000)
    vi.advanceTimersByTime(5_000)
    expect(run).not.toHaveBeenCalled()
    markHomeTiles()
    vi.advanceTimersByTime(IDLE_WAIT_MS)
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('runs at the cap when the home never finishes (or is not open)', () => {
    vi.useFakeTimers()
    const run = vi.fn()
    afterHomeDrawn(run, 20_000)
    vi.advanceTimersByTime(20_000 + IDLE_WAIT_MS)
    expect(run).toHaveBeenCalledTimes(1)
    markHomeTiles()
    vi.advanceTimersByTime(IDLE_WAIT_MS)
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('runs at once (when idle) for a home drawn earlier, and never after a cancel', () => {
    vi.useFakeTimers()
    markHomeTiles()
    const run = vi.fn()
    afterHomeDrawn(run, 20_000)
    vi.advanceTimersByTime(IDLE_WAIT_MS)
    expect(run).toHaveBeenCalledTimes(1)
    const never = vi.fn()
    afterHomeDrawn(never, 20_000)()
    vi.advanceTimersByTime(30_000)
    expect(never).not.toHaveBeenCalled()
  })
})

/* Batch SIMPLE-8, H7: the zone table waits for the home's first number, not for every tile. */
describe('after the first number', () => {
  afterEach(() => {
    resetHomeSpeed()
    vi.useRealTimers()
  })

  it('runs when a tile first shows a value, once', () => {
    const run = vi.fn()
    afterHomeNumber(run, 4_000)
    expect(run).not.toHaveBeenCalled()
    markHomeNumber()
    expect(run).toHaveBeenCalledTimes(1)
    markHomeNumber()
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('runs at once when the number is already on screen', () => {
    markHomeNumber()
    const run = vi.fn()
    afterHomeNumber(run, 4_000)
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('runs at the cap when no number comes, and not at all once cancelled', () => {
    vi.useFakeTimers()
    const run = vi.fn()
    afterHomeNumber(run, 4_000)
    vi.advanceTimersByTime(3_999)
    expect(run).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(run).toHaveBeenCalledTimes(1)
    const never = vi.fn()
    const cancel = afterHomeNumber(never, 4_000)
    cancel()
    markHomeNumber()
    vi.advanceTimersByTime(10_000)
    expect(run).toHaveBeenCalledTimes(1)
    expect(never).not.toHaveBeenCalled()
  })
})
