/*
 * WHAT THE SURF PAGE v2 READS (Batch N, Section 1), all through the fetchers
 * the old Surf page and the home already use, so nothing new is asked:
 *
 *   marine   Open-Meteo Marine, the week (fetchMarine, the weather store)
 *   wind     the briefing's wind, the week (fetchBriefWind, the same store)
 *   facing   which way the beach faces (the map's sea polygons)
 *   factor   the region's beach factor (src/core/beachFactor.ts), from the spot itself
 *   buoy     the nearest NDBC buoy on that water, its latest reading
 *            (/api/buoy, sent only a station number)
 *
 * Coordinates are rounded to 2 decimals by the fetchers; the buoy is picked
 * on the phone. Nothing about the user leaves it.
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { factorHere, jettyHere } from './beachFactorHere.ts'
import type { Shelter } from '../core/jettyFactor.ts'
import { readReports, REPORTS_CHANGED } from './fieldReportStore.ts'
import type { LatLon } from '../core/geo.ts'
import { latestBuoys, type BuoyReading } from './buoy.ts'
import { coastFacing } from './coast.ts'
import { briefWindUrl, fetchBriefWind, fetchHandoffMarine, fetchMarine, marineUrl, type Hourly } from './tideSheetData.ts'
import type { Handoff } from '../core/surfHandoff.ts'
import type { ModelSea } from './waveModels.ts'
import { freshKey, keepFresh, STALE_AFTER_MS, type Answer } from './freshness.ts'
import { weatherFetchedAt, weatherMiss } from './weatherStore.ts'

export interface SurfSea {
  /** 'loading' until the forecasts have answered (or failed). */
  status: 'loading' | 'ready'
  marine: Hourly | null
  wind: Hourly | null
  /** The beach's seaward facing, degrees; null while unknown, inland, or unavailable. */
  facing: number | null
  /** 'inland': the map has no sea here. */
  facingState: 'loading' | 'ok' | 'inland' | 'unavailable'
  buoy: BuoyReading | null
  /** Batch LIVE, Section 9A: every nearby buoy on the same water that answered, the nowcast's check on the nearest. */
  buoys?: BuoyReading[]
  /** The region's beach factor (src/core/beachFactor.ts); absent: BEACH_CAP. */
  factor?: number
  /** Batch DRONE, Section 1.3: a jetty's lee (src/core/jettyFactor.ts); absent or null on an open beach. */
  shelter?: Shelter | null
  /** Batch 3D, Section 3.2: the other wave models, for the bigger-swell watch only (src/lib/waveModels.ts); absent where the screen did not ask. */
  models?: ModelSea[]
  /** Batch SIMPLE-3, Section 0: the nearest buoy has been asked once (answered or not). */
  buoyAsked?: boolean
  /** SIMPLE-8d-1, Section 1.3: the offshore cell `marine` was read at (src/core/surfHandoff.ts); absent or null: the beach's own cell. */
  handoff?: Handoff | null
}

/** SIMPLE-8d-1, 1.3: the handoff cell's sea, with the beach cell's water temperature (the beach's water, not the open sea's). */
export function handoffSea(handoff: Hourly, beach: Hourly | null): Hourly {
  if (beach === null || beach.values.sea_surface_temperature === undefined) return handoff
  const sst = handoff.times.map((t) => {
    const i = beach.times.indexOf(t)
    return i < 0 ? null : (beach.values.sea_surface_temperature[i] ?? null)
  })
  return { times: handoff.times, values: { ...handoff.values, sea_surface_temperature: sst } }
}

/** Batch SIMPLE-3, Section 0: the forecasts, the facing and the buoy have each answered (or said why not): the surf can be called without a second, different answer coming. */
export const seaSettled = (s: SurfSea): boolean => s.status === 'ready' && s.facingState !== 'loading' && s.buoyAsked === true

const EMPTY: SurfSea = {
  status: 'loading',
  marine: null,
  wind: null,
  facing: null,
  facingState: 'loading',
  buoy: null,
}

