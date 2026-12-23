import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { RefreshLine } from './RefreshLine.tsx'
import { HOME_PULL_REFRESHING_PILL } from '../config/flags.ts'
import { createConnectivity, offlineForSure, OFFLINE_SPAN_MS, PROBE_REDIRECT, type ConnectivityDeps } from '../lib/connectivity.ts'
import { keepFresh, lineSays, resetFreshness, type Answer, type EngineView } from '../lib/freshness.ts'

/*
 * ADDENDUM 5, F1: "OFFLINE" WHILE ON WI-FI (6 Dec, 8:59 AM). The home said
 * "Offline · forecast from 8:53 AM · may have changed" over working Wi-Fi,
 * with the pull's "Refreshing" pill at the same time. The cause, in
 * docs/batches/simple5-causes.md (F1): the app's own check (GET /api/forecast)
 * failing three times was offline on its own, navigator.onLine never asked;
 * and from an old address (scoutngo.vercel.app, which 308s to scoutngo.com
 * since 6 Dec) that check followed the redirect to another origin and was
 * refused as a dead network is.
 *
 * Now: offline only when the phone says so AND the check fails; a refresh
 * that fails with the phone online is "Couldn't refresh · showing 8:53 AM ·
 * Retry"; one state at a time; the "Refreshing" pill is behind a flag.
 */

/** The connectivity check over a fake network, its clock driven by hand. */
function harness(net: { origin: 'up' | 'down' | 'redirect'; device: boolean }) {
  let t = 0
  let timers: { at: number; fn: () => void; id: number }[] = []
  let next = 1
  const inits: RequestInit[] = []
  const deps: ConnectivityDeps = {
    now: () => t,
    setTimeout: (fn, ms) => {
      const id = next++
      timers.push({ at: t + ms, fn, id })
      return id
    },
    clearTimeout: (id) => {
      timers = timers.filter((x) => x.id !== id)
    },
    deviceOnline: () => net.device,
    fetch: (_url, init) => {
      inits.push(init)
      if (net.origin === 'up') return Promise.resolve(new Response('{}', { status: 400 }))
      if (net.origin === 'down') return Promise.reject(new TypeError('Load failed'))
      /*
       * The old address: a 308 to https://scoutngo.com/api/forecast. Followed, it crosses origins to an
       * answer with no Access-Control-Allow-Origin and the fetch rejects as WebKit does ("Load failed");
       * not followed, the browser resolves an opaque redirect (status 0).
       */
      if (init.redirect === 'manual') return Promise.resolve(Response.error())
      return Promise.reject(new TypeError('Load failed'))
    },
  }
  const advance = async (ms: number) => {
    const end = t + ms
    for (;;) {
      await new Promise((r) => setTimeout(r, 0))
      timers.sort((a, b) => a.at - b.at)
      const due = timers[0]
      if (due === undefined || due.at > end) break
      timers = timers.slice(1)
      t = due.at
      due.fn()
    }
    t = end
    await new Promise((r) => setTimeout(r, 0))
  }
  const c = createConnectivity(deps)
  /** What the home says: the one line's words from the engine's view and the F1 rule. */
  const homeSays = (view: EngineView) => lineSays(view, !offlineForSure(!c.isOnline(), net.device), clock)
  return { c, inits, advance, homeSays }
}

const AT_853 = Date.UTC(2026, 11, 6, 13, 53)
const clock = (d: Date) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })
const failedView: EngineView = { state: 'failed', shownAt: AT_853, reasons: ['Load failed'] }
const okView: EngineView = { state: 'ok', shownAt: AT_853, reasons: [] }

