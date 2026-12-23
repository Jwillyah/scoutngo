import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearWeatherStore, retryAfterMs, weatherBusy, weatherJson } from './weatherStore.ts'
import { agoWords, ASK_DEADLINE_MS, BACK_ONLINE_GAP_MS, backOnline, resetBackOnline, engineView, lineSays, freshKey, freshnessOf, freshTrack, keepFresh, nudgeFresh, partFreshness, tapNudges, REFRESH_EVERY_MS, requestRefresh, resetFreshness, tileSays, viewOf, type Answer, type Track } from './freshness.ts'

/*
 * BATCH SIMPLE-5, SECTION 0: THE ONE REFRESH ENGINE (src/lib/freshness.ts).
 * Every source on show is asked on open, on return (visibilitychange,
 * pageshow, focus), when the network comes back, every 10 min in front, on a
 * stale tap, and on pull; a failed attempt is retried at 1, 3 and 9 s (or when
 * the service says); a source is failed only once those are spent; no ask can
 * hold a source past ASK_DEADLINE_MS. The causes these hold are in
 * docs/batches/simple5-causes.md, S0.
 */
const H = 3_600_000
const MIN = 60_000
const T0 = Date.UTC(2026, 11, 4, 21, 2)

/** A browser's document and window, enough for the engine: visibility, and the events it listens for. */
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
      win.dispatchEvent(new Event('focus'))
    },
    fire: (name: string) => win.dispatchEvent(new Event(name)),
  }
}

const okNow = async (): Promise<Answer> => ({ ok: true, dataAt: Date.now() })