/*
 * ONE SEA PER SPOT (Batch SIMPLE-3, Section 0). Each screen's useSurfSea kept
 * its own copy and asked on its own, so the home mounted again (Back from a
 * page, the spot search closed) started from nothing: the size was read with
 * no facing and no buoy for a second ("4–6 ft Fun"), then again with them
 * ("3–4 ft Rideable"). What has answered for a spot lives here, once; a
 * screen opened later reads it at once, and `settled` says when the
 * forecasts, the facing and the buoy have all answered (or said why not).
 */
const seas = new Map<string, SurfSea>()
const seaListeners = new Set<() => void>()
let seaVersion = 0
function putSea(key: string, patch: Partial<SurfSea>): void {
  seas.set(key, { ...(seas.get(key) ?? EMPTY), ...patch })
  seaVersion += 1
  for (const l of [...seaListeners]) l()
}
const subscribeSea = (l: () => void) => {
  seaListeners.add(l)
  return () => seaListeners.delete(l)
}
const seaNowVersion = () => seaVersion
/** For tests. */
export function clearSurfSeas(): void {
  seas.clear()
  seaVersion += 1
}
export function putSurfSea(spot: LatLon, patch: Partial<SurfSea>): void {
  putSea(`${spot.lat.toFixed(3)},${spot.lon.toFixed(3)}`, patch)
}

/** For tests: what the store holds for a key. */
export const surfSeaHeld = (key: string): SurfSea | null => seas.get(key) ?? null

/** The store's key for a spot, and its freshness key (src/lib/freshness.ts) for the Surf tile's age. */
export const surfSeaKey = (spot: LatLon): string => `${spot.lat.toFixed(3)},${spot.lon.toFixed(3)}`
export const surfSeaFresh = (spot: LatLon): string => freshKey('surf-sea', surfSeaKey(spot))

/*
 * Batch SIMPLE-4, Section 1.1: the spot's sea, kept fresh by the one rule
 * (src/lib/freshness.ts): on open, on return to the app, every 10 minutes,
 * 5, 20 and 60 s after a failure, on Retry. Before, it was asked once per
 * weather epoch and, once every part had answered, never again in the
 * session (Surf "2 h ago" on 30 Nov). What arrived stays on screen; a later
 * try never puts an empty answer over a good one. The asking is the spot's,
 * not the screen's.
 */
/*
 * POLISH-3b, 1: 15 s, the station's wait too (src/lib/useStationObs.ts FACING_WAIT_MS). Without the facing
 * the sea is the beach's own cell, not the offshore handoff cell (SIMPLE-8d-1, 1.3), a band or more under it
 * (src/components/freshInstall3b.test.tsx: 2–3 ft where the handoff says 3–4); a facing that did not come is asked again
 * on the back-off (src/lib/freshness.ts), not in ten minutes.
 */
