import { retrying } from './retrying.ts'
import { useEffect, useSyncExternalStore } from 'react'
import type { LatLon } from '../core/geo.ts'
import { nearestStation, STATION_USABLE_KM, type TideExtreme, type TideStation } from '../core/tide.ts'
import { isOceanSpot, tideStationOrder } from '../core/tideWater.ts'
import { fetchPredictions, fetchStations, storedStations, type TidePredictions } from './noaa.ts'
import { fetchModelTide, savedMonthExtremes } from './tideSheetData.ts'
import { MODEL_TIDE_ON, modelTideTurns, modelTideWanted, MODEL_TIDE_NAME } from '../core/modelTide.ts'
import { coastFacing } from './coast.ts'
import { isUsOnlySourceAvailableAt, OUTSIDE_US_WORDS } from '../core/usOnly.ts'

/**
 * Tide for the venue, or a plain statement of why there is none.
 *
 * EVERY FAILURE IS A STATE, not a blank. Inland venues have no station, NOAA
 * goes down, a station publishes nothing for a date. Each of those is something
 * the shooter should be told in words, because a silent empty panel reads as a
 * bug and invites the assumption that tide does not matter here.
 */
export type TideInfo =
  | { status: 'idle' }
  /** `waited`: still asking TIDE_WAIT_MS after the ask began (SIMPLE-8d-2c 1): every screen then says NO_TIDE_STATION (tideNoneWords). */
  | { status: 'loading'; waited?: true }
  | {
      status: 'ok'
      station: TideStation
      distanceKm: number
      /** True when the station is further than STATION_LOCAL_KM but still usable. */
      distant: boolean
      predictions: TidePredictions
    }
  /**
   * SIMPLE-8d-1e 4: no NOAA station within MODEL_TIDE_KM, so the turns are
   * Open-Meteo Marine's sea level (src/core/modelTide.ts), said "model tide ·
   * approx" wherever they are shown. Heights are above mean sea level, not MLLW.
   */
  | { status: 'model'; extremes: TideExtreme[]; nearestKm: number | null }
  /** A station exists but is too far to describe this water. */
  | { status: 'no-station'; nearestKm: number; nearestName: string }
  | { status: 'unavailable'; reason: string; waited?: true }

