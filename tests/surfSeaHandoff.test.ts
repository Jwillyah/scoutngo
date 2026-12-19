/*
 * SIMPLE-8d-1, Section 1.3: the spot's sea is the handoff cell's
 * (src/lib/useSurfSea.ts watchSurfSea), with the beach cell's water
 * temperature; before, it stayed the beach cell's (measurements/2026-12-12-big-swell.md).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetFreshness } from '../src/lib/freshness.ts'
import type { Hourly } from '../src/lib/tideSheetData.ts'

const T0 = Date.UTC(2026, 11, 15, 12)
const series = (hs: number, sst: number): Hourly => ({ times: [T0, T0 + 3_600_000], values: { wave_height: [hs, hs], sea_surface_temperature: [sst, sst] } })
const asked: { facing: number }[] = []

vi.mock('../src/lib/tideSheetData.ts', async (orig) => ({
  ...(await orig<typeof import('../src/lib/tideSheetData.ts')>()),
  fetchMarine: vi.fn(async () => ({ value: series(0.8, 10), savedAt: null })),
  fetchBriefWind: vi.fn(async () => ({ times: [T0], values: { wind_speed_10m: [3], wind_direction_10m: [270] } })),
  fetchHandoffMarine: vi.fn(async (_at: unknown, facing: number) => {
    asked.push({ facing })
    return { value: { marine: series(1.5, 20), handoff: { index: 4, km: 25, cell: { lat: 36.79, lon: -75.62 }, why: 'settled' } }, savedAt: null }
  }),
}))
vi.mock('../src/lib/coast.ts', async (orig) => ({ ...(await orig<typeof import('../src/lib/coast.ts')>()), coastFacing: vi.fn(async () => ({ facing: 73 })) }))
vi.mock('../src/lib/buoy.ts', async (orig) => ({ ...(await orig<typeof import('../src/lib/buoy.ts')>()), latestBuoys: vi.fn(async () => []) }))

describe('the spot reads its sea at its own handoff cell', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: T0 })
    resetFreshness()
    const store: Record<string, string> = {}
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v), removeItem: (k: string) => void delete store[k] })
  })
  afterEach(() => {
    resetFreshness()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('puts the handoff sea in `marine`, keeps the beach water temperature, and asks along the spot facing', async () => {
    const { clearSurfSeas, surfSeaHeld, surfSeaKey, watchSurfSea } = await import('../src/lib/useSurfSea.ts')
    clearSurfSeas()
    const at = { lat: 36.722, lon: -75.927 }
    const stop = watchSurfSea(surfSeaKey(at), at)
    await vi.advanceTimersByTimeAsync(100)
    const sea = surfSeaHeld(surfSeaKey(at))
    stop()
    expect(asked).toEqual([{ facing: 73 }])
    expect(sea?.handoff?.km).toBe(25)
    expect(sea?.marine?.values.wave_height).toEqual([1.5, 1.5])
    expect(sea?.marine?.values.sea_surface_temperature).toEqual([10, 10])
    expect(sea?.buoyAsked).toBe(true)
  })
})