describe('F1: what makes the home say Offline', () => {
  it('offline for sure only when the phone says offline AND the check failed', () => {
    expect(offlineForSure(true, false)).toBe(true)
    expect(offlineForSure(true, true)).toBe(false)
    expect(offlineForSure(false, false)).toBe(false)
    expect(offlineForSure(false, true)).toBe(false)
  })

  it('the 8:59 case: on Wi-Fi with the check failing three times, the home does not say Offline', async () => {
    const h = harness({ origin: 'down', device: true })
    h.c.report(false)
    await h.advance(OFFLINE_SPAN_MS)
    /* The check's own answer, as before: failed. Before F1 this alone was the home's "Offline". */
    expect(h.c.isOnline()).toBe(false)
    console.log(`F1 evidence: check failed x3, navigator.onLine true -> check says online=${h.c.isOnline()}, home says ${JSON.stringify(h.homeSays(okView))}`)
    expect(h.homeSays(okView)).toEqual({ kind: 'none' })
  })

  it('online and a refresh failed: "Couldn\'t refresh · showing 8:53 AM", never Offline', async () => {
    const h = harness({ origin: 'down', device: true })
    h.c.report(false)
    await h.advance(OFFLINE_SPAN_MS)
    expect(h.homeSays(failedView)).toEqual({ kind: 'failed', words: "Couldn't refresh · showing 8:53 AM" })
  })

  it('the phone offline and the check failing: Offline, with the saved forecast\'s time', async () => {
    const h = harness({ origin: 'down', device: false })
    h.c.report(false)
    await h.advance(OFFLINE_SPAN_MS)
    expect(h.homeSays(failedView)).toEqual({ kind: 'offline', words: 'Offline · forecast from 8:53 AM · may have changed' })
  })

  it('navigator.onLine false but the check answers: not offline', async () => {
    const h = harness({ origin: 'up', device: false })
    h.c.check()
    await h.advance(OFFLINE_SPAN_MS)
    expect(h.c.isOnline()).toBe(true)
    expect(h.homeSays(okView)).toEqual({ kind: 'none' })
    expect(h.homeSays(failedView).kind).toBe('failed')
  })

  it('the old address: a 308 to another origin is an answer, so the check stays online', async () => {
    expect(PROBE_REDIRECT).toBe('manual')
    const h = harness({ origin: 'redirect', device: true })
    h.c.report(false)
    await h.advance(2 * OFFLINE_SPAN_MS)
    expect(h.inits.every((i) => i.redirect === 'manual')).toBe(true)
    expect(h.c.isOnline()).toBe(true)
  })

  it('the same redirect followed (the code before F1) fails the check: the cause, printed', async () => {
    const before: ConnectivityDeps['fetch'] = (_u, init) => (init.redirect === 'manual' ? Promise.resolve(Response.error()) : Promise.reject(new TypeError('Load failed')))
    let refused = 0
    await before('/api/forecast', { method: 'GET', cache: 'no-store' }).catch(() => (refused += 1))
    await before('/api/forecast', { method: 'GET', cache: 'no-store', redirect: PROBE_REDIRECT }).then((r) => console.log(`F1 evidence: not followed, the 308 resolves (type ${r.type}, status ${r.status})`))
    expect(refused).toBe(1)
  })

  it('never two states: every view, online or not, says one thing at most', () => {
    const views: EngineView[] = [okView, failedView, { state: 'refreshing', shownAt: AT_853, reasons: [] }, { state: 'failed', shownAt: null, reasons: [] }]
    for (const v of views) {
      for (const online of [true, false]) {
        const s = lineSays(v, online, clock)
        if (!online) expect(s.kind).toBe('offline')
        else expect(s.kind).not.toBe('offline')
        if (s.kind === 'offline') expect('words' in s && /Couldn't|Retry/.test(s.words)).toBe(false)
      }
    }
  })
})

describe('F1: the drawn line, one state at a time', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: AT_853 + 6 * 60_000 })
    resetFreshness()
  })
  afterEach(() => {
    resetFreshness()
    vi.useRealTimers()
  })

  const draw = (online: boolean) => {
    const html = renderToStaticMarkup(<RefreshLine online={online} timeZone="America/New_York" now={new Date()} />)
    return {
      html,
      lines: (html.match(/data-refresh-line=/g) ?? []).length,
      refreshing: /data-refreshing/.test(html),
      retry: />Retry</.test(html),
    }
  }

  it('a refresh that spent its retries, online: one "Couldn\'t refresh" line with Retry, no progress line, no Offline', async () => {
    let n = 0
    keepFresh('f1', 'spot', async (): Promise<Answer> => {
      n += 1
      if (n === 1) return { ok: true, dataAt: Date.now() }
      throw new Error('Load failed')
    })
    await vi.advanceTimersByTimeAsync(0)
    vi.advanceTimersByTime(31 * 60_000)
    await vi.advanceTimersByTimeAsync(20_000)
    const d = draw(true)
    expect(d.lines).toBe(1)
    expect(d.html).toContain('data-refresh-line="failed"')
    expect(d.html).toContain("Couldn&#x27;t refresh · showing 8:59 AM")
    expect(d.retry).toBe(true)
    /* SIMPLE-8d-2g, Section 1: Retry is marked the explicit action, so the home's passive tap (src/lib/freshness.ts tapNudges) leaves it alone. */
    expect(d.html).toMatch(/<button[^>]*class="homep__retry"[^>]*data-explicit-refresh=""[^>]*>Retry</)
    expect(d.refreshing).toBe(false)
    expect(d.html).not.toContain('Offline')
  })

  it('offline for sure: one Offline line, no Retry, no progress line, even while a source is out', async () => {
    keepFresh('f1', 'spot', () => new Promise<Answer>(() => {}))
    await vi.advanceTimersByTimeAsync(0)
    const d = draw(false)
    expect(d.lines).toBe(1)
    expect(d.html).toContain('data-refresh-line="offline"')
    expect(d.retry).toBe(false)
    expect(d.refreshing).toBe(false)
  })

  it('refreshing, online: only the thin line, no words', async () => {
    keepFresh('f1', 'spot', () => new Promise<Answer>(() => {}))
    await vi.advanceTimersByTimeAsync(0)
    const d = draw(true)
    expect(d.lines).toBe(0)
    expect(d.refreshing).toBe(true)
  })
})

