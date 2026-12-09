import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CACHE_MS, cached, NOMINATIM_GAP_MS, POST, resetGeocode, takeSlot, upstreamFor } from '../api/geocode.ts'
import { geocodeBody } from '../src/lib/geoProxy.ts'
import { photonUrl, reverseUrl, searchUrl } from '../src/lib/search.ts'
import { photonUrlFor } from '../src/lib/spotSearchData.ts'

/*
 * SIMPLE-8, 4.14: EVERY PLACE-SEARCH QUESTION THROUGH THE APP'S OWN FUNCTION.
 * The phone asked Photon and Nominatim itself, so both saw its IP address.
 * api/geocode.ts asks them now: the questions the app builds pass, anything
 * else (another host, another parameter, a position finer than 2 decimals) is
 * refused, it identifies as the project, keeps Nominatim's one a second per
 * instance, and keeps a search's answer, never a pin's.
 */
const IDENTITY = 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)'
const post = (body: unknown) => POST(new Request('https://app.test/api/geocode', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }))

describe('the questions it asks', () => {
  it('passes every question the app builds, as the same URL', () => {
    const built = [
      photonUrlFor('rudee inlet'),
      photonUrlFor('zekes Virginia Beach VA', { lat: 36.85, lon: -75.98 }),
      photonUrl('atlantic park', { centre: { lat: 36.84, lon: -75.97 }, halfSpanMeters: 25_000 }),
      searchUrl('atlantic park', { centre: { lat: 36.8412, lon: -75.9733 }, halfSpanMeters: 25_000 }, true),
      'https://nominatim.openstreetmap.org/search?format=json&limit=20&countrycodes=us&q=425+E+Pinner+St&addressdetails=1',
      reverseUrl({ lat: 36.83123, lon: -75.96961 }),
    ]
    for (const u of built) expect(upstreamFor(geocodeBody(u)), u).toBe(u)
  })

  it('refuses anything else: another service, another parameter, a finer position, no words', () => {
    expect(upstreamFor({ service: 'https://example.com/', params: { q: 'x' } })).toBeNull()
    expect(upstreamFor({ service: 'photon', params: { q: 'x', url: 'https://example.com' } })).toBeNull()
    expect(upstreamFor({ service: 'photon', params: { q: 'x', lat: '36.8512', lon: '-75.98' } })).toBeNull()
    expect(upstreamFor({ service: 'reverse', params: { format: 'jsonv2', lat: '36.851', lon: '-75.97' } })).toBeNull()
    expect(upstreamFor({ service: 'search', params: { format: 'json' } })).toBeNull()
    expect(upstreamFor({ service: 'photon', params: { q: 'x'.repeat(201) } })).toBeNull()
    expect(upstreamFor({ service: 'photon', params: { q: 7 } })).toBeNull()
    expect(upstreamFor(null)).toBeNull()
    expect(geocodeBody('https://example.com/api/?q=x')).toBeNull()
  })
})

describe('the function', () => {
  const realFetch = globalThis.fetch
  let calls: { url: string; headers: Record<string, string> }[] = []
  beforeEach(() => {
    resetGeocode()
    calls = []
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), headers: (init?.headers ?? {}) as Record<string, string> })
      return new Response(String(input).includes('photon') ? '{"type":"FeatureCollection","features":[]}' : '[]', { status: 200 })
    }) as typeof fetch
  })
  afterEach(() => {
    globalThis.fetch = realFetch
    vi.useRealTimers()
  })

  it('asks as the project, in English, and answers the service’s own JSON', async () => {
    const r = await post(geocodeBody(photonUrlFor('lisbon')))
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ type: 'FeatureCollection', features: [] })
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://photon.komoot.io/api/?q=lisbon&limit=20')
    expect(calls[0].headers['User-Agent']).toBe(IDENTITY)
    expect(calls[0].headers['Accept-Language']).toBe('en')
  })

  it('refuses a question it does not ask, and asks nobody', async () => {
    const r = await post({ service: 'photon', params: { q: 'x', callback: 'y' } })
    expect(r.status).toBe(400)
    expect(calls).toHaveLength(0)
  })

  it('keeps a Nominatim search’s answer (a second ask is not sent), never a pin’s', async () => {
    const search = geocodeBody(searchUrl('sandbridge', undefined, true))
    await post(search)
    await post(search)
    expect(calls).toHaveLength(1)
    expect(cached(upstreamFor(search)!)).toBe('[]')
    expect(cached(upstreamFor(search)!, Date.now() + CACHE_MS + 1)).toBeNull()
    resetGeocode()
    calls = []
    const pin = geocodeBody(reverseUrl({ lat: 36.85, lon: -75.97 }))
    vi.useFakeTimers()
    const a = post(pin)
    await vi.advanceTimersByTimeAsync(0)
    const b = post(pin)
    await vi.advanceTimersByTimeAsync(NOMINATIM_GAP_MS)
    await Promise.all([a, b])
    expect(calls).toHaveLength(2)
  })

  it('one Nominatim question a second in this instance; a queue longer than 4 s is "busy", not a wait', () => {
    resetGeocode()
    expect([0, 1, 2, 3, 4].map(() => takeSlot(10_000))).toEqual([0, 1000, 2000, 3000, 4000])
    expect(takeSlot(10_000)).toBeNull()
    expect(takeSlot(16_000)).toBe(0)
  })

  it('logs nothing and takes nothing from the URL', () => {
    const src = readFileSync('api/geocode.ts', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(src).not.toMatch(/console\./)
    expect(src).not.toMatch(/request\.url|searchParams\.get|headers\.get/)
  })
})
