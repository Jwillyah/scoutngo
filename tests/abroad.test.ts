import { describe, expect, it, vi } from 'vitest'
import { preflightRows, type PreflightInput } from '../src/core/dronePreflight.ts'
import { OUTSIDE_US_WORDS } from '../src/core/usOnly.ts'
import { fetchCoast, marineAlertsFor } from '../src/lib/coastData.ts'
import { fetchStationSkies } from '../src/lib/skyFireData.ts'
import { fetchAlerts } from '../src/lib/stormData.ts'
import { beachFor } from '../src/lib/surfBeach.ts'
import { tideOutsideUs } from '../src/lib/useTide.ts'
import { fetchAfd } from '../src/lib/vividData.ts'

/*
 * BATCH SIMPLE-5, ADDENDUM B1: THE APP AT LISBON, BALI AND SYDNEY, TILE BY
 * TILE. Every US-only source answers in plain words at once and asks nothing;
 * the worldwide ones are not touched by this. scripts/audit-abroad.mjs opens
 * the built app at the same three cities.
 */
const CITIES = [
  ['Lisbon', { lat: 38.7223, lon: -9.1393 }],
  ['Bali', { lat: -8.7184, lon: 115.1686 }],
  ['Sydney', { lat: -33.8688, lon: 151.2093 }],
] as const

/** A fetch that fails the test if anything is asked. */
const noFetch = () => vi.fn(async () => {
  throw new Error('a US-only source was asked from outside the US')
}) as unknown as typeof fetch

describe.each(CITIES)('%s', (_name, at) => {
  it('Tide: "Tide: no station data here", at once, NOAA not asked', () => {
    expect(tideOutsideUs(at.lat, at.lon)).toEqual({ status: 'unavailable', reason: 'Tide: no station data here' })
  })
  it('Surf: no US beach an ocean away; the surf is read at the spot itself', () => {
    expect(beachFor(at, null, null, [{ name: 'Scarborough', at: { lat: 43.56, lon: -70.28 } }])).toBeNull()
  })
  it('Weather alerts and the station sky: the NWS is not asked', async () => {
    const f = noFetch()
    expect(await fetchAlerts(at, f)).toEqual([])
    expect(await fetchStationSkies(at, f)).toEqual([])
    expect(await fetchAfd(at, f)).toBeNull()
    expect(await marineAlertsFor(at, f)).toEqual([])
    expect((await fetchCoast(at, f)).rip).toBeNull()
    expect(f).not.toHaveBeenCalled()
  })
  it('Drone: Preflight says "Airspace: US only for now · check your local aviation authority", never an endless read', () => {
    const base: PreflightInput = { air: null, marked: null, mps400: 4, gust400: 6, limitMps: 12, speed: (m) => `${m} m/s`, ratedMin: 30, tempC: 15, temp: (c) => `${c}°C`, now: new Date('2026-11-02T15:30:00Z'), sunset: null, dusk: null, clock: (d) => d.toISOString(), tfr: { kind: 'checking' }, timeZone: 'UTC', fria: 'unknown', kp: 2, kpWord: () => 'quiet', outsideUs: true }
    const rows = preflightRows(base)
    expect(rows[0]).toMatchObject({ key: 'airspace', line: OUTSIDE_US_WORDS['faa-airspace'] })
    expect(rows.map((r) => r.line).join(' | ')).not.toMatch(/Still reading|TFRs|\b(safe|clear|legal)\b/i)
  })
})

describe('inside the US nothing changes', () => {
  it('Sandbridge still asks NOAA for its tide and keeps the beach list', () => {
    expect(tideOutsideUs(36.726, -75.94)).toBeNull()
    expect(beachFor({ lat: 36.726, lon: -75.94 }, null, null, [{ name: 'Sandbridge', at: { lat: 36.73, lon: -75.94 } }])?.name).toBe('Sandbridge')
  })
})
