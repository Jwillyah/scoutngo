import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { GET, HOME_PARTS, homeCell, homeRequests } from '../api/home.ts'
import { bootAnswers, takeHomeBoot } from '../src/lib/homeBoot.ts'
import { briefWindUrl, marineUrl } from '../src/lib/tideSheetData.ts'
import { clearWeatherStore, weatherJson, weatherSent } from '../src/lib/weatherStore.ts'

/*
 * THE HOME IN ONE REQUEST (Batch SIMPLE-6, H7.3): index.html asks /api/home
 * for the kept spot's square before the code comes down; the app puts its
 * answers under the home's own requests, so the home sends nothing for them.
 */
const at = (q: string) => `https://scoutngo.com/api/home?${q}`
const NOW = new Date()
const HR = NOW.toISOString().slice(0, 13)

describe('api/home.ts takes the square and the hour, nothing else', () => {
  it('on the 0.05° grid only', () => {
    expect(homeCell(at(`lat=36.85&lon=-75.95&hr=${HR}`), NOW)).toEqual({ ok: true, lat: 36.85, lon: -75.95, cacheable: true })
    expect(homeCell(at(`lat=36.84&lon=-75.95&hr=${HR}`), NOW)).toMatchObject({ ok: false, status: 400 })
    expect(homeCell(at(`lat=36.8441&lon=-75.9752&hr=${HR}`), NOW)).toMatchObject({ ok: false, status: 400 })
    expect(homeCell(at(`lat=36.85&lon=-75.95&hr=${HR}&id=abc`), NOW)).toMatchObject({ ok: false, status: 400 })
  })
  it('a strange hour is answered but never cached', () => {
    expect(homeCell(at('lat=36.85&lon=-75.95&hr=2020-01-01T00'), NOW)).toMatchObject({ ok: true, cacheable: false })
  })
  it('asks what the phone would ask, at the grid point: the same builders', () => {
    expect(homeRequests(36.85, -75.95)).toEqual({ wind: briefWindUrl({ lat: 36.85, lon: -75.95 }), marine: marineUrl({ lat: 36.85, lon: -75.95 }) })
    expect([...HOME_PARTS]).toEqual(['wind', 'marine'])
  })
  it('both parts in one answer, cached at the CDN for 10 min; a part missing: answered, not cached', async () => {
    const real = globalThis.fetch
    const asked: string[] = []
    try {
      globalThis.fetch = (async (u: RequestInfo | URL) => {
        asked.push(String(u))
        return new Response(JSON.stringify({ hourly: { time: [] } }), { status: 200 })
      }) as typeof fetch
      const r = await GET(new Request(at(`lat=36.85&lon=-75.95&hr=${HR}`)))
      const body = (await r.json()) as { v: number; answers: Record<string, unknown> }
      expect(body.v).toBe(1)
      expect(Object.keys(body.answers).sort()).toEqual(['marine', 'wind'])
      expect(asked.map((u) => new URL(u).host).sort()).toEqual(['api.open-meteo.com', 'marine-api.open-meteo.com'])
      expect(asked.every((u) => /latitude=36\.85&longitude=-75\.95/.test(u))).toBe(true)
      expect(r.headers.get('vercel-cdn-cache-control')).toBe('max-age=600, stale-while-revalidate=300')
      globalThis.fetch = (async (u: RequestInfo | URL) => (String(u).includes('marine') ? new Response('', { status: 500 }) : new Response('{}', { status: 200 }))) as typeof fetch
      const half = await GET(new Request(at(`lat=36.85&lon=-75.95&hr=${HR}`)))
      expect(((await half.json()) as { answers: Record<string, unknown> }).answers.marine).toBeNull()
      expect(half.headers.get('vercel-cdn-cache-control')).toBeNull()
      expect(half.headers.get('cache-control')).toBe('no-store')
    } finally {
      globalThis.fetch = real
    }
  })
  it('logs nothing', () => {
    expect(readFileSync('api/home.ts', 'utf8')).not.toMatch(/console\.|waitUntil|kv\b|blob|database/i)
  })
})

describe('index.html asks it with the square, never the spot', () => {
  const html = readFileSync('index.html', 'utf8')
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? ''
  it('snaps to 0.05° before the request, and sends only lat, lon and hr', () => {
    expect(script).toMatch(/Math\.round\(v \/ 0\.05\) \* 0\.05/)
    expect(script).toMatch(/fetch\('\/api\/home\?lat=' \+ grid\(at\.lat\) \+ '&lon=' \+ grid\(at\.lon\) \+ '&hr=' \+/)
    expect(script.match(/fetch\(/g)).toHaveLength(1)
  })
})

describe('the app takes the answer: the home sends nothing for those parts', () => {
  afterEach(async () => {
    await clearWeatherStore()
  })
  const spot = { lat: 36.8441, lon: -75.9752 }
  const answer = (fetchedAt: number) => ({ v: 1, lat: 36.85, lon: -75.95, at: fetchedAt, answers: { wind: { hourly: { time: ['x'] } }, marine: null } })
  it('a part is kept under the spot\'s own request; a missing part is not', () => {
    const got = bootAnswers(answer(1000), spot, 2000)
    expect(got).toEqual([{ url: briefWindUrl(spot), payload: { hourly: { time: ['x'] } }, fetchedAt: 1000 }])
  })
  it('anything else is nothing: no version, a time in the future, no answers', () => {
    expect(bootAnswers(null, spot)).toEqual([])
    expect(bootAnswers({ ...answer(1000), v: 2 }, spot, 2000)).toEqual([])
    expect(bootAnswers(answer(10_000_000), spot, 2000)).toEqual([])
    expect(bootAnswers({ v: 1, at: 1000 }, spot, 2000)).toEqual([])
  })
  it('the home\'s ask finds it kept and sends nothing; the part that was missing is asked as before', async () => {
    const w: { __homeBoot?: { lat: number; lon: number; p: Promise<unknown> } } = { __homeBoot: { ...spot, p: Promise.resolve(answer(Date.now())) } }
    takeHomeBoot(w as Window)
    expect(w.__homeBoot).toBeUndefined()
    const asked: string[] = []
    const fake = (async (u: RequestInfo | URL) => {
      asked.push(String(u))
      return new Response('{"hourly":{"time":[]}}', { status: 200 })
    }) as typeof fetch
    const before = weatherSent().length
    const wind = await weatherJson(briefWindUrl(spot), { maxAgeMs: 60 * 60_000, fetchImpl: fake })
    expect(wind).toMatchObject({ ok: true, payload: { hourly: { time: ['x'] } } })
    expect(asked).toEqual([])
    await weatherJson(marineUrl(spot), { maxAgeMs: 60 * 60_000, fetchImpl: fake })
    expect(asked).toHaveLength(1)
    expect(weatherSent().length - before).toBe(1)
  })
  it('a boot that never answers holds the home back no longer than BOOT_WAIT_MS, then it asks as before', async () => {
    const w: { __homeBoot?: { lat: number; lon: number; p: Promise<unknown> } } = { __homeBoot: { ...spot, p: new Promise(() => {}) } }
    takeHomeBoot(w as Window)
    const asked: string[] = []
    const t0 = Date.now()
    await weatherJson(briefWindUrl(spot), { maxAgeMs: 60 * 60_000, fetchImpl: (async (u: RequestInfo | URL) => (asked.push(String(u)), new Response('{}', { status: 200 }))) as typeof fetch })
    expect(asked).toHaveLength(1)
    expect(Date.now() - t0).toBeLessThan(3500)
  })
})