/** The coast's answer is waited on at most this long before the station is chosen. */
export const COAST_WAIT_MS = 4000
const spotKey = (p: LatLon) => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`
const beaches = new Map<string, Promise<LatLon | null>>()
/** The ocean beach a sound-side pin takes its tide from, or null: one answer per spot for every screen. */
export function beachFor(at: LatLon): Promise<LatLon | null> {
  const k = spotKey(at)
  const had = beaches.get(k)
  if (had !== undefined) return had
  const p = Promise.race([
    coastFacing(at)
      .then((c) => (typeof c === 'object' && c.side === 'island' && c.beachAt !== undefined ? c.beachAt : null))
      .catch(() => null),
    new Promise<null>((done) => setTimeout(() => done(null), COAST_WAIT_MS)),
  ])
  beaches.set(k, p)
  return p
}
/** The station a spot's tide comes from, once one has answered: the home, the map and the Tide page say the same. */
const chosen = new Map<string, string>()
export const chosenFor = (at: LatLon): string | null => chosen.get(spotKey(at)) ?? null

/** How many stations to try before giving up. See the loop below. */
export const STATION_ATTEMPTS = 3

/**
 * SIMPLE-8, 1.1: a month of turns saved on this phone for the spot's station,
 * read at once (never asked): the station useTide answered with when it has,
 * else the one the spot used before, else the spot's station order from the
 * list this phone holds (src/core/tideWater.ts tideStationOrder). Null when
 * none is saved. The home's Tide tile shows it while the month is on its way.
 */
export function savedTideNear(at: LatLon, stationId: string | null, from: Date): TideExtreme[] | null {
  const list = storedStations()
  const ids = [stationId, chosenFor(at), ...(list === null ? [] : tideStationOrder(at, list, STATION_ATTEMPTS).map((c) => c.station.id))]
  for (const id of [...new Set(ids)]) {
    if (id === null) continue
    const saved = savedMonthExtremes(id, from)
    if (saved !== null) return saved.value
  }
  return null
}

/*
 * ONE TIDE PER SPOT AND DAY (Batch SIMPLE-3, Section 0). Every screen's
 * useTide asked again from 'loading' on each mount, so the home mounted again
 * (Back from a page, the spot search closed) said "Tide —" for a few seconds
 * while the Surf page beside it had the table. The answer is kept here, once
 * per spot and day, for every screen; the asking belongs to the spot, not to
 * the screen that happened to ask first.
 */
const tides = new Map<string, TideInfo>()
const tideListeners = new Set<() => void>()
let tideVersion = 0
/*
 * SIMPLE-8d-2c 1: THE ONE WAIT. A spot's tide still being asked TIDE_WAIT_MS
 * after its ask began (or asked again after a failure) is said "No tide
 * station nearby" on every screen, never "Asking for the tide…" for ever. One
 * timer per spot and day, here, for every screen: not a timer per screen.
 */
export const TIDE_WAIT_MS = 5000
const waitedKeys = new Set<string>()
const stillWaiting = (t: TideInfo | undefined): t is Extract<TideInfo, { status: 'loading' | 'unavailable' }> => t !== undefined && (t.status === 'loading' || t.status === 'unavailable')
function putTide(key: string, given: TideInfo): void {
  const info = waitedKeys.has(key) && stillWaiting(given) ? { ...given, waited: true as const } : given
  tides.set(key, info)
  if (tides.size > 24) tides.delete(tides.keys().next().value as string)
  tideVersion += 1
  for (const l of [...tideListeners]) l()
}
const subscribeTide = (l: () => void) => {
  tideListeners.add(l)
  return () => tideListeners.delete(l)
}
const tideNow = () => tideVersion
/** For tests. */
export function clearTides(): void {
  tides.clear()
  waitedKeys.clear()
  tideVersion += 1
}

/**
 * Batch SIMPLE-5, addendum B1: NOAA's stations are the US's. Outside it the
 * answer is this, at once, in words ("Tide: no station data here"), and NOAA
 * is not asked: never a wait, never the nearest US station an ocean away.
 */
export function tideOutsideUs(lat: number, lon: number): TideInfo | null {
  return isUsOnlySourceAvailableAt('noaa-tide', lat, lon) ? null : { status: 'unavailable', reason: OUTSIDE_US_WORDS['noaa-tide'] }
}

function askTide(key: string, lat: number, lon: number, shootAt: Date): void {
  if (tides.has(key)) return
  if (tideOutsideUs(lat, lon) !== null) return
  const setInfo = (info: TideInfo) => putTide(key, info)
  setInfo({ status: 'loading' })
  setTimeout(() => {
    const t = tides.get(key)
    if (!stillWaiting(t)) return
    waitedKeys.add(key)
    putTide(key, t)
  }, TIDE_WAIT_MS)
  /* Asked again after a failure (src/lib/retrying.ts): true is finished, false is try again. */
  retrying(async () => {
    const stations = await fetchStations()
    if (stations.status !== 'ok') {
      setInfo({ status: 'unavailable', reason: stations.reason })
      return false
    }

    /*
     * Batch MAP2, Section 2: the open coast first among the nearest (a spot on the beach, not up a creek).
     * Batch Beach, Section 1: from the ocean beach, when the spot is on a barrier island's sound side (above).
     */
    /*
     * SIMPLE-8d-1e 4: no NOAA station within MODEL_TIDE_KM of the spot, the
     * model's sea level instead. Within it, always NOAA's, never the model;
     * and if the model has nothing, the old road below (a distant station, or
     * none near).
     */
    const closest = nearestStation({ lat, lon }, stations.stations)
    const nearKm = closest?.distanceKm ?? null
    if (MODEL_TIDE_ON && modelTideWanted(nearKm)) {
      const model = await fetchModelTide({ lat, lon })
      const extremes = model === null ? [] : modelTideTurns(model.value.times, model.value.values[MODEL_TIDE_NAME])
      if (extremes.length > 0) {
        setInfo({ status: 'model', extremes, nearestKm: nearKm })
        return true
      }
    }
    /* SIMPLE-8d-2, 0.2: the model off, no NOAA station within MODEL_TIDE_KM is no tide station nearby, said on every screen (tideNoneWords); never a wait for NOAA. */
    if (!MODEL_TIDE_ON && closest !== null && modelTideWanted(nearKm)) {
      setInfo({ status: 'no-station', nearestKm: closest.distanceKm, nearestName: closest.station.name })
      return true
    }

    const beach = await beachFor({ lat, lon })
    const from = beach ?? { lat, lon }
    const spot = spotKey({ lat, lon })
    /* SIMPLE-7b, item 4: then the station on the same water (src/core/tideWater.ts): Sewells Point for the Norfolk harbour. */
    /* SIMPLE-8d-2g 4d: an ocean spot (a surf spot or an east-facing beach, src/core/tideWater.ts isOceanSpot) reads an open-coast station when one is near. */
    const ordered = tideStationOrder(from, stations.stations, STATION_ATTEMPTS, isOceanSpot({ lat, lon }))
    const was = chosen.get(spot)
    const candidates = was === undefined ? ordered : [...ordered.filter((c) => c.station.id === was), ...ordered.filter((c) => c.station.id !== was)]
    const nearest = candidates[0]
    if (nearest === undefined) {
      setInfo({ status: 'unavailable', reason: 'NOAA listed no tide stations.' })
      return true
    }
    if (nearest.proximity === 'none') {
      setInfo({
        status: 'no-station',
        nearestKm: nearest.distanceKm,
        nearestName: nearest.station.name,
      })
      return true
    }

    /*
     * Nearest AND active. The closest station may publish nothing against the
     * MLLW datum, which is not a reason to tell a waterfront venue it has no
     * tide, so the next few are tried in order. Bounded, because this is a
     * shared public service and a venue with three dead stations around it is
     * genuinely a venue without usable predictions.
     */
    let lastReason = 'No nearby station published predictions for this date.'
    let unreachable = false
    for (const candidate of candidates) {
      if (candidate.proximity === 'none') break
      const predictions = await fetchPredictions(candidate.station.id, shootAt)
        if (predictions.status === 'ok') {
        chosen.set(spot, candidate.station.id)
        setInfo({
          status: 'ok',
          station: candidate.station,
          distanceKm: candidate.distanceKm,
          distant: candidate.proximity === 'distant',
          predictions: predictions.predictions,
        })
        return true
      }
      lastReason = predictions.reason
      if (predictions.status === 'unavailable' && predictions.unreachable === true) unreachable = true
    }
    setInfo({ status: 'unavailable', reason: lastReason })
    /* A station that publishes nothing will publish nothing on a second ask; a dropped request might answer. */
    return !unreachable
  })
}

/** For tests: the spot's answer, asked as useTide asks it, once it is no longer loading. */
export function tideAnswer(at: LatLon, shootAt: Date): Promise<TideInfo> {
  const key = `${spotKey(at)},${shootAt.toISOString().slice(0, 10)}`
  const out = tideOutsideUs(at.lat, at.lon)
  if (out !== null) return Promise.resolve(out)
  return new Promise((done) => {
    const check = () => {
      const t = tides.get(key)
      if (t === undefined || t.status === 'loading') return false
      tideListeners.delete(check)
      done(t)
      return true
    }
    tideListeners.add(check)
    askTide(key, at.lat, at.lon, shootAt)
    check()
  })
}

export function useTide(venue: LatLon | null, shootAt: Date | null): TideInfo {
  /* Primitives, so a new object identity each render does not refetch. */
  const lat = venue?.lat ?? null
  const lon = venue?.lon ?? null
  const dayKey = shootAt === null ? null : shootAt.toISOString().slice(0, 10)
  const key = lat === null || lon === null || dayKey === null ? null : `${spotKey({ lat, lon })},${dayKey}`
  useSyncExternalStore(subscribeTide, tideNow, tideNow)

  /*
   * Batch Beach, Section 1: a pin on a barrier island's sound side takes its
   * tide from the ocean beach (src/lib/coast.ts). Batch CORE, Section 3.2: the
   * coast's answer is awaited (at most COAST_WAIT_MS, shared by every screen,
   * beachFor) before the station is chosen, and the station chosen for a spot
   * is the one every screen uses (chosenFor). On 15 Nov the map said "Low
   * 5:52p" (Rudee Heights, 8639214) and the home "Low 9:15 PM" (Buchanan
   * Creek entrance, 8638854) for one spot: two stations, each right for itself.
   *
   * shootAt is intentionally not a dependency: only the DAY changes which
   * predictions are needed, and depending on the instant would refetch on
   * every drag of the time scrubber.
   */
  useEffect(() => {
    if (key === null || lat === null || lon === null || shootAt === null) return
    askTide(key, lat, lon, shootAt)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  if (key === null || lat === null || lon === null) return { status: 'idle' }
  return tideOutsideUs(lat, lon) ?? tides.get(key) ?? { status: 'loading' }
}

/** What every screen says where there is no tide station within MODEL_TIDE_KM (SIMPLE-8d-2, 0.2). */
export const NO_TIDE_STATION = 'No tide station nearby'

/** True when the spot's tide is still being asked (or asked again) TIDE_WAIT_MS after the ask began. */
export const tideWaited = (tide: TideInfo): boolean => stillWaiting(tide) && tide.waited === true

/**
 * THE WORDS WHERE THERE IS NO TIDE TO SHOW (SIMPLE-8d-2, 0.2), one selector
 * for every screen: no station nearby says so (and, given `away`, how far the
 * closest is); so does a spot outside the US, where NOAA has no station and is
 * never asked (SIMPLE-8d-2c 1: Bali's surf page said "Asking for the tide…"
 * for ever); NOAA's own failure says its reason (unless `reason` is false);
 * still asking says the screen's own `waiting` words, and "No tide station
 * nearby" once the wait has passed TIDE_WAIT_MS (tideWaited). A model status
 * (off, src/core/modelTide.ts MODEL_TIDE_ON) has no NOAA station nearby either.
 */
export function tideNoneWords(tide: TideInfo, o: { waiting: string; reason?: boolean; away?: (km: number) => string }): string {
  if (tide.status === 'no-station') return o.away === undefined ? NO_TIDE_STATION : `${NO_TIDE_STATION}. The closest, ${tide.nearestName}, is ${o.away(tide.nearestKm)} away.`
  if (tide.status === 'model') return NO_TIDE_STATION
  if (tide.status === 'unavailable' && tide.reason === OUTSIDE_US_WORDS['noaa-tide']) return NO_TIDE_STATION
  if (tide.status === 'unavailable' && o.reason !== false) return tide.reason
  if (tideWaited(tide)) return NO_TIDE_STATION
  return o.waiting
}

/** How far a station may be and still be shown at all. Re-exported for the UI. */
export { STATION_USABLE_KM }