describe('F1 + E5: one refresh indicator, and a quiet one', () => {
  let home = ''
  let css = ''
  beforeAll(async () => {
    const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (p: string, e: string) => string }
    home = fs.readFileSync('src/components/TileHome.tsx', 'utf8')
    css = fs.readFileSync('src/styles/home-tiles.css', 'utf8')
  })
  it('the home reads the F1 rule, not the check alone', () => {
    expect(home).toMatch(/const online = useHomeOnline\(\)/)
    expect(home).not.toMatch(/useOnline\(\)/)
  })
  it('the "Refreshing" pill is behind its flag, and the flag is off', () => {
    expect(HOME_PULL_REFRESHING_PILL).toBe(false)
    expect(home).toMatch(/if \(HOME_PULL_REFRESHING_PILL\) setState\('refreshing'\)/)
  })
  it('E5: the line is 2 px, comes up only after 400 ms, fades out, and holds still under reduced motion', () => {
    const base = css.match(/\.homep__progress \{[^}]*\}/)?.[0] ?? ''
    const on = css.match(/\.homep__progress\[data-refreshing\] \{[^}]*\}/)?.[0] ?? ''
    expect(base).toMatch(/height: 2px/)
    expect(base).toMatch(/transition: opacity \d+ms/)
    expect(on).toMatch(/transition: opacity \d+ms [a-z-]+ 400ms/)
    const reduce = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)', css.indexOf('.homep__progress')))
    expect(reduce.slice(0, 600)).toMatch(/\.homep__progress\[data-refreshing\] \{[^}]*animation: none;[^}]*transition: opacity 0s linear 400ms/)
  })
})
