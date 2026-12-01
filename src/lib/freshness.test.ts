import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { agoWords, ASK_GIVE_UP_MS, freshKey, freshTrack, keepFresh, LOADING_SHOW_MS, partFreshness, REFRESH_EVERY_MS, requestRefresh, resetFreshness, STALE_AFTER_MS, tileSays, type Answer, type Track } from './freshness.ts'

/*
 * BATCH SIMPLE-4, SECTION 1.1: THE ONE REFRESH RULE (src/lib/freshness.ts).
 * A store is asked on open, on return to the app (visibilitychange,
 * pageshow), every 10 minutes while the app is in front, after a failure at
 * 5, 20 and 60 s, and on request; and the one line a tile says is worked out
 * here from what the stores hold.
 */
const H = 3_600_000
const MIN = 60_000
const T0 = Date.UTC(2026, 10, 30, 17, 0)

/** A browser's document and window, enough for the rule: visibility, and the events it listens for. */
function page() {
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' as 'visible' | 'hidden' })
  const win = new EventTarget()
  vi.stubGlobal('document', doc)
  vi.stubGlobal('window', win)
  return {
    hide: () => {
      doc.visibilityState = 'hidden'
      doc.dispatchEvent(new Event('visibilitychange'))
    },
    show: () => {
      doc.visibilityState = 'visible'
      doc.dispatchEvent(new Event('visibilitychange'))
      win.dispatchEvent(new Event('pageshow'))
    },
  }
}

describe('the one refresh rule', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: T0 })
    resetFreshness()
  })
  afterEach(() => {
    resetFreshness()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('asks on open, every 10 min while open, and on return after 2 h in the background (visibilitychange and pageshow are one return)', async () => {
    const p = page()
    const asked: number[] = []
    const stop = keepFresh('test', 'spot', async (): Promise<Answer> => {
      asked.push(Date.now())
      return { ok: true, dataAt: Date.now() }
    })
    await vi.advanceTimersByTimeAsync(0)
    expect(asked).toEqual([T0])
    await vi.advanceTimersByTimeAsync(REFRESH_EVERY_MS)
    await vi.advanceTimersByTimeAsync(REFRESH_EVERY_MS)
    expect(asked.length).toBe(3)
    p.hide()
    const before = asked.length
    /* Two hours in the background: no asking (the minute's check sees the page hidden). */
    await vi.advanceTimersByTimeAsync(2 * H)
    expect(asked.length).toBe(before)
    p.show()
    await vi.advanceTimersByTimeAsync(0)
    expect(asked.length).toBe(before + 1)
    expect(asked.at(-1)).toBe(T0 + 20 * MIN + 2 * H)
    stop()
  })

  it('a second screen on the same store does not ask again; a store asked under a minute ago is not asked again on open', async () => {
    page()
    let n = 0
    const ask = async (): Promise<Answer> => {
      n += 1
      return { ok: true, dataAt: Date.now() }
    }
    const a = keepFresh('test', 'spot', ask)
    const b = keepFresh('test', 'spot', ask)
    await vi.advanceTimersByTimeAsync(0)
    expect(n).toBe(1)
    a()
    b()
    keepFresh('test', 'spot', ask)()
    expect(n).toBe(1)
    await vi.advanceTimersByTimeAsync(2 * MIN)
    const c = keepFresh('test', 'spot', ask)
    await vi.advanceTimersByTimeAsync(0)
    expect(n).toBe(2)
    c()
  })

  it('pull to refresh, the age and Retry ask at once', async () => {
    page()
    let n = 0
    const stop = keepFresh('test', 'spot', async (): Promise<Answer> => {
      n += 1
      return { ok: true, dataAt: Date.now() }
    })
    await vi.advanceTimersByTimeAsync(0)
    requestRefresh()
    await vi.advanceTimersByTimeAsync(0)
    expect(n).toBe(2)
    stop()
  })

  it('a failure is asked again at 5 s, 20 s and 60 s, and says why', async () => {
    page()
    const at: number[] = []
    const stop = keepFresh('test', 'spot', async (): Promise<Answer> => {
      at.push(Date.now() - T0)
      return { ok: false, reason: 'Could not reach the weather service.' }
    })
    await vi.advanceTimersByTimeAsync(90_000)
    expect(at).toEqual([0, 5_000, 25_000, 85_000])
    expect(freshTrack(freshKey('test', 'spot'))?.failed).toBe('Could not reach the weather service.')
    stop()
  })

  it('an ask that never comes back is given up: the next trigger asks again (a stuck ask held Surf at "2 h ago")', async () => {
    page()
    let n = 0
    const stop = keepFresh('test', 'spot', () => {
      n += 1
      return new Promise<Answer>(() => {})
    })
    await vi.advanceTimersByTimeAsync(LOADING_SHOW_MS + 1)
    expect(partFreshness([freshTrack(freshKey('test', 'spot'))], Date.now())).toEqual({ state: 'failed', dataAt: null, reason: 'No answer in 10 s.' })
    requestRefresh()
    expect(n).toBe(1)
    await vi.advanceTimersByTimeAsync(ASK_GIVE_UP_MS)
    requestRefresh()
    expect(n).toBe(2)
    stop()
  })
})