describe('the one refresh engine', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: T0 })
    resetFreshness()
  })
  afterEach(() => {
    resetFreshness()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('asks on open, every 10 min while open, and on return after 2 h in the background (visibilitychange, pageshow and focus are one return)', async () => {
    const p = page()
    const asked: number[] = []
    const stop = keepFresh('test', 'spot', async (): Promise<Answer> => {
      asked.push(Date.now())
      return { ok: true, dataAt: Date.now() }
    })
    await vi.advanceTimersByTimeAsync(0)
    expect(asked).toEqual([T0])
    await vi.advanceTimersByTimeAsync(2 * REFRESH_EVERY_MS)
    expect(asked.length).toBe(3)
    p.hide()
    const before = asked.length
    await vi.advanceTimersByTimeAsync(2 * H)
    expect(asked.length, 'nothing asked in the background').toBe(before)
    p.show()
    await vi.advanceTimersByTimeAsync(0)
    expect(asked.length).toBe(before + 1)
    expect(freshnessOf([freshKey('test', 'spot')], Date.now()).state).toBe('fresh')
    stop()
  })

  it('a persisted pageshow alone (iOS back-forward cache) is a return', async () => {
    const p = page()
    let n = 0
    const stop = keepFresh('test', 'spot', async () => {
      n += 1
      return { ok: true, dataAt: Date.now() }
    })
    await vi.advanceTimersByTimeAsync(5 * MIN)
    p.fire('pageshow')
    await vi.advanceTimersByTimeAsync(0)
    expect(n).toBe(2)
    stop()
  })

  it('the network coming back (online) asks every source', async () => {
    const p = page()
    let n = 0
    const stop = keepFresh('test', 'spot', async () => {
      n += 1
      return { ok: true, dataAt: Date.now() }
    })
    await vi.advanceTimersByTimeAsync(3_000)
    p.fire('online')
    await vi.advanceTimersByTimeAsync(0)
    expect(n).toBe(2)
    stop()
  })

  it('one ask of a source at a time: a second screen, and a trigger while it is out, do not ask again', async () => {
    page()
    let n = 0
    let answer: (a: Answer) => void = () => {}
    const ask = () => {
      n += 1
      return new Promise<Answer>((r) => (answer = r))
    }
    const a = keepFresh('test', 'spot', ask)
    const b = keepFresh('test', 'spot', ask)
    requestRefresh()
    await vi.advanceTimersByTimeAsync(0)
    expect(n).toBe(1)
    answer({ ok: true, dataAt: Date.now() })
    await vi.advanceTimersByTimeAsync(0)
    requestRefresh()
    expect(n).toBe(2)
    a()
    b()
  })

  it('pull to refresh asks every source on show, the sky sources included (4 Dec 4:24: Sky stayed "3 h ago")', async () => {
    page()
    const asked: string[] = []
    const stops = ['brief-sea', 'brief-fire', 'brief-stations', 'brief-sat', 'sky-obs', 'surf-sea', 'station-obs', 'brief-tides'].map((id) =>
      keepFresh(id, 'x', async () => {
        asked.push(id)
        return { ok: true, dataAt: Date.now() }
      }),
    )
    await vi.advanceTimersByTimeAsync(0)
    asked.length = 0
    requestRefresh()
    await vi.advanceTimersByTimeAsync(0)
    expect(asked.sort()).toEqual(['brief-fire', 'brief-sat', 'brief-sea', 'brief-stations', 'brief-tides', 'sky-obs', 'station-obs', 'surf-sea'])
    for (const s of stops) s()
  })

  it('a failed attempt is retried at 1 s, 3 s and 9 s; refreshing until then, failed after; the next trigger starts again', async () => {
    page()
    const at: number[] = []
    let fail = true
    const stop = keepFresh('test', 'spot', async (): Promise<Answer> => {
      at.push(Date.now() - T0)
      return fail ? { ok: false, reason: 'Could not reach the weather service.' } : { ok: true, dataAt: Date.now() }
    })
    await vi.advanceTimersByTimeAsync(500)
    expect(freshTrack(freshKey('test', 'spot'))?.status).toBe('refreshing')
    await vi.advanceTimersByTimeAsync(30_000)
    expect(at).toEqual([0, 1_000, 4_000, 13_000])
    const t = freshTrack(freshKey('test', 'spot'))
    expect(t?.status).toBe('failed')
    expect(t?.failed).toBe('Could not reach the weather service.')
    fail = false
    requestRefresh()
    await vi.advanceTimersByTimeAsync(0)
    expect(freshTrack(freshKey('test', 'spot'))?.status).toBe('ok')
    stop()
  })

  it("a 429's Retry-After is honoured: no attempt before it", async () => {
    page()
    const at: number[] = []
    const stop = keepFresh('test', 'spot', async (): Promise<Answer> => {
      at.push(Date.now() - T0)
      return at.length === 1 ? { ok: false, reason: 'HTTP 429', retryAfterMs: 20_000 } : { ok: true, dataAt: Date.now() }
    })
    await vi.advanceTimersByTimeAsync(1_000)
    expect(freshTrack(freshKey('test', 'spot'))?.status, 'a wait longer than the back-off is said at once').toBe('failed')
    await vi.advanceTimersByTimeAsync(18_000)
    expect(at).toEqual([0])
    await vi.advanceTimersByTimeAsync(2_000)
    expect(at).toEqual([0, 20_000])
    expect(freshTrack(freshKey('test', 'spot'))?.status).toBe('ok')
    stop()
  })

  it('a stale tap on the home asks inside the weather back-off: nothing reaches the network while it refuses (SIMPLE-8d-2f, 8d-2g)', async () => {
    page()
    await clearWeatherStore()
    let sent = 0
    vi.stubGlobal('fetch', async () => {
      sent += 1
      return new Response('{"reason":"Daily API request limit exceeded."}', { status: 429 })
    })
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=1&longitude=2&hourly=x'
    const stop = keepFresh('test', 'spot', async () => {
      const got = await weatherJson(url, { maxAgeMs: 0 })
      return got.ok ? { ok: true, dataAt: got.fetchedAt } : { ok: false, reason: got.reason }
    })
    await vi.advanceTimersByTimeAsync(20_000)
    expect(weatherBusy(), 'refused: backing off').not.toBeNull()
    const before = sent
    expect(before).toBeGreaterThan(0)
    /* Nine hours of nothing shown: the tap finds the home stale and asks again. */
    vi.setSystemTime(Date.now() + 11 * MIN)
    expect(nudgeFresh()).toBe(true)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(weatherBusy(), 'the tap did not forgive the back-off').not.toBeNull()
    expect(sent - before, 'requests sent by the tap during the back-off').toBe(0)
    stop()
    await clearWeatherStore()
  })

  /*
   * SIMPLE-8d-2g, Section 1: only the explicit actions (Retry, pull) lift the back-off, and they lift it FIRST.
   * Two weather sources as the home has them (src/lib/useBriefing.ts FRESH: wait for the answer, reuse under 30 min),
   * each holding a copy 2 h old, then refused with Open-Meteo answering 429 (the refresh audit's "failed" case).
   */
  const SKY = 'https://api.open-meteo.com/v1/forecast?latitude=1&longitude=2&hourly=cloud_cover'
  const SEA = 'https://marine-api.open-meteo.com/v1/marine?latitude=1&longitude=2&hourly=wave_height'
  async function refusedHome(): Promise<{ sent: string[]; open: () => void; stop: () => void }> {
    const p = page()
    await clearWeatherStore()
    const state = { refuse: false }
    const sent: string[] = []
    vi.stubGlobal('fetch', async (u: string | URL) => {
      const href = String(u)
      sent.push(href.includes('marine') ? 'sea' : 'sky')
      return state.refuse ? new Response('{"reason":"Too many concurrent requests"}', { status: 429 }) : new Response('{"ok":1}', { status: 200 })
    })
    const ask = (url: string) => async (): Promise<Answer> => {
      const got = await weatherJson(url, { maxAgeMs: 30 * MIN, wait: true })
      if (!got.ok) return { ok: false, reason: got.reason }
      return got.stale === true ? { ok: false, reason: 'stale', dataAt: got.fetchedAt } : { ok: true, dataAt: got.fetchedAt }
    }
    const stops = [keepFresh('sky', 'spot', ask(SKY), { weather: true }), keepFresh('sea', 'spot', ask(SEA), { weather: true })]
    await vi.advanceTimersByTimeAsync(1_000)
    expect(engineView().state, 'the home answered').toBe('ok')
    /* Two hours on, Open-Meteo refusing: the return is refused and the store backs off. */
    vi.setSystemTime(Date.now() + 2 * H)
    state.refuse = true
    p.show()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(weatherBusy(), 'refused: backing off').not.toBeNull()
    expect(engineView().state, "the line says Couldn't refresh").toBe('failed')
    return { sent, open: () => (state.refuse = false), stop: () => stops.forEach((s) => s()) }
  }

  it('Retry during the back-off lifts it first, then sends exactly one fresh request per source, and the home is fresh (SIMPLE-8d-2g)', async () => {
    const home = await refusedHome()
    home.open()
    const before = home.sent.length
    requestRefresh()
    expect(weatherBusy(), 'Retry lifted the back-off at once').toBeNull()
    await vi.advanceTimersByTimeAsync(2_000)
    expect(home.sent.slice(before).sort(), 'one request per source').toEqual(['sea', 'sky'])
    expect(engineView().state).toBe('ok')
    expect(engineView().oldestAt).toBeGreaterThan(Date.now() - 5_000)
    home.stop()
    await clearWeatherStore()
  })

  it('back online clears the back-off once, debounced 30 s: a flapping connection asks once (SIMPLE-8d-2h step 1)', async () => {
    resetBackOnline()
    const home = await refusedHome()
    home.open()
    const before = home.sent.length
    expect(BACK_ONLINE_GAP_MS).toBe(30_000)
    expect(backOnline()).toBe(true)
    expect(weatherBusy(), 'back online lifted the back-off').toBeNull()
    await vi.advanceTimersByTimeAsync(2_000)
    const once = home.sent.length
    expect(home.sent.slice(before).sort()).toEqual(['sea', 'sky'])
    /* Off and on again inside 30 s: nothing more. */
    expect(backOnline()).toBe(false)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(backOnline()).toBe(false)
    expect(home.sent.length).toBe(once)
    /* After 30 s it is a return again. */
    await vi.advanceTimersByTimeAsync(10_000)
    expect(backOnline()).toBe(true)
    home.stop()
    await clearWeatherStore()
  })

  it('a stale passive tap during the back-off sends nothing, and leaves the back-off on (SIMPLE-8d-2g)', async () => {
    const home = await refusedHome()
    const before = home.sent.length
    expect(nudgeFresh(), 'the home is stale: the tap asks').toBe(true)
    await vi.advanceTimersByTimeAsync(5_000)
    expect(weatherBusy(), 'the tap did not lift the back-off').not.toBeNull()
    expect(home.sent.length - before, 'requests sent by the tap').toBe(0)
    home.stop()
    await clearWeatherStore()
  })

  it('a Retry tap that the home also sees as a stale tap (the capture first) still ends fresh, one request per source (SIMPLE-8d-2g)', async () => {
    const home = await refusedHome()
    home.open()
    const before = home.sent.length
    /* The home's onClickCapture runs first (src/components/TileHome.tsx); a real tap drains the microtasks before the button's onClick. */
    nudgeFresh()
    for (let i = 0; i < 20; i += 1) await Promise.resolve()
    requestRefresh()
    await vi.advanceTimersByTimeAsync(2_000)
    expect(home.sent.slice(before).sort(), 'one request per source').toEqual(['sea', 'sky'])
    expect(engineView().state, 'Retry ended fresh').toBe('ok')
    /* And with no pause between the two (a synthetic click). */
    vi.setSystemTime(Date.now() + 2 * H)
    const again = home.sent.length
    nudgeFresh()
    requestRefresh()
    await vi.advanceTimersByTimeAsync(2_000)
    expect(home.sent.slice(again).sort()).toEqual(['sea', 'sky'])
    expect(engineView().state).toBe('ok')
    home.stop()
    await clearWeatherStore()
  })

  it('a tap on Retry is not also a passive tap: the home leaves the explicit control alone (SIMPLE-8d-2g, the cause)', async () => {
    const home = await refusedHome()
    home.open()
    const before = home.sent.length
    const on = (explicit: boolean) => ({ closest: (sel: string) => (explicit && sel === '[data-explicit-refresh]' ? {} : null) }) as unknown as EventTarget
    /*
     * The cause, printed 23 Dec in the refresh audit: the home's capture nudged first, the line redrew to
     * "refreshing", and the Retry button was gone before its onClick: forgiveBusy never ran, every weather
     * ask found the back-off on. A tap on Retry now starts nothing passive, so nothing redraws under it.
     */
    expect(tapNudges(on(true)), 'a tap on Retry: no passive nudge').toBe(false)
    expect(engineView().state, 'nothing redrew under the button').toBe('failed')
    expect(home.sent.length).toBe(before)
    requestRefresh()
    await vi.advanceTimersByTimeAsync(2_000)
    expect(home.sent.slice(before).sort()).toEqual(['sea', 'sky'])
    expect(engineView().state).toBe('ok')
    /* A tap anywhere else on a stale home is the passive nudge. */
    vi.setSystemTime(Date.now() + 2 * H)
    expect(tapNudges(on(false))).toBe(true)
    expect(tapNudges(null), 'asking already: once').toBe(false)
    home.stop()
    await clearWeatherStore()
  })

  it('pull and Retry get one attempt past the weather back-off, and fresh answers (a person asked)', async () => {
    page()
    await clearWeatherStore()
    let status = 429
    vi.stubGlobal('fetch', async () => new Response(status === 429 ? '{"reason":"Too many"}' : '{"ok":1}', { status }))
    await weatherJson('https://api.open-meteo.com/v1/forecast?latitude=1&longitude=2&hourly=x', { maxAgeMs: 0 })
    expect(weatherBusy(), 'refused: backing off').not.toBeNull()
    status = 200
    requestRefresh()
    expect(weatherBusy()).toBeNull()
    const got = await weatherJson('https://api.open-meteo.com/v1/forecast?latitude=1&longitude=2&hourly=x', { maxAgeMs: 0 })
    expect(got.ok && !got.stale).toBe(true)
    /* 15 min on, a pull asks the network, though a 30 min old answer would otherwise be reused (Sky stayed "3 h ago" through a pull). */
    vi.setSystemTime(Date.now() + 15 * MIN)
    const again = await weatherJson('https://api.open-meteo.com/v1/forecast?latitude=1&longitude=2&hourly=x', { maxAgeMs: 30 * MIN })
    expect(again.ok && again.kept).toBe(true)
    requestRefresh()
    const pulled = await weatherJson('https://api.open-meteo.com/v1/forecast?latitude=1&longitude=2&hourly=x', { maxAgeMs: 30 * MIN, wait: true })
    expect(pulled.ok && !pulled.kept).toBe(true)
    await clearWeatherStore()
  })

  it('an ask that never settles is a failed attempt at 30 s and asked again; it never holds the source (S0 cause 7)', async () => {
    page()
    let n = 0
    const stop = keepFresh('test', 'spot', () => {
      n += 1
      return n === 1 ? new Promise<Answer>(() => {}) : okNow()
    })
    await vi.advanceTimersByTimeAsync(ASK_DEADLINE_MS - 1)
    expect(freshTrack(freshKey('test', 'spot'))?.asking).toBe(true)
    await vi.advanceTimersByTimeAsync(1_000 + 2)
    expect(n).toBe(2)
    expect(freshTrack(freshKey('test', 'spot'))?.status).toBe('ok')
    stop()
  })

  it('a slow answer (15 s) is loading, never failed, while it is out (S0 cause 2)', async () => {
    page()
    const stop = keepFresh('test', 'spot', () => new Promise<Answer>((r) => setTimeout(() => r({ ok: true, dataAt: Date.now() }), 15_000)))
    await vi.advanceTimersByTimeAsync(11_000)
    expect(freshnessOf([freshKey('test', 'spot')], Date.now()).state).toBe('loading')
    expect(engineView().state).toBe('refreshing')
    await vi.advanceTimersByTimeAsync(5_000)
    expect(freshnessOf([freshKey('test', 'spot')], Date.now()).state).toBe('fresh')
    expect(engineView().state).toBe('ok')
    stop()
  })

  it('an answer that is only the old copy (older than 30 min) is retried, not taken as fresh (S0 cause 3)', async () => {
    page()
    let n = 0
    const stop = keepFresh('test', 'spot', async (): Promise<Answer> => {
      n += 1
      return { ok: true, dataAt: n < 3 ? T0 - 2 * H : Date.now() }
    })
    await vi.advanceTimersByTimeAsync(5_000)
    expect(n).toBe(3)
    expect(freshTrack(freshKey('test', 'spot'))?.status).toBe('ok')
    stop()
  })

  it('a steady source (tide predictions) holding a table is never said failed (S0 cause 3)', async () => {
    page()
    let n = 0
    const stop = keepFresh(
      'brief-tides',
      'x',
      async (): Promise<Answer> => {
        n += 1
        return n === 1 ? { ok: true, dataAt: T0 - 5 * H } : { ok: false, reason: "The tide table didn't load." }
      },
      { steady: true },
    )
    await vi.advanceTimersByTimeAsync(0)
    expect(freshTrack(freshKey('brief-tides', 'x'))?.status, 'a 5 h old table is fine').toBe('ok')
    requestRefresh()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(freshTrack(freshKey('brief-tides', 'x'))?.status).toBe('failed')
    expect(freshnessOf([freshKey('brief-tides', 'x')], Date.now()).state).not.toBe('failed')
    expect(engineView().state).toBe('ok')
    stop()
  })

  it('a tap on the home asks again only when what it shows is over 10 min old', async () => {
    page()
    let n = 0
    const stop = keepFresh('test', 'spot', async () => {
      n += 1
      return { ok: true, dataAt: Date.now() }
    })
    await vi.advanceTimersByTimeAsync(5 * MIN)
    expect(nudgeFresh()).toBe(false)
    expect(n).toBe(1)
    /* The 10-minute tick stopped (a phone asleep with the page shown): a tap past 10 min asks. */
    vi.setSystemTime(Date.now() + 11 * MIN)
    expect(nudgeFresh()).toBe(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(n).toBe(2)
    stop()
  })
})

describe('what the screen says', () => {
  const now = T0
  const t = (over: Partial<Track>): Track => ({ askedAt: now - MIN, dataAt: now - MIN, asking: false, failed: null, status: 'ok', steady: false, ...over })

  it('a part over a source with no data yet is not stamped now: dataAt is the oldest that has one (4 Dec 5:01 "1 min ago · couldn\'t refresh", S0 cause 4)', () => {
    expect(partFreshness([t({ dataAt: now - 3 * H }), t({ dataAt: null, status: 'refreshing' })], now)).toEqual({ state: 'loading', dataAt: now - 3 * H })
  })

  it('failed only once a source spent its retries; refreshing is loading', () => {
    expect(partFreshness([t({ status: 'refreshing', failed: 'x' })], now).state).toBe('loading')
    expect(partFreshness([t({ status: 'failed', failed: 'Could not reach the weather service.' })], now)).toEqual({ state: 'failed', dataAt: now - MIN, reason: 'Could not reach the weather service.' })
  })

  it('a tile says nothing while it has a value; "Didn\'t load" only with none', () => {
    const failed = partFreshness([t({ status: 'failed', failed: "The tide table didn't load.", dataAt: null })], now)
    expect(tileSays({ fresh: failed, hasValue: true })).toBeNull()
    expect(tileSays({ fresh: failed, hasValue: false })).toEqual({ kind: 'missing', reason: "The tide table didn't load." })
  })

  it('the one line: failed with the oldest failed source\'s time; refreshing; ok', () => {
    expect(viewOf([t({ status: 'failed', failed: 'HTTP 429', dataAt: now - 2 * H }), t({ status: 'failed', failed: 'HTTP 429', dataAt: now - H }), t({})])).toEqual({ state: 'failed', shownAt: now - 2 * H, reasons: ['HTTP 429'], oldestAt: now - 2 * H })
    expect(viewOf([t({ status: 'refreshing' }), t({})]).state).toBe('refreshing')
    expect(viewOf([t({}), t({ steady: true, status: 'failed', failed: 'x' })]).state).toBe('ok')
  })

  it('the one line in words: failed with a time, offline with the saved time, nothing while fresh', () => {
    const clock = (d: Date) => d.toISOString().slice(11, 16)
    expect(lineSays({ state: 'failed', shownAt: Date.parse('2026-12-04T21:02:00Z'), reasons: [] }, true, clock)).toEqual({ kind: 'failed', words: "Couldn't refresh · showing 21:02" })
    expect(lineSays({ state: 'failed', shownAt: null, reasons: [] }, true, clock)).toEqual({ kind: 'failed', words: "Couldn't refresh" })
    expect(lineSays({ state: 'ok', shownAt: Date.parse('2026-12-04T21:02:00Z'), reasons: [] }, false, clock)).toEqual({ kind: 'offline', words: 'Offline · forecast from 21:02 · may have changed' })
    expect(lineSays({ state: 'refreshing', shownAt: null, reasons: [] }, true, clock)).toEqual({ kind: 'refreshing' })
    expect(lineSays({ state: 'ok', shownAt: null, reasons: [] }, true, clock)).toEqual({ kind: 'none' })
  })

  it('Retry-After in seconds or as a date; nothing when absent', () => {
    expect(retryAfterMs('30', 0)).toBe(30_000)
    expect(retryAfterMs('Fri, 04 Dec 2026 21:03:00 GMT', Date.parse('2026-12-04T21:02:00Z'))).toBe(60_000)
    expect(retryAfterMs(null)).toBeNull()
    expect(retryAfterMs('soon')).toBeNull()
  })

  it('the age in words (the saved snapshot)', () => {
    expect(agoWords(29 * MIN)).toBe('29 min ago')
    expect(agoWords(2 * H)).toBe('2 h ago')
  })
})
