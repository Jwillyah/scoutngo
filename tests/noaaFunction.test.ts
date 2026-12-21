/*
 * THE NOAA FUNCTION (api/noaa.ts; SIMPLE-8d-1e, Section 5).
 *
 * weather.gov and nowCOAST requests that carry a place go through this app's
 * function: it takes only a 0.02° cell centre (or a box on the 0.02° grid),
 * refuses anything finer, asks upstream with the project's User-Agent and
 * nothing from the phone, and is asked with what the location gate builds.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as noaa from '../api/noaa.ts'
import { onCell, onGrid, POST, upstreamFor } from '../api/noaa.ts'
import { lightningAsk, lightningBox, nwsAlertsAsk, nwsPointsAsk, nwsZonesAsk } from '../src/core/locationGate.ts'

const SITE = 'https://scoutngo.app'
const PIN = { lat: 36.841234, lon: -75.981234 }
const post = (body: unknown, headers: [string, string][] = []) => POST(new Request(`${SITE}/api/noaa`, { method: 'POST', headers: [['content-type', 'application/json'], ...headers], body: JSON.stringify(body) }))

describe('what it takes', () => {
  it('a cell centre is odd hundredths; the grid is even', () => {
    expect(['36.85', '-75.99', '0.01'].every(onCell)).toBe(true)
    expect(['36.84', '-75.98', '36.845', '36.8412', '36.9'].some(onCell)).toBe(false)
    expect(['35.34', '-77.48', '38.36'].every(onGrid)).toBe(true)
    expect(['35.35', '35.3', '35.341'].some(onGrid)).toBe(false)
  })

  it('the gate builds what it takes, and it asks weather.gov for the cell centre', () => {
    const p = upstreamFor(nwsPointsAsk(PIN))
    expect(p).toMatchObject({ ok: true, upstream: 'https://api.weather.gov/points/36.85,-75.99' })
    expect(upstreamFor(nwsZonesAsk('marine', PIN))).toMatchObject({ ok: true, upstream: 'https://api.weather.gov/zones?type=marine&point=36.85,-75.99' })
    expect(upstreamFor(nwsZonesAsk('public', PIN))).toMatchObject({ ok: true, upstream: 'https://api.weather.gov/zones?type=public&point=36.85,-75.99' })
    expect(upstreamFor(nwsAlertsAsk(PIN))).toMatchObject({ ok: true, upstream: 'https://api.weather.gov/alerts/active?point=36.85,-75.99' })
    const l = upstreamFor(lightningAsk(lightningBox(PIN, 1.5), '2026-12-20T14:45:00Z'))
    expect(l.ok).toBe(true)
    if (l.ok) {
      expect(new URL(l.upstream).host).toBe('nowcoast.noaa.gov')
      expect(new URL(l.upstream).searchParams.get('bbox')).toBe('35.34,-77.50,38.36,-74.48')
    }
  })

  it('refuses the pin, a coordinate off the cell centres, and a box off the grid', () => {
    for (const bad of ['36.841234,-75.981234', '36.84,-75.98', '36.845,-75.99', '36.85', '36.85,-75.99,1.01', '']) {
      expect(upstreamFor({ ask: 'points', at: bad }).ok, bad).toBe(false)
      expect(upstreamFor({ ask: 'alerts', at: bad }).ok, bad).toBe(false)
    }
    const time = '2026-12-20T14:45:00Z'
    expect(upstreamFor({ ask: 'lightning', bbox: '35.3435,-77.4713,38.3435,-74.4713', time }).ok).toBe(false)
    expect(upstreamFor({ ask: 'lightning', bbox: '35.35,-77.48,38.36,-74.46', time }).ok).toBe(false)
    /* A box much bigger than the app's 3° is not a lightning box this app asks for. */
    expect(upstreamFor({ ask: 'lightning', bbox: '20.00,-90.00,40.00,-70.00', time }).ok).toBe(false)
    expect(upstreamFor({ ask: 'products', at: '36.85,-75.99' }).ok).toBe(false)
    expect(upstreamFor(null).ok).toBe(false)
  })

  it('takes POST only: nothing about the place in a URL Vercel would log', () => {
    expect(typeof noaa.POST).toBe('function')
    for (const m of ['GET', 'PUT', 'PATCH', 'DELETE']) expect(noaa).not.toHaveProperty(m)
  })
})

describe('what it sends upstream', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('the project identity and an Accept, nothing from the phone', async () => {
    const sent: { url: string; headers: Record<string, string> }[] = []
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      sent.push({ url, headers: Object.fromEntries(new Headers(init?.headers).entries()) })
      return new Response('{"properties":{"cwa":"AKQ"}}', { status: 200, headers: { 'content-type': 'application/geo+json' } })
    })
    const r = await post(nwsPointsAsk(PIN), [['x-forwarded-for', '203.0.113.9'], ['cookie', 'a=b'], ['user-agent', 'Mozilla/5.0 (iPhone)'], ['accept-language', 'en-US']])
    expect(r.status).toBe(200)
    expect(await r.text()).toContain('AKQ')
    expect(sent).toEqual([{ url: 'https://api.weather.gov/points/36.85,-75.99', headers: { 'user-agent': 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)', accept: 'application/geo+json' } }])
  })

  it('a refused question never reaches upstream', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const r = await post({ ask: 'points', at: '36.841234,-75.981234' })
    expect(r.status).toBe(400)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('a lightning frame comes back as the PNG it is', async () => {
    vi.stubGlobal('fetch', async () => new Response(new Uint8Array([137, 80, 78, 71]), { status: 200, headers: { 'content-type': 'image/png' } }))
    const r = await post(lightningAsk(lightningBox(PIN, 1.5), '2026-12-20T14:45:00Z'))
    expect(r.headers.get('content-type')).toBe('image/png')
    expect(new Uint8Array(await r.arrayBuffer())[1]).toBe(80)
  })
})
