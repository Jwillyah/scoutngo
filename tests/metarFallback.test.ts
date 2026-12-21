import { afterEach, describe, expect, it, vi } from 'vitest'
import { askUpstream, POST, UPSTREAM_TIMEOUT_MS } from '../api/metar.ts'
import { fetchStationSkies, forgetStationReports, stationNowChain } from '../src/lib/skyFireData.ts'
import { TIMEOUT_MS } from '../src/lib/forecast.ts'
import { NEXT_KM, stationChain } from '../src/core/stationChain.ts'
import { eventDetails, NO_STATION_SOURCE } from '../src/core/skyEventDetails.ts'

/*
 * SIMPLE-8d-0, 2: "/api/metar → 502" and an AbortError (12 Dec 4:06 PM), and
 * the Sky page's "Station now: no report in the last 75 min" with two more
 * stations within 30 mi. Every upstream here is a fake; nothing live.
 */
afterEach(() => {
  vi.unstubAllGlobals()
  forgetStationReports()
})

describe('the proxy says what went wrong, in JSON, before the phone gives up', () => {
  it('gives up on the upstream before the phone gives up on the proxy (the AbortError)', () => {
    expect(UPSTREAM_TIMEOUT_MS).toBeLessThan(TIMEOUT_MS)
  })

  it('a timeout is a 504 with reason "timeout"; an upstream 503 is a 502 naming it; 204 is no report', async () => {
    const ask = (body: unknown) => POST(new Request('http://localhost/api/metar', { method: 'POST', body: JSON.stringify(body) }))
    vi.stubGlobal('fetch', async () => {
      throw new DOMException('The operation timed out.', 'TimeoutError')
    })
    const t = await ask({ station: 'KNTU' })
    expect(t.status).toBe(504)
    expect(await t.json()).toMatchObject({ status: 'error', reason: 'timeout' })
    vi.stubGlobal('fetch', async () => new Response('busy', { status: 503 }))
    const u = await ask({ stations: ['KNTU', 'KORF'] })
    expect(u.status).toBe(502)
    expect(await u.json()).toMatchObject({ status: 'error', reason: 'upstream', upstreamStatus: 503 })
    vi.stubGlobal('fetch', async () => new Response(null, { status: 204 }))
    const n = await ask({ station: 'KNTU' })
    expect(n.status).toBe(404)
    expect(await n.json()).toEqual({ status: 'none' })
  })

  it('asks with the app’s identification and nothing else, and reads the Data API’s raw lines', async () => {
    let seen: Headers | null = null
    let url = ''
    const fake = (async (input: string | URL | Request, init?: RequestInit) => {
      url = String(input)
      seen = new Headers(init?.headers)
      return new Response('METAR KNTU 142156Z 17021G36KT 6SM -RA BR BKN008 OVC011 18/17 A2969 RMK AO2 $ \n', { status: 200 })
    }) as typeof fetch
    const got = await askUpstream('ids=KNTU&format=raw&hours=2', fake)
    expect(url).toBe('https://aviationweather.gov/api/data/metar?ids=KNTU&format=raw&hours=2')
    expect(seen!.get('user-agent')).toBe('ScoutNGo (+https://github.com/Jwillyah/scoutngo)')
    expect(got.ok && got.lines[0].startsWith('METAR KNTU 142156Z')).toBe(true)
  })
})

/* The pier at Virginia Beach; weather.gov lists KNTU first, as its office orders them. */
const PIER = { lat: 36.8436, lon: -75.9713 }
const NOW = new Date('2026-12-12T21:06:00Z')
const STATIONS = [
  { id: 'KNTU', lat: 36.8207, lon: -76.0335 },
  { id: 'KNGU', lat: 36.9376, lon: -76.2893 },
  { id: 'KORF', lat: 36.8946, lon: -76.2012 },
  { id: 'KPHF', lat: 37.1319, lon: -76.493 },
]
const report = (id: string) => `METAR ${id} 122051Z 15012KT 10SM BKN045 17/12 A3001`
function weatherGov(answering: Set<string>): typeof fetch {
  return (async (input: string | URL | Request) => {
    const u = String(input)
    /* SIMPLE-8d-1e: the points lookup goes through this app's NOAA function. */
    if (u.includes('/points/') || u === '/api/noaa') return Response.json({ properties: { observationStations: 'https://api.weather.gov/gridpoints/AKQ/1,1/stations' } })
    if (u.endsWith('/stations')) return Response.json({ features: STATIONS.map((s) => ({ properties: { stationIdentifier: s.id }, geometry: { coordinates: [s.lon, s.lat] } })) })
    const nws = /\/stations\/(\w{4})\/observations\/latest/.exec(u)
    if (nws !== null) return answering.has(nws[1]) ? Response.json({ properties: { rawMessage: report(nws[1]), timestamp: '2026-12-12T20:51:00+00:00' } }) : new Response('', { status: 500 })
    /* /api/metar: the 12 Dec answer. */
    return Response.json({ status: 'error', message: 'The METAR service did not answer.' }, { status: 502 })
  }) as typeof fetch
}

describe('Station now: the nearest, then the next 2 within 30 mi, then the model', () => {
  it('orders by distance, not by the service’s list, and stops at 30 mi after the nearest', () => {
    const at = STATIONS.map((s) => ({ id: s.id, at: { lat: s.lat, lon: s.lon } }))
    expect(stationChain(PIER, at, 50)).toEqual(['KNTU', 'KORF', 'KNGU'])
    /* KPHF is ~55 km out: past 30 mi (NEXT_KM). */
    expect(NEXT_KM).toBeCloseTo(48.28, 1)
    expect(stationChain(PIER, [{ id: 'KPHF', at: { lat: 37.1319, lon: -76.493 } }], 50)).toEqual([])
  })

  it('the nearest failing, the next one answers, and the line names it with its report time', async () => {
    const fake = weatherGov(new Set(['KORF']))
    /* The old way: the first station alone, and its failure was the answer. */
    expect(await fetchStationSkies(PIER, fake, 1, NOW)).toEqual([])
    const sky = await stationNowChain(PIER, fake, NOW)
    expect(sky?.sky.station).toBe('KORF')
    const clock = (d: Date) => `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`
    const line = eventDetails({ colorFrom: null, colorTo: null, deepest: null, forecast: true, deck: null, sunDeg: null, gap: null, station: { name: sky!.sky.station, at: new Date(sky!.at), words: 'broken 4,500 ft', ageMin: 15 }, stationAsked: true, miles: true, clock }).why[2]
    expect(line).toBe('Station now: KORF 20:51 · broken 4,500 ft · 15 min ago')
  })

  it('every station failing: the model, and the line says so', async () => {
    expect(await stationNowChain(PIER, weatherGov(new Set()), NOW)).toBeNull()
    const line = eventDetails({ colorFrom: null, colorTo: null, deepest: null, forecast: true, deck: null, sunDeg: null, gap: null, station: null, stationAsked: true, miles: true, clock: () => '' }).why[2]
    expect(line).toBe(`Station now: ${NO_STATION_SOURCE}`)
    expect(line).toBe('Station now: model · no station report')
  })
})
