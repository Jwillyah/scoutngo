import { afterEach, describe, expect, it, vi } from 'vitest'
import { routeOf, SHELL_PUBLIC } from '../src/sw/shellRoutes.ts'
import { clearNet, COPY_N, SW_PUBLIC, netCopyText, netEntries, netKind, netRow, noAnswerRun, noteNet, swPart, watchNet, type NetEntry } from '../src/lib/netLog.ts'

/*
 * SIMPLE-8c, P0 (a): THE ON-PHONE NETWORK LOG. 10 Dec on LTE and 5G every
 * network call from the Home Screen app failed and nothing on the phone said
 * how; the cause (11 Dec 8:32) was Settings › Cellular › Safari switched off.
 * Every request now records its host, status, the failure's kind (timeout,
 * abort, offline, network, http), how long it took, and whether the service
 * worker answered. Settings › Debug shows the last 50 with Copy. Hosts and
 * timings only: no path, no query, no coordinate.
 */
const ORIGIN = 'https://scoutngo.com'

describe('the kind of each request', () => {
  it('an answer is ok or http; no answer is timeout, abort, offline or network', () => {
    expect(netKind(200, true)).toBe('ok')
    expect(netKind(0, true)).toBe('ok')
    expect(netKind(429, true)).toBe('http')
    expect(netKind(503, false)).toBe('http')
    expect(netKind('TimeoutError', true)).toBe('timeout')
    expect(netKind('AbortError', true)).toBe('abort')
    expect(netKind('TypeError', false)).toBe('offline')
    expect(netKind('TypeError', true)).toBe('network')
  })

  it('the service worker answers the app\'s own files and passes every network call through (src/sw/shellRoutes.ts)', () => {
    expect(swPart('/assets/index-abc.js', ORIGIN, true)).toBe('sw')
    for (const u of ['/api/forecast?latitude=36.85', 'https://api.open-meteo.com/v1/forecast', 'https://api.weather.gov/points/36.84,-75.97', 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter', 'https://tilecache.rainviewer.com/v2/radar/1/256/7/36/50/2/1_1.png']) {
      expect(swPart(u, ORIGIN, true)).toBe('net')
    }
    expect(swPart('/api/forecast', ORIGIN, false)).toBe('none')
  })

  it('says what the worker\'s own rule (routeOf) says, for every kind of request the page makes', () => {
    expect([...SW_PUBLIC].sort()).toEqual([...SHELL_PUBLIC].sort())
    const urls = [...SHELL_PUBLIC, '/assets/a.js', '/assets/b.css', '/', '/sw.js', '/icons/icon-512.png', '/home/other.webp', '/skill/x.json', '/api/forecast', '/api/home?x=1', 'https://api.open-meteo.com/v1/forecast', 'https://api.weather.gov/alerts']
    for (const u of urls) {
      for (const method of ['GET', 'POST']) {
        const want = routeOf({ url: new URL(u, ORIGIN).href, method, mode: 'cors' }, ORIGIN) === 'pass' ? 'net' : 'sw'
        expect(`${method} ${u} ${swPart(u, ORIGIN, true, method)}`).toBe(`${method} ${u} ${want}`)
      }
    }
  })
})

describe('no answer in a row (the installed app\'s "Can\'t reach" line reads it)', () => {
  const e = (status: number | string, kind?: NetEntry['kind']): NetEntry => ({ at: 0, host: 'h', path: '/', status, ms: 1, ...(kind === undefined ? {} : { kind }) })
  it('counts network failures and timeouts from the newest back; any answer ends it; an abort is skipped', () => {
    expect(noAnswerRun([])).toBe(0)
    expect(noAnswerRun([e(200), e('TypeError'), e('TimeoutError'), e('TypeError')])).toBe(3)
    expect(noAnswerRun([e('TypeError'), e('TypeError'), e(400)])).toBe(0)
    expect(noAnswerRun([e(200), e('TypeError'), e('AbortError'), e('TypeError')])).toBe(2)
    /* The phone said offline: that is the Offline line's, not this one's. */
    expect(noAnswerRun([e('TypeError', 'offline'), e('TypeError', 'offline')])).toBe(0)
  })
})

describe('the rows and the copy', () => {
  afterEach(() => {
    clearNet()
    vi.unstubAllGlobals()
  })

  it('the last 50, newest first: ago, host, status, kind, ms, who answered; never a path, a query or a coordinate', () => {
    expect(COPY_N).toBe(50)
    const now = Date.parse('2026-12-11T13:00:00Z')
    for (let i = 0; i < 60; i += 1) noteNet({ at: now - (60 - i) * 1000, host: 'api.open-meteo.com', path: `/points/#,#`, status: i === 59 ? 'TypeError' : 200, ms: 100 + i, kind: i === 59 ? 'network' : 'ok', sw: 'net' })
    const lines = netCopyText(now, 'device online · app online · sw on').split('\n')
    expect(lines).toHaveLength(1 + 50)
    expect(lines[1]).toBe('1s ago · api.open-meteo.com · TypeError · network · 159 ms · network')
    expect(lines[2]).toBe('2s ago · api.open-meteo.com · 200 · 158 ms · network')
    expect(lines.join('\n')).not.toMatch(/points|#|latitude|\d+\.\d{2,}/)
    expect(netRow({ at: now, host: 'this app', path: '/', status: 'TimeoutError', ms: 8000, kind: 'timeout', sw: 'none' }, now)).toBe('0s ago · this app · TimeoutError · timeout · 8000 ms · no worker')
  })

  it('written by the one fetch wrapper with its kind and whether the worker answered; the query never kept', async () => {
    const answers: Record<string, () => Promise<Response>> = {
      'https://api.open-meteo.com/v1/forecast?latitude=36.85&longitude=-76.29': async () => {
        throw new TypeError('Load failed')
      },
      '/api/forecast?latitude=36.85': async () => new Response('', { status: 400 }),
      '/assets/index-abc.js': async () => new Response('', { status: 200 }),
      'https://api.weather.gov/points/36.84,-75.97': async () => {
        throw new DOMException('timed out', 'TimeoutError')
      },
    }
    const win = Object.assign(new EventTarget(), { fetch: (u: string) => answers[u](), location: { origin: ORIGIN } })
    vi.stubGlobal('window', win)
    vi.stubGlobal('location', win.location)
    vi.stubGlobal('navigator', { onLine: true, serviceWorker: { controller: {} } })
    vi.stubGlobal('performance', { now: () => 0 })
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })
    watchNet()
    for (const u of Object.keys(answers)) await win.fetch(u).catch(() => null)
    expect(netEntries().map((x) => `${x.host} ${x.status} ${x.kind} ${x.sw}`)).toEqual([
      'api.open-meteo.com TypeError network net',
      'this app 400 http net',
      'this app 200 ok sw',
      'api.weather.gov TimeoutError timeout net',
    ])
    expect(JSON.stringify(netEntries())).not.toMatch(/36\.8|76\.29|75\.97|latitude/)
  })
})
