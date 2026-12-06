/*
 * THE REAL CHECK ON THE SURF FORECAST: the nearest NDBC buoy's latest waves.
 *
 * The phone picks the buoy from the list baked into the app (src/data/ndbc.ts)
 * and sends only its number to api/buoy.ts, which reads NDBC's public file
 * (NDBC sends no CORS header, so a browser cannot read it directly). The
 * venue never leaves the phone for this.
 */
import { NDBC_BUOYS } from '../data/ndbc.ts'
import { nearestSites, type BuoyAnswer, type BuoySite } from '../core/buoyBoard.ts'
import type { LatLon } from '../core/geo.ts'
import { reportNetwork } from './netState.ts'

export const BUOY_ENDPOINT = '/api/buoy'
/*
 * WHICH BUOYS (Batch H, 2 Nov: match what Surfline shows near Virginia Beach,
 * 44099 Cape Henry, 44087 Thimble Shoal, 44014 offshore, 44100 and 44056 at
 * Duck). Within BUOY_WITHIN_KM, and on the water the beach faces: the bearing
 * from the venue to the buoy within SAME_WATER_DEG of the beach's facing
 * (src/lib/coast.ts). Thimble Shoal sits in the mouth of the Chesapeake, north-
 * west of an east-facing ocean beach, so it is left out there; from a beach
 * facing the bay it is the one. The nearest BUOYS_SHOWN of what is left.
 */
export const BUOY_WITHIN_KM = 150
export const SAME_WATER_DEG = 90
export const BUOYS_SHOWN = 3

export type BuoyPick = BuoySite

/** The nearest buoys facing the same water; with no facing known, the nearest (the arithmetic: src/core/buoyBoard.ts). */
export function nearestBuoys(venue: LatLon, count = BUOYS_SHOWN, facingDeg: number | null = null): BuoyPick[] {
  return nearestSites(NDBC_BUOYS, venue, count, facingDeg, BUOY_WITHIN_KM, SAME_WATER_DEG)
}

/** The swell and the wind waves apart, from the buoy's .spec file (api/buoy.ts). Null fields were missing there. */
export interface BuoySplit {
  swellM: number | null
  swellS: number | null
  swellFrom: string | null
  windWaveM: number | null
  windWaveS: number | null
  windWaveFrom: string | null
}

export type BuoyReading =
  | {
      status: 'ok'
      buoy: BuoyPick
      at: Date
      waveM: number
      periodS: number | null
      fromDeg: number | null
      split: BuoySplit | null
      /** The water's temperature from the same file, with its own time (SIMPLE-5 F2); null where the buoy has no sensor or it read MM. */
      water?: { at: Date; c: number } | null
    }
  | { status: 'none'; reason: string }

interface BuoyBody {
  status?: string
  at?: string
  waveM?: number
  periodS?: number | null
  fromDeg?: number | null
  spec?: (BuoySplit & { at?: string }) | null
  water?: { at?: string; c?: number } | null
}

/*
 * Batch Map A3 (9 Nov, LTE: "The buoy didn't load"): the buoy was asked once,
 * with no time limit, so a request lost on a flaky link waited for the
 * browser's own minute and then gave up. Now each try has BUOY_TIMEOUT_MS,
 * and a try that gets no answer is made again after BUOY_RETRY_MS, twice.
 */
export const BUOY_TIMEOUT_MS = 8000
export const BUOY_RETRY_MS = [2000, 6000] as const

/** POST to /api/buoy with a time limit, again on no answer (an HTTP answer is not retried). `tries` 1 asks once. */
export async function postBuoy(
  station: string,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  fetchImpl: typeof fetch = fetch,
  tries: number = BUOY_RETRY_MS.length + 1,
): Promise<Response> {
  for (let i = 0; ; i += 1) {
    try {
      return await fetchImpl(BUOY_ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ station }), signal: AbortSignal.timeout(BUOY_TIMEOUT_MS) })
    } catch (error) {
      const after = BUOY_RETRY_MS[i]
      if (after === undefined || i + 1 >= tries) throw error
      await wait(after)
    }
  }
}

