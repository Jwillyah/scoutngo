import { retrying, RETRY_AFTER_MS } from './retrying.ts'
import { useEffect, useSyncExternalStore } from 'react'
import type { LatLon } from '../core/geo.ts'
import { nearestStation, STATION_USABLE_KM, type TideExtreme, type TideSample, type TideStation } from '../core/tide.ts'
import { isOceanSpot, openCoastOrder, tideStationOrder } from '../core/tideWater.ts'
import { fetchPredictions, fetchStations, storedStations, type TidePredictions } from './noaa.ts'
import { fetchModelTide, savedMonthExtremes } from './tideSheetData.ts'
import { MODEL_TIDE_LABEL, MODEL_TIDE_ON, modelTideTurns, modelTideWanted, MODEL_TIDE_NAME } from '../core/modelTide.ts'
import { coastFacing } from './coast.ts'
import { eot20Constituents, eot20Covered, modelTideDays } from './eot20Tide.ts'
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
  /*
   * TIDES-1 4: now EOT20 summed on the phone (src/lib/eot20Tide.ts), said
   * MODEL_TIDE_LABEL wherever it is shown, with its curve. Heights are feet
   * about mean sea level, drawn as a shape and never written as a depth.
   */
  | { status: 'model'; extremes: TideExtreme[]; nearestKm: number | null; curve?: TideSample[] }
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

/** POLISH-3b, 4: what the Surf page (and a Surf home's Tide tile) says while its open-coast station has not answered; asked again by itself. */
export const OPEN_COAST_RETRYING = 'Tide unavailable, retrying'

/**
 * SIMPLE-8, 1.1: a month of turns saved on this phone for the spot's station,
 * read at once (never asked): the station useTide answered with when it has,
 * else the one the spot used before, else the spot's station order from the
 * list this phone holds (src/core/tideWater.ts tideStationOrder). Null when
 * none is saved. The home's Tide tile shows it while the month is on its way.
 */
/* POLISH-3b, 4: `openCoast`, the Surf home's tile: only the beach's open-coast station's month (src/core/tideWater.ts openCoastOrder), never a creek's. */
export function savedTideNear(at: LatLon, stationId: string | null, from: Date, openCoast = false): TideExtreme[] | null {
  const list = storedStations()
  const order = list === null ? [] : openCoast ? openCoastOrder(at, list, 1) : tideStationOrder(at, list, STATION_ATTEMPTS)
  const ids = [stationId, ...(openCoast ? [] : [chosenFor(at)]), ...order.map((c) => c.station.id)]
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
  return isUsOnlySourceAvailableAt('noaa-tide', lat, lon) || eot20Covered({ lat, lon }) ? null : { status: 'unavailable', reason: OUTSIDE_US_WORDS['noaa-tide'] }
}

/** The beach's facing for the model tide's node (src/core/eot20Tile.ts): the coast's answer, waited on at most COAST_WAIT_MS; null when none came. */
function facingFor(at: LatLon): Promise<number | null> {
  return Promise.race([
    coastFacing(at)
      .then((c) => (typeof c === 'object' && c.side !== 'enclosed' ? c.facing : null))
      .catch(() => null),
    new Promise<null>((done) => setTimeout(() => done(null), COAST_WAIT_MS)),
  ])
}

/** TIDES-1 4: EOT20's turns and curve for the spot, or null where the tiles have none (or the spot's area failed the check). */
async function eot20Tide(at: LatLon, shootAt: Date, nearestKm: number | null): Promise<TideInfo | null> {
  if (!eot20Covered(at)) return null
  const cs = await eot20Constituents(at, await facingFor(at))
  if (cs === null) return null
  const { extremes, curve } = modelTideDays(cs, shootAt)
  return extremes.length === 0 ? null : { status: 'model', extremes, curve, nearestKm }
}

/*
 * POLISH-3b, 4: an open-coast ask whose retries are spent (src/lib/retrying.ts
 * RETRY_AFTER_MS) and still says OPEN_COAST_RETRYING is asked again by the
 * next screen that shows it: "retrying" is never a state nothing will end.
 */
