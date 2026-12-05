import { describe, expect, it, vi } from 'vitest'
import * as census from '../api/census.ts'

/* SIMPLE-5, S4: the Census geocoder through this app's function. POST only, the address in the body, the project identity, nothing else sent. */
const post = (body: unknown) => census.POST(new Request('https://example.test/api/census', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }))
const upstream = { result: { addressMatches: [{ matchedAddress: '2401 COURTHOUSE DR, VIRGINIA BEACH, VA, 23456', coordinates: { x: -76.054884, y: 36.750161 }, tigerLine: { side: 'L' } }, { matchedAddress: 'junk' }] } }

describe('api/census', () => {
  it('exposes POST and nothing else (an address must never arrive in a logged URL)', () => {
    expect(typeof census.POST).toBe('function')
    for (const m of ['GET', 'PUT', 'PATCH', 'DELETE', 'default']) expect(census).not.toHaveProperty(m)
  })
  it('hands back only the matched address and its coordinate, and asks with the project identity alone', async () => {
    let seen: { url: string; headers: Record<string, string> } | null = null
    vi.stubGlobal('fetch', async (url: URL, init: RequestInit) => {
      seen = { url: String(url), headers: init.headers as Record<string, string> }
      return new Response(JSON.stringify(upstream))
    })
    const r = await post({ address: '2401 Courthouse Dr, Virginia Beach, VA' })
    vi.unstubAllGlobals()
    expect(await r.json()).toEqual({ status: 'ok', matches: [{ matched: '2401 COURTHOUSE DR, VIRGINIA BEACH, VA, 23456', lat: 36.750161, lon: -76.054884 }] })
    expect(seen!.url).toContain('geocoding.geo.census.gov')
    expect(Object.keys(seen!.headers).sort()).toEqual(['Accept', 'User-Agent'])
    expect(seen!.headers['User-Agent']).toBe('ScoutNGo (+https://github.com/Jwillyah/scoutngo)')
  })
  it('refuses a missing or huge address, and says an unreachable Census is not a no-match', async () => {
    expect((await post({})).status).toBe(400)
    expect((await post({ address: 'x'.repeat(300) })).status).toBe(400)
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('offline')
    })
    const r = await post({ address: '1 Main St, Norfolk, VA' })
    vi.unstubAllGlobals()
    expect(((await r.json()) as { status: string }).status).toBe('error')
  })
})
