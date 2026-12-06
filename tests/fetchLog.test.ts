import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FETCH_LOG_KEY, FETCH_LOG_MAX, failedFetchLine, noteFailedFetch, readFailedFetches } from '../src/lib/fetchLog.ts'
import { watchNet } from '../src/lib/netLog.ts'

/*
 * BATCH SIMPLE-5, SECTION 0.8: the requests that failed are kept on the phone
 * for Settings › Debug › Last errors: the endpoint, the HTTP status or the
 * error, the time and whether the phone said it was online. Never a query,
 * never a coordinate: on 4 Dec nothing on the phone could say why every
 * source failed, because the only network log lived in memory.
 */
describe('the failed-request log', () => {
  let store: Record<string, string>
  beforeEach(() => {
    store = {}
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v), removeItem: (k: string) => void delete store[k] })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('keeps the endpoint, status, time and online state; masks decimals and drops any query, whatever it is handed', () => {
    noteFailedFetch({ at: Date.UTC(2026, 11, 4, 21, 9), host: 'api.weather.gov', path: '/points/36.85,-76.29?x=36.85', status: 503, online: true })
    const [e] = readFailedFetches()
    expect(e).toEqual({ at: Date.UTC(2026, 11, 4, 21, 9), host: 'api.weather.gov', path: '/points/#,#', status: 503, online: true })
    expect(store[FETCH_LOG_KEY]).not.toMatch(/36\.85|76\.29/)
    expect(failedFetchLine(e, () => '4:09 PM')).toBe('4:09 PM · api.weather.gov/points/#,# → 503 · online')
  })

  it('the last FETCH_LOG_MAX only', () => {
    for (let i = 0; i < FETCH_LOG_MAX + 5; i += 1) noteFailedFetch({ at: i, host: 'h', path: '/', status: 429, online: true })
    const list = readFailedFetches()
    expect(list.length).toBe(FETCH_LOG_MAX)
    expect(list[0].at).toBe(5)
  })

  it('written by the one fetch wrapper: a 429 and a network failure are kept, a good answer and the connectivity check\'s 400 are not', async () => {
    const answers: Record<string, () => Promise<Response>> = {
      'https://api.open-meteo.com/v1/forecast?latitude=36.85&longitude=-76.29': async () => new Response('', { status: 429 }),
      'https://marine-api.open-meteo.com/v1/marine?latitude=36.85': async () => {
        throw new TypeError('Load failed')
      },
      'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter': async () => new Response('{}', { status: 200 }),
      '/api/forecast': async () => new Response('', { status: 400 }),
    }
    const win = Object.assign(new EventTarget(), { fetch: (u: string) => answers[u](), location: { origin: 'http://127.0.0.1' } })
    vi.stubGlobal('window', win)
    vi.stubGlobal('location', win.location)
    vi.stubGlobal('navigator', { onLine: true })
    vi.stubGlobal('performance', { now: () => 0 })
    watchNet()
    for (const u of Object.keys(answers)) await win.fetch(u).catch(() => null)
    const list = readFailedFetches()
    expect(list.map((e) => `${e.host}${e.path} ${e.status}`)).toEqual(['api.open-meteo.com/v1/forecast 429', 'marine-api.open-meteo.com/v1/marine TypeError'])
  })
})