describe('what a tile says', () => {
  const now = T0
  const t = (over: Partial<Track>): Track => ({ askedAt: now - MIN, dataAt: now - MIN, asking: false, failed: null, ...over })

  it('fresh: nothing; loading under 10 s: the age only when what is shown is over 30 min old', () => {
    expect(tileSays({ fresh: partFreshness([t({})], now), shownAt: now - MIN, hasValue: true, now })).toBeNull()
    const loading = partFreshness([t({ asking: true, askedAt: now - 3_000, dataAt: now - 2 * H })], now)
    expect(loading.state).toBe('loading')
    expect(tileSays({ fresh: loading, shownAt: now - 2 * H, hasValue: true, now })).toEqual({ kind: 'age', words: '2 h ago' })
    expect(tileSays({ fresh: partFreshness([t({ asking: true, askedAt: now - 3_000 })], now), shownAt: now - 10 * MIN, hasValue: true, now })).toBeNull()
  })

  it('a failed refresh: "2 h ago · couldn\'t refresh", with the reason; slower than 10 s is failed too', () => {
    const failed = partFreshness([t({ failed: 'Could not reach the weather service.', dataAt: now - 2 * H })], now)
    expect(tileSays({ fresh: failed, shownAt: now - 2 * H, hasValue: true, now })).toEqual({ kind: 'failed', words: "2 h ago · couldn't refresh", reason: 'Could not reach the weather service.' })
    const slow = partFreshness([t({ asking: true, askedAt: now - LOADING_SHOW_MS - 1, dataAt: now - 2 * H })], now)
    expect(slow.state).toBe('failed')
  })

  it("nothing to show and the ask failed: Didn't load, with the reason (Section 1.2: never a blank tile)", () => {
    const failed = partFreshness([t({ failed: "The tide table didn't load.", dataAt: null })], now)
    expect(tileSays({ fresh: failed, shownAt: null, hasValue: false, now })).toEqual({ kind: 'missing', reason: "The tide table didn't load." })
    expect(tileSays({ fresh: failed, shownAt: now - H, hasValue: false, now })).toEqual({ kind: 'missing', reason: "The tide table didn't load." })
  })

  it('answered with data older than 30 min is a failed refresh, never fresh (the 6 h forecast that looked new)', () => {
    expect(partFreshness([t({ dataAt: now - STALE_AFTER_MS - 1 })], now)).toEqual({ state: 'failed', dataAt: now - STALE_AFTER_MS - 1, reason: 'Nothing newer came back.' })
  })

  it('several stores: the oldest data, any failure', () => {
    const f = partFreshness([t({ dataAt: now - 5 * MIN }), t({ dataAt: now - 20 * MIN })], now)
    expect(f).toEqual({ state: 'fresh', dataAt: now - 20 * MIN })
    expect(partFreshness([t({}), t({ failed: 'No station report came back.' })], now).state).toBe('failed')
    expect(partFreshness([null], now)).toEqual({ state: 'fresh', dataAt: null })
  })

  it('the age in words', () => {
    expect(agoWords(29 * MIN)).toBe('29 min ago')
    expect(agoWords(2 * H)).toBe('2 h ago')
  })
})