export type OkBuoyReading = Extract<BuoyReading, { status: 'ok' }>

/** /api/buoy's JSON as a reading, or why there is none. The water and the swell split only where the buoy sent them. */
export function readBuoyBody(buoy: BuoyPick, body: BuoyBody): BuoyReading {
  if (body.status === 'ok' && typeof body.waveM === 'number' && typeof body.at === 'string') {
    const sp = body.spec ?? null
    const split =
      sp === null || (sp.swellM == null && sp.windWaveM == null)
        ? null
        : { swellM: sp.swellM ?? null, swellS: sp.swellS ?? null, swellFrom: sp.swellFrom ?? null, windWaveM: sp.windWaveM ?? null, windWaveS: sp.windWaveS ?? null, windWaveFrom: sp.windWaveFrom ?? null }
    const w = body.water ?? null
    const water = w !== null && typeof w.c === 'number' && Number.isFinite(w.c) && typeof w.at === 'string' ? { at: new Date(w.at), c: w.c } : null
    return { status: 'ok', buoy, at: new Date(body.at), waveM: body.waveM, periodS: body.periodS ?? null, fromDeg: body.fromDeg ?? null, split, water }
  }
  return { status: 'none', reason: `Buoy ${buoy.id} reports no waves lately.` }
}

async function askBuoy(buoy: BuoyPick): Promise<BuoyReading | 'unreachable'> {
  try {
    const response = await postBuoy(buoy.id)
    reportNetwork(true)
    return readBuoyBody(buoy, (await response.json()) as BuoyBody)
  } catch {
    reportNetwork(false)
    return 'unreachable'
  }
}

/*
 * THE BUOYS PANEL'S ASK (SIMPLE-5 addendum 5, F2): once, with BUOY_TIMEOUT_MS,
 * no retries behind the screen's back. The panel (src/core/buoyBoard.ts)
 * says "Buoys didn't answer · Retry" after BUOY_ANSWER_MS instead.
 */
export async function askBuoyOnce(buoy: BuoyPick, fetchImpl: typeof fetch = fetch): Promise<BuoyAnswer<OkBuoyReading>> {
  try {
    const response = await postBuoy(buoy.id, undefined, fetchImpl, 1)
    reportNetwork(true)
    if (!response.ok) return 'unreachable'
    const r = readBuoyBody(buoy, (await response.json()) as BuoyBody)
    return r.status === 'ok' ? { ok: r } : { none: r.reason }
  } catch {
    reportNetwork(false)
    return 'unreachable'
  }
}

/** The chosen buoys' latest readings, each on its own; the ones with waves first, nearest first. */
export async function latestBuoys(venue: LatLon, facingDeg: number | null): Promise<BuoyReading[]> {
  const buoys = nearestBuoys(venue, BUOYS_SHOWN, facingDeg)
  if (buoys.length === 0) return [{ status: 'none', reason: `No NDBC buoy within ${BUOY_WITHIN_KM} km on this water.` }]
  const got = await Promise.all(buoys.map(askBuoy))
  if (got.every((g) => g === 'unreachable')) return [{ status: 'none', reason: "The buoy didn't load." }]
  const ok = got.filter((g): g is Extract<BuoyReading, { status: 'ok' }> => g !== 'unreachable' && g.status === 'ok')
  return ok.length > 0 ? ok : [{ status: 'none', reason: 'The nearest buoys report no waves lately.' }]
}

/** The nearest buoy with a wave height lately (the Surf page's check against the forecast). */
export async function latestBuoyWaves(venue: LatLon, facingDeg: number | null = null): Promise<BuoyReading> {
  return (await latestBuoys(venue, facingDeg))[0]
}
