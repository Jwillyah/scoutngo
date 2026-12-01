/*
 * THE TIDE STATION'S OBSERVED WATER LEVEL, NOW (Batch SIMPLE-4, Section 4.1).
 *
 * Asked only in storm mode, of the station the app already takes its tide
 * predictions from (src/lib/useTide.ts), through the same CO-OPS datagetter
 * as the predictions (src/lib/noaa.ts PREDICTIONS_URL, APPLICATION): only the
 * station id leaves the phone. The arithmetic (observed minus predicted, the
 * freshness rule, the words) is src/core/stormFacts.ts.
 *
 * A station that measures nothing (a subordinate station: predictions only)
 * answers HTTP 200 with an error body; that is null, and the screen says
 * nothing.
 */
import { useEffect, useState } from 'react'
import type { WaterObs } from '../core/stormFacts.ts'
import { APPLICATION, parseNoaaTime, PREDICTIONS_URL, TIMEOUT_MS } from './noaa.ts'

/** One ask per station this often while a screen shows it: CO-OPS measures every six minutes. */
export const WATER_ASK_EVERY_MS = 6 * 60_000

export function waterLevelUrl(stationId: string): string {
  const p = new URLSearchParams({ product: 'water_level', application: APPLICATION, date: 'latest', datum: 'MLLW', station: stationId, time_zone: 'gmt', units: 'english', format: 'json' })
  return `${PREDICTIONS_URL}?${p.toString()}`
}

/** CO-OPS's latest water level: `{ data: [{ t: "2026-11-30 20:42", v: "3.123" }] }`, feet MLLW, GMT. Null for an error body or no number. */
export function parseWaterLevel(body: unknown): WaterObs | null {
  const row = (body as { data?: { t?: unknown; v?: unknown }[] } | null)?.data?.[0]
  if (row === undefined || typeof row.t !== 'string' || typeof row.v !== 'string' || row.v.trim() === '') return null
  const at = parseNoaaTime(row.t)
  const feet = Number(row.v)
  return at === null || !Number.isFinite(feet) ? null : { at, feet }
}

export async function fetchWaterLevel(stationId: string, fetchImpl: typeof fetch = fetch): Promise<WaterObs | null> {
  try {
    const r = await fetchImpl(waterLevelUrl(stationId), { signal: AbortSignal.timeout(TIMEOUT_MS) })
    return r.ok ? parseWaterLevel(await r.json()) : null
  } catch {
    return null
  }
}

/** The station's latest measured level, asked every WATER_ASK_EVERY_MS while `stationId` is set; null until it answers, or when it measures nothing. */
export function useWaterLevel(stationId: string | null): WaterObs | null {
  const [got, setGot] = useState<{ id: string; obs: WaterObs | null } | null>(null)
  useEffect(() => {
    if (stationId === null) return
    let live = true
    const ask = () => void fetchWaterLevel(stationId).then((obs) => live && setGot({ id: stationId, obs }))
    ask()
    const timer = setInterval(ask, WATER_ASK_EVERY_MS)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [stationId])
  /* An answer for another station is not this station's level. */
  return got !== null && got.id === stationId ? got.obs : null
}