const openCoastAsking = new Set<string>()
const openCoastSpent = (key: string): boolean => {
  const t = tides.get(key)
  return !openCoastAsking.has(key) && t !== undefined && t.status === 'unavailable' && t.reason === OPEN_COAST_RETRYING
}

function askTide(key: string, lat: number, lon: number, shootAt: Date, openCoast = false): void {
  if (tides.has(key) && !(openCoast && openCoastSpent(key))) return
  if (tideOutsideUs(lat, lon) !== null) return
  const setInfo = (info: TideInfo) => putTide(key, info)
  if (openCoast) openCoastAsking.add(key)
  let tries = 0
  if (!tides.has(key)) setInfo({ status: 'loading' })
  setTimeout(() => {
    const t = tides.get(key)
    if (!stillWaiting(t)) return
    waitedKeys.add(key)
    putTide(key, t)
  }, TIDE_WAIT_MS)
  /* Asked again after a failure (src/lib/retrying.ts): true is finished, false is try again. */
  retrying(async () => {
    tries += 1
    const done = await attemptTide()
    if (done || tries > RETRY_AFTER_MS.length) openCoastAsking.delete(key)
    return done
  })
  async function attemptTide(): Promise<boolean> {
    /* TIDES-1 4: outside the US NOAA is never asked; EOT20 where it has the spot (tideOutsideUs let it through). */
    if (!isUsOnlySourceAvailableAt('noaa-tide', lat, lon)) {
      const model = await eot20Tide({ lat, lon }, shootAt, null)
      setInfo(model ?? { status: 'unavailable', reason: OUTSIDE_US_WORDS['noaa-tide'] })
      return true
    }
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
    /*
     * TIDES-1 4: the order is NOAA within MODEL_TIDE_KM, then EOT20, then "No
     * tide station nearby". Never the model where a NOAA station is that near.
     */
    if (modelTideWanted(nearKm)) {
      const model = await eot20Tide({ lat, lon }, shootAt, nearKm)
      if (model !== null) {
        setInfo(model)
        return true
      }
    }
    /* SIMPLE-8d-2, 0.2: the model off, no NOAA station within MODEL_TIDE_KM is no tide station nearby, said on every screen (tideNoneWords); never a wait for NOAA. */
    if (!MODEL_TIDE_ON && closest !== null && modelTideWanted(nearKm)) {
      setInfo({ status: 'no-station', nearestKm: closest.distanceKm, nearestName: closest.station.name })
      return true
    }

    /*
     * POLISH-3b, 4: THE SURF SPOT'S OWN OPEN-COAST STATION, AND ONLY IT. The
     * Surf page and a Surf home's Tide tile never fall back to a creek, bay or
     * harbour station (src/core/tideWater.ts openCoastOrder): a failed ask is
     * said "Tide unavailable, retrying" and asked again (src/lib/retrying.ts),
     * and nothing is remembered for the session but that station.
     */
    if (openCoast) {
      const own = openCoastOrder({ lat, lon }, stations.stations, 1)[0]
      if (own === undefined || own.proximity === 'none') {
        setInfo(own === undefined ? { status: 'unavailable', reason: 'NOAA listed no open-coast tide station.' } : { status: 'no-station', nearestKm: own.distanceKm, nearestName: own.station.name })
        return true
      }
      const predictions = await fetchPredictions(own.station.id, shootAt)
      if (predictions.status === 'ok') {
        setInfo({ status: 'ok', station: own.station, distanceKm: own.distanceKm, distant: own.proximity === 'distant', predictions: predictions.predictions })
        return true
      }
      setInfo({ status: 'unavailable', reason: OPEN_COAST_RETRYING })
      return false
    }

    const beach = await beachFor({ lat, lon })
    const from = beach ?? { lat, lon }
    const spot = spotKey({ lat, lon })
    /* SIMPLE-7b, item 4: then the station on the same water (src/core/tideWater.ts): Sewells Point for the Norfolk harbour. */
    /* SIMPLE-8d-2g 4d: an ocean spot (a surf spot or an east-facing beach, src/core/tideWater.ts isOceanSpot) reads an open-coast station when one is near. */
    const ordered = tideStationOrder(from, stations.stations, STATION_ATTEMPTS, isOceanSpot({ lat, lon }))
    /*
     * POLISH-3b, 4: the order's own first station, every time. A station that
     * answered only because the first failed (25 Dec: the Buchanan Creek
     * entrance) was kept for the session (`chosen`) and put first on every
     * later ask; now it is shown while the first is asked again, never kept.
     */
    const candidates = ordered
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
        const first = candidate === nearest
        if (first) chosen.set(spot, candidate.station.id)
        else chosen.delete(spot)
        setInfo({
          status: 'ok',
          station: candidate.station,
          distanceKm: candidate.distanceKm,
          distant: candidate.proximity === 'distant',
          predictions: predictions.predictions,
        })
        /* A fallback is shown, not kept: the first station is asked again (finished only when it answers). */
        return first
      }
      lastReason = predictions.reason
      if (predictions.status === 'unavailable' && predictions.unreachable === true) unreachable = true
    }
    setInfo({ status: 'unavailable', reason: lastReason })
    /* A station that publishes nothing will publish nothing on a second ask; a dropped request might answer. */
    return !unreachable
  }
}

