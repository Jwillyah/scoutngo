import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NearReading, NearStation } from '../src/lib/nearWind.ts'

/*
 * POLISH-3b, 1: THE NOW STATION ON A FRESH INSTALL (25 Dec 11:30, Sandbridge,
 * the app deleted and added again). The store waited 4 s for the beach's
 * facing, which reads the map's sea polygons; a fresh install has none on the
 * phone, so the lookup ran past 4 s and the facing read null, as if inland.
 * Then nearWind was asked without the coast (no coastal station added), the
 * picker's coast-first order did not run (atCoast false), the inland airport
 * (an api.weather.gov report) was picked, written to scoutngo.windStation.v1,
 * and held for half an hour (src/core/stationPick.ts PICK_HOLD_MS) even after
 * the facing came in. The surf leaned its wind to it.
 *
 * Proven below with the store itself (src/lib/useStationObs.ts), the coast's
 * lookup and the stations' answers stubbed; nothing reaches a live host.
 */
const NOW = Date.UTC(2026, 11, 25, 16, 30)
/* Virginia Beach, North End: on the ocean, not within 500 m of a listed surf spot, so its facing needs the map. */
const SPOT = { lat: 36.88, lon: -75.981 }
const KNTU: NearStation = { kind: 'airport', id: 'KNTU', label: 'Oceana airport', name: 'Oceana', km: 9 }
const CAPE_HENRY: NearStation = { kind: 'coastal', id: '8638901', label: 'CBBT', name: 'Chesapeake Bay Bridge Tunnel', km: 14 }
const reading = (station: NearStation, kt: number, fromDeg: number): NearReading => ({ station, at: new Date(NOW - 6 * 60_000), kt, gustKt: null, fromDeg, sky: null, visMi: null })

let facingAfterMs = 20_000
const nearAsks: boolean[] = []
vi.mock('../src/lib/coast.ts', async (orig) => ({
  ...(await orig<object>()),
  coastFacing: () => new Promise((done) => setTimeout(() => done({ facing: 95, byCircle: 95, byNearest: 95, side: 'open', beachAt: SPOT }), facingAfterMs)),
}))
vi.mock('../src/lib/nearWind.ts', async (orig) => ({
  ...(await orig<object>()),
  nearWind: async (_at: unknown, _now: Date, _f: unknown, coastal = false) => {
    nearAsks.push(coastal)
    const stations = coastal ? [KNTU, CAPE_HENRY] : [KNTU]
    const readings = coastal ? [reading(KNTU, 8, 300), reading(CAPE_HENRY, 14, 320)] : [reading(KNTU, 8, 300)]
    return { stations, readings, best: readings[readings.length - 1] }
  },
}))

const { CHOICE_KEY, FACING_WAIT_MS, facingOf, spotKeyOf, stationObsAnswered, stationObsHeld, watchStationObs } = await import('../src/lib/useStationObs.ts')
const { resetFreshness } = await import('../src/lib/freshness.ts')

let store: Record<string, string> = {}
beforeEach(() => {
  vi.useFakeTimers({ now: NOW })
  resetFreshness()
  nearAsks.length = 0
  store = {}
  vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v), removeItem: (k: string) => void delete store[k] })
})
afterEach(() => {
  resetFreshness()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
const kept = () => JSON.parse(store[CHOICE_KEY] ?? '{}')[spotKeyOf(SPOT)]?.id ?? null

describe('the facing: 15 s, and late is not inland', () => {
  it('waits 15 s (it was 4)', () => {
    expect(FACING_WAIT_MS).toBe(15_000)
  })
  it('a lookup past the wait is unknown, with the lookup still running; inland is an answer', async () => {
    const slow = facingOf(SPOT, () => new Promise((d) => setTimeout(() => d({ facing: 95, byCircle: 95, byNearest: 95 }), 20_000)))
    await vi.advanceTimersByTimeAsync(FACING_WAIT_MS)
    const r = await slow
    expect(r.known).toBe(false)
    await vi.advanceTimersByTimeAsync(5_000)
    if (!r.known) expect(await r.late).toBe(95)
    const inland = await facingOf(SPOT, async () => 'inland')
    expect(inland).toEqual({ facing: null, known: true })
  })
})

describe('a fresh install, the coast map late', () => {
  it('the skeleton stays while the facing is awaited, up to 15 s', async () => {
    facingAfterMs = 10_000
    const stop = watchStationObs(SPOT)
    await vi.advanceTimersByTimeAsync(9_000)
    expect(stationObsAnswered(SPOT)).toBe(false)
    await vi.advanceTimersByTimeAsync(2_000)
    expect(stationObsAnswered(SPOT)).toBe(true)
    /* In within the wait: the coast was asked, and its station picked and kept. */
    expect(nearAsks).toEqual([true])
    expect(stationObsHeld(SPOT)?.id).toBe(CAPE_HENRY.id)
    expect(stationObsHeld(SPOT)?.facingKnown).toBe(true)
    expect(kept()).toBe(CAPE_HENRY.id)
    stop()
  })
})

describe('the coast map later than 15 s', () => {
  it('the airport picked without the facing is shown, flagged, never kept; when the facing lands the pick is made again, the coast first', async () => {
    facingAfterMs = 25_000
    const SPOT2 = { lat: 36.85, lon: -75.97 }
    const stop = watchStationObs(SPOT2)
    await vi.advanceTimersByTimeAsync(FACING_WAIT_MS + 100)
    expect(nearAsks).toEqual([false])
    expect(stationObsHeld(SPOT2)?.id).toBe(KNTU.id)
    expect(stationObsHeld(SPOT2)?.facingKnown).toBe(false)
    /* Not on the phone: a fresh install's half-hour hold would have kept KNTU over Cape Henry. */
    expect(JSON.parse(store[CHOICE_KEY] ?? '{}')[spotKeyOf(SPOT2)]).toBeUndefined()
    await vi.advanceTimersByTimeAsync(25_000)
    expect(nearAsks).toEqual([false, true])
    expect(stationObsHeld(SPOT2)?.id).toBe(CAPE_HENRY.id)
    expect(stationObsHeld(SPOT2)?.facingKnown).toBe(true)
    expect(JSON.parse(store[CHOICE_KEY] ?? '{}')[spotKeyOf(SPOT2)]?.id).toBe(CAPE_HENRY.id)
    stop()
  })
})

describe('the surf never leans to an airport picked without the facing', () => {
  it('src/lib/useSurfNow.ts drops it before the lean', async () => {
    const { readFileSync } = await import('node:fs')
    const s = readFileSync('src/lib/useSurfNow.ts', 'utf8')
    expect(s).toMatch(/nearAny\.kind === 'airport' && nearAny\.facingKnown === false/)
  })
})
