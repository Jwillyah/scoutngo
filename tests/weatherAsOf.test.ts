import { afterEach, describe, expect, it, vi } from 'vitest'
import { FORECAST_ASKING, FORECAST_FAILED, forecastSays } from '../src/core/offlineForecast.ts'
import { fetchBriefWindKept } from '../src/lib/tideSheetData.ts'
import { SLOW_MAX_AGE_MS } from '../src/lib/weatherStore.ts'

/*
 * SIMPLE-8c, P0 (c): THE WEATHER PAGE WHEN THE FORECAST FAILS. 10 Dec on LTE
 * (every request from the installed app failing: Settings › Cellular › Safari
 * was off) the page said "…" and "Reading the forecast…" for ever: it took a
 * failed ask for one still out, and a kept forecast for a fresh one. Now a
 * kept forecast stands in with "Forecast as of 7:46 AM"; with nothing kept,
 * an honest dash and "The forecast did not arrive." Never a number it does
 * not have.
 */
const VB = { lat: 36.85, lon: -75.98 }
const TZ = 'America/New_York'
const AT_746 = Date.UTC(2026, 11, 11, 12, 46)

function payload(from: number) {
  const time = Array.from({ length: 24 }, (_, i) => new Date(from + i * 3_600_000).toISOString().slice(0, 16))
  return { hourly: { time, temperature_2m: time.map(() => 9), wind_speed_10m: time.map(() => 3) } }
}

describe('what the page says, pure', () => {
  const now = new Date(AT_746 + 3 * 3_600_000)
  it('asking: the ellipsis and "Reading the forecast…"', () => {
    expect(forecastSays({ state: 'asking' }, now, TZ)).toEqual({ missing: '…', words: FORECAST_ASKING, asOf: null })
  })
  it('failed with nothing kept: a dash and "The forecast did not arrive.", no time', () => {
    expect(forecastSays({ state: 'failed' }, now, TZ)).toEqual({ missing: '—', words: FORECAST_FAILED, asOf: null })
  })
  it('a kept forecast standing in: "Forecast as of 7:46 AM"; another day says the day', () => {
    expect(forecastSays({ state: 'ok', fetchedAt: AT_746, stale: true }, now, TZ).asOf).toBe('Forecast as of 7:46 AM')
    expect(forecastSays({ state: 'ok', fetchedAt: AT_746 - 86_400_000, stale: true }, now, TZ).asOf).toBe('Forecast as of Thu 7:46 AM')
    expect(forecastSays({ state: 'ok', fetchedAt: AT_746, stale: false }, now, TZ).asOf).toBeNull()
  })
})

describe('the brief\'s forecast with its age (src/lib/tideSheetData.ts fetchBriefWindKept)', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('the network fails and a forecast is kept: the kept one, stale, with the time it was fetched', async () => {
    vi.useFakeTimers({ now: AT_746, toFake: ['Date'] })
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(payload(AT_746)), { status: 200 }))
    const first = await fetchBriefWindKept(VB)
    expect(first.hourly).not.toBeNull()
    expect(first.stale).toBe(false)
    /* Hours later, every request fails with no answer, as with Safari's cellular switch off. */
    vi.setSystemTime(AT_746 + SLOW_MAX_AGE_MS + 3_600_000)
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Load failed')
    })
    const atOnce = await fetchBriefWindKept(VB)
    expect(atOnce.hourly).not.toBeNull()
    expect(atOnce.refreshing).toBe(true)
    const ended = await fetchBriefWindKept(VB, { wait: true })
    expect(ended).toMatchObject({ fetchedAt: AT_746, stale: true, refreshing: false })
    expect(ended.hourly?.values.temperature_2m?.[0]).toBe(9)
    const says = forecastSays({ state: 'ok', fetchedAt: ended.fetchedAt as number, stale: ended.stale && !ended.refreshing }, new Date(), TZ)
    expect(says.asOf).toBe('Forecast as of 7:46 AM')
  })

  it('the network fails and nothing is kept: no hours and no time, never a made-up one', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Load failed')
    })
    expect(await fetchBriefWindKept(VB)).toEqual({ hourly: null, fetchedAt: null, stale: false, refreshing: false })
  })
})