const FACING_WAIT_MS = 15_000
export function watchSurfSea(key: string, at: LatLon): () => void {
  return keepFresh(
    'surf-sea',
    key,
    async (): Promise<Answer> => {
      const put = (patch: Partial<SurfSea>) => putSea(key, patch)
      const fresh = { maxAgeMs: STALE_AFTER_MS, wait: true }
      const [m, w] = await Promise.all([fetchMarine(at, fresh).catch(() => null), fetchBriefWind(at, fresh).catch(() => null)])
      /* SIMPLE-8d-1, 1.3: once the handoff cell has answered, the beach cell's sea never goes back over it (one answer, not two). */
      const keepHandoff = seas.get(key)?.handoff != null
      put({ status: 'ready', ...(m === null || keepHandoff ? {} : { marine: m.value }), ...(w === null ? {} : { wind: w }) })
      const before = seas.get(key)
      let facing: number | null | undefined = before?.facingState === 'ok' || before?.facingState === 'inland' ? (before?.facing ?? null) : undefined
      if (facing === undefined) {
        /* Batch SIMPLE-5, Section 0: at most FACING_WAIT_MS, so a slow map lookup cannot hold the sea's answer past the engine's deadline; asked again next time. */
        const f = await Promise.race([coastFacing(at).catch(() => 'unavailable' as const), new Promise<'unavailable'>((r) => setTimeout(() => r('unavailable'), FACING_WAIT_MS))])
        if (f !== 'unavailable') facing = f === 'inland' ? null : Math.round(f.facing)
        put({
          facing: facing ?? null,
          facingState: f === 'inland' ? 'inland' : f === 'unavailable' ? 'unavailable' : 'ok',
        })
      }
      /* SIMPLE-8d-1, Section 1.3: the sea read at the spot's own offshore handoff cell, out of the coastal cell that dissipated it (measurements/2026-12-12-big-swell.md). Unanswered: the beach cell's stays. */
      if (facing !== undefined && facing !== null) {
        const h = await fetchHandoffMarine(at, facing, fresh).catch(() => null)
        if (h !== null) put({ marine: handoffSea(h.value.marine, m?.value ?? seas.get(key)?.marine ?? null), handoff: h.value.handoff })
      }
      const all = await latestBuoys(at, facing ?? null).catch(() => null)
      const buoy = all === null ? null : (all[0] ?? null)
      const buoyLost = buoy === null || (buoy.status === 'none' && buoy.reason === "The buoy didn't load.")
      /* A lost buoy never replaces one that answered. */
      if (!buoyLost || !(seas.get(key)?.buoy?.status === 'ok')) put({ buoy, buoys: all ?? [] })
      put({ buoyAsked: true })
      const windAt = weatherFetchedAt(briefWindUrl(at))
      const seaAt = weatherFetchedAt(marineUrl(at)) ?? (m?.savedAt == null ? null : Date.parse(m.savedAt))
      const times = [windAt, seaAt].filter((t): t is number => t !== null && Number.isFinite(t))
      const dataAt = times.length === 0 ? null : Math.min(...times)
      if (m === null && seas.get(key)?.marine == null) return { ok: false, reason: weatherMiss(marineUrl(at)) ?? "The sea forecast didn't load.", dataAt }
      if (w === null && seas.get(key)?.wind == null) return { ok: false, reason: weatherMiss(briefWindUrl(at)) ?? "The wind forecast didn't load.", dataAt }
      if (dataAt !== null && Date.now() - dataAt > STALE_AFTER_MS) return { ok: false, reason: weatherMiss(marineUrl(at)) ?? weatherMiss(briefWindUrl(at)) ?? 'Could not get a newer sea forecast.', dataAt }
      if (seas.get(key)?.facingState === 'unavailable') return { ok: false, reason: "The coast map didn't load.", dataAt }
      return { ok: true, dataAt: dataAt ?? Date.now() }
    },
    { weather: true },
  )
}

export function useSurfSea(spot: LatLon | null): SurfSea {
  const lat = spot?.lat ?? null
  const lon = spot?.lon ?? null
  const key = lat === null || lon === null ? null : surfSeaKey({ lat, lon })
  const version = useSyncExternalStore(subscribeSea, seaNowVersion, seaNowVersion)

  useEffect(() => (key === null || lat === null || lon === null ? undefined : watchSurfSea(key, { lat, lon })), [key, lat, lon])

  /* The spot's factor: your reports here, else the region's; read again when a report is saved. */
  const [reports, setReports] = useState(readReports)
  useEffect(() => {
    const on = () => setReports(readReports())
    window.addEventListener(REPORTS_CHANGED, on)
    return () => window.removeEventListener(REPORTS_CHANGED, on)
  }, [])
  const factor = useMemo(() => (lat === null || lon === null ? undefined : factorHere({ lat, lon }, reports)), [lat, lon, reports])
  const shelter = useMemo(() => (lat === null || lon === null ? null : (jettyHere({ lat, lon })?.shelter ?? null)), [lat, lon])
  const v = key === null ? EMPTY : (seas.get(key) ?? EMPTY)
  return useMemo(() => (factor === undefined ? v : { ...v, factor, shelter }), [v, factor, shelter, version]) // eslint-disable-line react-hooks/exhaustive-deps
}
