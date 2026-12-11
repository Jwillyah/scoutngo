import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RefreshLine } from './RefreshLine.tsx'
import { CANT_REACH_WORDS, cantReachSays, keepFresh, NO_ANSWER_RUN, resetFreshness, type Answer, type LineSays } from '../lib/freshness.ts'
import { clearNet, noteNet } from '../lib/netLog.ts'

/*
 * SIMPLE-8c, P0 (b): THE INSTALLED APP THAT CANNOT REACH THE INTERNET. 10 Dec
 * on LTE and 5G every request from the Home Screen app failed while a Firefox
 * tab on the same phone worked: Settings › Cellular › Safari was off (11 Dec
 * 8:32), and Home Screen apps obey Safari's switch. The phone said it was
 * online, so the app never said Offline; it said "Couldn't refresh", which
 * points nowhere. In the installed app, phone online, the last requests
 * unanswered: one line that says where to look, and Retry. In a tab: as
 * before.
 */
describe('which words, pure', () => {
  const failed: LineSays = { kind: 'failed', words: "Couldn't refresh · showing 8:53 AM" }
  it('installed, phone online, the last requests unanswered: the Safari words', () => {
    expect(cantReachSays(failed, true, true, NO_ANSWER_RUN)).toEqual({ kind: 'failed', words: CANT_REACH_WORDS })
    expect(CANT_REACH_WORDS).toBe("Can't reach the internet from the app. Check Settings › Cellular › Safari is on.")
  })
  it('a browser tab, the phone offline, an answer among the last requests, or nothing failed: the words as they were', () => {
    expect(cantReachSays(failed, false, true, 9)).toBe(failed)
    expect(cantReachSays(failed, true, false, 9)).toBe(failed)
    expect(cantReachSays(failed, true, true, NO_ANSWER_RUN - 1)).toBe(failed)
    const offline: LineSays = { kind: 'offline', words: 'Offline' }
    expect(cantReachSays(offline, true, true, 9)).toBe(offline)
    expect(cantReachSays({ kind: 'refreshing' }, true, true, 9)).toEqual({ kind: 'refreshing' })
  })
})

describe('the drawn line', () => {
  const AT = Date.UTC(2026, 11, 11, 13, 40)
  beforeEach(async () => {
    vi.useFakeTimers({ now: AT })
    resetFreshness()
    clearNet()
    vi.stubGlobal('navigator', { onLine: true })
    /* Every source fails, as on 10 Dec: the engine spends its retries and the line comes up. */
    let n = 0
    keepFresh('p0', 'spot', async (): Promise<Answer> => {
      n += 1
      if (n === 1) return { ok: true, dataAt: Date.now() }
      throw new Error('Load failed')
    })
    await vi.advanceTimersByTimeAsync(0)
    vi.advanceTimersByTime(31 * 60_000)
    await vi.advanceTimersByTimeAsync(20_000)
    for (const host of ['this app', 'this app', 'api.tidesandcurrents.noaa.gov']) noteNet({ at: Date.now(), host, path: '/', status: 'TypeError', ms: 40, kind: 'network', sw: 'net' })
  })
  afterEach(() => {
    /* The stubbed window first: the engine's clean-up must not reach for its listeners. */
    vi.unstubAllGlobals()
    resetFreshness()
    clearNet()
    vi.useRealTimers()
  })
  const draw = () => renderToStaticMarkup(<RefreshLine online timeZone="America/New_York" now={new Date()} />)

  it('installed (from the Home Screen): the Safari words and Retry', () => {
    vi.stubGlobal('window', { navigator: { standalone: true } })
    const html = draw()
    expect(html).toContain('data-cant-reach')
    expect(html).toContain('Can&#x27;t reach the internet from the app. Check Settings › Cellular › Safari is on.')
    expect(html).toMatch(/>Retry</)
    expect(html).not.toContain('Couldn&#x27;t refresh')
  })

  it('a browser tab: the existing words, unchanged', () => {
    vi.stubGlobal('window', { navigator: { standalone: false }, matchMedia: () => ({ matches: false }) })
    const html = draw()
    expect(html).not.toContain('data-cant-reach')
    expect(html).toContain('Couldn&#x27;t refresh · showing')
    expect(html).toMatch(/>Retry</)
  })

  it('installed, but an answer came back since: the existing words', () => {
    vi.stubGlobal('window', { navigator: { standalone: true } })
    noteNet({ at: Date.now(), host: 'this app', path: '/', status: 400, ms: 40, kind: 'http', sw: 'net' })
    expect(draw()).not.toContain('data-cant-reach')
  })
})
