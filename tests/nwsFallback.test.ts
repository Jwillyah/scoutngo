import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { compassWordToDeg, nwsCovers, nwsWindMps, parseNwsHourly } from '../src/core/nwsHourly.ts'
import { venueToday } from '../src/core/eventDay.ts'
import { freshKey, freshTrack, resetFreshness } from '../src/lib/freshness.ts'
import { briefInputsHeld, briefKey, clearBriefInputs, watchBriefSea } from '../src/lib/useBriefing.ts'
import { clearWeatherStore } from '../src/lib/weatherStore.ts'

/*
 * BATCH SIMPLE-5, SECTION 0.5: when Open-Meteo fails, the US weather comes
 * from the NWS hourly forecast (src/core/nwsHourly.ts, src/lib/nwsHourly.ts).
 * Every request is answered here; nothing reaches a live host.
 */
const HOUR = 3_600_000
const T0 = Date.UTC(2026, 11, 4, 21, 0)
const NORFOLK = { lat: 36.85, lon: -76.29 }
const periods = Array.from({ length: 12 }, (_, i) => ({
  startTime: new Date(T0 + i * HOUR).toISOString().replace('.000Z', '+00:00'),
  temperature: 59,
  temperatureUnit: 'F',
  windSpeed: i === 0 ? '10 mph' : i === 1 ? '5 to 10 mph' : 'Calm',
  windDirection: 'NNE',
  probabilityOfPrecipitation: { unitCode: 'wmoUnit:percent', value: 20 },
  dewpoint: { unitCode: 'wmoUnit:degC', value: 5 },
}))

describe('the NWS hourly forecast, read', () => {
  it('°F to °C, mph to m/s (a range: its stated lower speed), compass words to degrees; calm has no direction; gusts and cloud not said', () => {
    const h = parseNwsHourly({ properties: { periods } })
    expect(h?.times[0]).toBe(T0)
    expect(h?.values.temperature_2m[0]).toBeCloseTo(15, 5)
    expect(h?.values.wind_speed_10m[0]).toBeCloseTo(4.4704, 4)
    expect(h?.values.wind_speed_10m[1]).toBeCloseTo(2.2352, 4)
    expect(h?.values.wind_direction_10m[0]).toBe(22.5)
    expect(h?.values.wind_direction_10m[2]).toBeNull()
    expect(h?.values.wind_gusts_10m[0]).toBeNull()
    expect(h?.values.cloud_cover).toBeUndefined()
    expect(h?.values.precipitation_probability[0]).toBe(20)
    expect(parseNwsHourly({ properties: { periods: [] } })).toBeNull()
    expect(nwsWindMps('gusty')).toBeNull()
    expect(compassWordToDeg('X')).toBeNull()
  })
  it('asked only where the NWS forecasts', () => {
    expect(nwsCovers(36.85, -76.29)).toBe(true)
    expect(nwsCovers(38.72, -9.14)).toBe(false)
  })
})

/*
 * POLISH-3b, 1: the forecast is the blend's (Open-Meteo) only. A slow or
 * failed answer is a skeleton and a retry, never the NWS hourly forecast in
 * its place (25 Dec, a fresh install's first load said "NWS" on its forecast).
 * The NWS stays the alerts' source. The reader above stays for that.
 */
describe('Open-Meteo fails: no second forecast, a retry', () => {
  const sent: string[] = []
  beforeEach(async () => {
    vi.useFakeTimers({ now: T0 })
    resetFreshness()
    clearBriefInputs(true)
    await clearWeatherStore()
    sent.length = 0
    const store: Record<string, string> = {}
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v), removeItem: (k: string) => void delete store[k] })
    vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
      const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      /* SIMPLE-8d-1e: the points lookup goes to this app's NOAA function (a bare /api/noaa POST). */
      sent.push(href === '/api/noaa' ? href : new URL(href).host + new URL(href).pathname)
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } })
      if (href.includes('open-meteo.com')) return new Response('{"error":true}', { status: 503 })
      if (href === '/api/noaa') return json({ properties: { forecastHourly: 'https://api.weather.gov/gridpoints/AKQ/97,64/forecast/hourly' } })
      if (href.startsWith('https://api.weather.gov/gridpoints/')) return json({ properties: { periods } })
      return new Response('', { status: 404 })
    })
  })
  afterEach(() => {
    resetFreshness()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('in the US: the NWS hourly forecast is never asked; nothing is put in the forecast’s place, and the source says failed after its retries', async () => {
    const key = briefKey(NORFOLK, venueToday(new Date(T0), 'America/New_York'))
    const stop = watchBriefSea(key, NORFOLK)
    await vi.advanceTimersByTimeAsync(90_000)
    expect(sent.filter((s) => s.startsWith('api.weather.gov/gridpoints/'))).toEqual([])
    expect(sent.filter((s) => s.includes('open-meteo.com')).length).toBeGreaterThan(1)
    expect(briefInputsHeld(key)?.sea?.wind ?? null).toBeNull()
    expect(briefInputsHeld(key)?.sea?.windFrom ?? null).not.toBe('nws')
    expect(freshTrack(freshKey('brief-sea', key))?.status).toBe('failed')
    stop()
  })

  it('outside the US (Lisbon) the NWS is never asked (src/core/usOnly.ts)', async () => {
    const LISBON = { lat: 38.72, lon: -9.14 }
    const key = briefKey(LISBON, venueToday(new Date(T0), 'Europe/Lisbon'))
    const stop = watchBriefSea(key, LISBON)
    await vi.advanceTimersByTimeAsync(90_000)
    expect(sent.filter((s) => s.startsWith('api.weather.gov'))).toEqual([])
    stop()
  })
})