/** For tests: the spot's answer, asked as useTide asks it, once it is no longer loading. */
export function tideAnswer(at: LatLon, shootAt: Date, openCoast = false): Promise<TideInfo> {
  const key = tideKey(at, shootAt, openCoast)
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
    askTide(key, at.lat, at.lon, shootAt, openCoast)
    check()
  })
}

/** The store's key: the spot, the day, and whether only its open-coast station is asked. */
const tideKey = (at: LatLon, day: Date, openCoast: boolean): string => `${spotKey(at)},${day.toISOString().slice(0, 10)}${openCoast ? ',coast' : ''}`

/** `openCoast` (POLISH-3b, 4): the Surf page's ask, the surf beach's own open-coast station only (askTide). */
export function useTide(venue: LatLon | null, shootAt: Date | null, openCoast = false): TideInfo {
  /* Primitives, so a new object identity each render does not refetch. */
  const lat = venue?.lat ?? null
  const lon = venue?.lon ?? null
  const key = lat === null || lon === null || shootAt === null ? null : tideKey({ lat, lon }, shootAt, openCoast)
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
    askTide(key, lat, lon, shootAt, openCoast)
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
 * (TIDES-1 4) has its own words: MODEL_TIDE_LABEL and the turns (tideTable).
 */
export function tideNoneWords(tide: TideInfo, o: { waiting: string; reason?: boolean; away?: (km: number) => string }): string {
  if (tide.status === 'no-station') return o.away === undefined ? NO_TIDE_STATION : `${NO_TIDE_STATION}. The closest, ${tide.nearestName}, is ${o.away(tide.nearestKm)} away.`
  if (tide.status === 'model') return MODEL_TIDE_LABEL
  /* POLISH-3b, 4: the open-coast station is being asked again: said so on every screen, never "no station". */
  if (tide.status === 'unavailable' && tide.reason === OPEN_COAST_RETRYING) return OPEN_COAST_RETRYING
  if (tide.status === 'unavailable' && tide.reason === OUTSIDE_US_WORDS['noaa-tide']) return NO_TIDE_STATION
  if (tide.status === 'unavailable' && o.reason !== false) return tide.reason
  if (tideWaited(tide)) return NO_TIDE_STATION
  return o.waiting
}

/**
 * THE ONE TIDE SELECTOR (TIDES-1 4): the turns and the curve every screen
 * draws, from a NOAA station or the model, and which it is. Null while there
 * is neither. `model` true: say MODEL_TIDE_LABEL, never a station, and never
 * write a height as a depth.
 */
export function tideTable(tide: TideInfo): { extremes: TideExtreme[]; curve: TideSample[]; model: boolean } | null {
  if (tide.status === 'ok') return { extremes: tide.predictions.extremes, curve: tide.predictions.curve, model: false }
  if (tide.status === 'model') return { extremes: tide.extremes, curve: tide.curve ?? [], model: true }
  return null
}

/** How far a station may be and still be shown at all. Re-exported for the UI. */
export { STATION_USABLE_KM }
