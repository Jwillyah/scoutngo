/*
 * NOAA CO-OPS: tide stations and predictions.
 *
 * Free, no key, no account, which is why it is used: adding a key would break
 * the "bring your own key, and only one" promise in README.md.
 *
 * WHAT LEAVES THE DEVICE. The venue coordinate never goes to NOAA. The station
 * list is fetched whole and the nearest station is chosen ON THIS DEVICE, so
 * NOAA learns only which station id was asked about, not where the user is. That
 * is a deliberately better position than the map tiles, which do disclose the
 * view. Recorded in README.md alongside the Esri, OSM and Anthropic notes.
 *
 * THE STATION LIST IS FETCHED ONCE. It is about two megabytes of JSON for 3,499
 * stations and it changes a few times a year, so pulling it per generate would
 * be both slow and rude. It is trimmed to the four fields this app uses and kept
 * in localStorage, which takes it to roughly a tenth of the size.
 */

import { curveFromExtremes, type CurveSource, type TideExtreme, type TideSample, type TideStation } from '../core/tide.ts'
import { readForecast, saveForecast, tideKey, type Provenance } from './savedForecast.ts'
import { reportNetwork } from './netState.ts'

export const STATIONS_URL =
  'https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=tidepredictions'
export const PREDICTIONS_URL = 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter'

/** NOAA asks callers to identify themselves. */
export const APPLICATION = 'scoutngo'

/* v2 (SIMPLE-7b, item 4): each station keeps NOAA's reference_id, the water it is on (src/core/tideWater.ts); a v1 list has none. */
export const STATIONS_STORAGE_KEY = 'scoutngo.tide.stations.v2'
/** Refetched after this long. The list changes a few times a year. */
export const STATIONS_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000
export const TIMEOUT_MS = 12_000

export type StationsResult =
  | { status: 'ok'; stations: TideStation[]; cached: boolean }
  | { status: 'unavailable'; reason: string }

interface RawStation {
  id?: unknown
  name?: unknown
  lat?: unknown
  lng?: unknown
  state?: unknown
  reference_id?: unknown
}

/** Keeps only what the nearest-station search needs. */
export function parseStations(payload: unknown): TideStation[] {
  const list = (payload as { stations?: unknown })?.stations
  if (!Array.isArray(list)) return []

  const out: TideStation[] = []
  for (const raw of list as RawStation[]) {
    const lat = Number(raw.lat)
    const lon = Number(raw.lng)
    if (typeof raw.id !== 'string' || !Number.isFinite(lat) || !Number.isFinite(lon)) continue
    out.push({
      id: raw.id,
      name: typeof raw.name === 'string' ? raw.name : raw.id,
      at: { lat, lon },
      state: typeof raw.state === 'string' ? raw.state : '',
      ...(typeof raw.reference_id === 'string' && raw.reference_id !== '' && raw.reference_id !== raw.id ? { referenceId: raw.reference_id } : {}),
    })
  }
  return out
}

let memory: TideStation[] | null = null

export function clearStationCache(): void {
  memory = null
  try {
    localStorage.removeItem(STATIONS_STORAGE_KEY)
  } catch {
    // A browser with storage disabled simply has no cache to clear.
  }
}

function readStored(): TideStation[] | null {
  try {
    const raw = localStorage.getItem(STATIONS_STORAGE_KEY)
    if (raw === null) return null
    const held = JSON.parse(raw) as { at?: number; stations?: TideStation[] }
    if (typeof held.at !== 'number' || !Array.isArray(held.stations)) return null
    if (Date.now() - held.at > STATIONS_MAX_AGE_MS) return null
    return held.stations
  } catch {
    return null
  }
}

function writeStored(stations: TideStation[]): void {
  try {
    localStorage.setItem(
      STATIONS_STORAGE_KEY,
      JSON.stringify({ at: Date.now(), stations }),
    )
    /* The v1 list (no reference ids) is not read again. */
    localStorage.removeItem('scoutngo.tide.stations.v1')
  } catch {
    // Over quota or storage disabled. The in-memory copy still serves this tab.
  }
}

/** SIMPLE-8, 1.1: the station list this tab or phone already holds, or null; never asks. */
export function storedStations(): TideStation[] | null {
  if (memory === null) memory = readStored()
  return memory
}

export async function fetchStations(): Promise<StationsResult> {
  if (memory !== null) return { status: 'ok', stations: memory, cached: true }

  const stored = readStored()
  if (stored !== null) {
    memory = stored
    return { status: 'ok', stations: stored, cached: true }
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetch(STATIONS_URL, { signal: controller.signal })
    if (!response.ok) {
      return { status: 'unavailable', reason: `NOAA returned HTTP ${response.status}.` }
    }
    const stations = parseStations(await response.json())
    if (stations.length === 0) {
      return { status: 'unavailable', reason: 'NOAA returned no tide stations.' }
    }
    memory = stations
    writeStored(stations)
    return { status: 'ok', stations, cached: false }
  } catch (error) {
    return {
      status: 'unavailable',
      reason:
        error instanceof Error && error.name === 'AbortError'
          ? 'The tide station list timed out.'
          : 'Could not reach NOAA for tide stations.',
    }
  } finally {
    clearTimeout(timer)
  }
}

/* ------------------------------------------------------------- predictions */

export interface TidePredictions {
  extremes: TideExtreme[]
  curve: TideSample[]
  /**
   * Whether NOAA published the curve or this app derived it from the high and
   * low waters. Shown on screen, because a number the app worked out is not
   * the same as a number NOAA published.
   */
  curveSource: CurveSource
  /**
   * Live from NOAA, or saved on this device with the time it arrived. A tide
   * table does not go stale the way a weather forecast does -- the turns are
   * astronomy -- but where it came from is still said.
   */
  provenance: Provenance
}

export type PredictionsResult =
  | { status: 'ok'; predictions: TidePredictions }
  /** `unreachable`: the request itself failed, so asking again may answer. */
  | { status: 'unavailable'; reason: string; unreachable?: true }

/** yyyymmdd in UTC, which is what the API's date range wants alongside gmt. */
const stamp = (date: Date): string =>
  `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, '0')}${String(
    date.getUTCDate(),
  ).padStart(2, '0')}`

/**
 * NOAA returns "2026-09-20 14:22" with no offset. Requested as gmt, so it is
 * UTC, and is parsed as UTC rather than as local: the station's timezone and the
 * venue's need not be the same, and an instant is the only thing that can be
 * compared safely against the scrubber.
 */
export function parseNoaaTime(text: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(text)
  if (match === null) return null
  const [, y, mo, d, h, mi] = match
  return new Date(
    Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi)),
  )
}

export function parseExtremes(payload: unknown): TideExtreme[] {
  const list = (payload as { predictions?: unknown })?.predictions
  if (!Array.isArray(list)) return []
  const out: TideExtreme[] = []
  for (const raw of list as { t?: unknown; v?: unknown; type?: unknown }[]) {
    if (typeof raw.t !== 'string') continue
    const at = parseNoaaTime(raw.t)
    const feet = Number(raw.v)
    if (at === null || !Number.isFinite(feet)) continue
    out.push({ at, feet, kind: raw.type === 'H' ? 'high' : 'low' })
  }
  return out
}

export function parseCurve(payload: unknown): TideSample[] {
  const list = (payload as { predictions?: unknown })?.predictions
  if (!Array.isArray(list)) return []
  const out: TideSample[] = []
  for (const raw of list as { t?: unknown; v?: unknown }[]) {
    if (typeof raw.t !== 'string') continue
    const at = parseNoaaTime(raw.t)
    const feet = Number(raw.v)
    if (at === null || !Number.isFinite(feet)) continue
    out.push({ at, feet })
  }
  return out
}

/** NOAA answers an unusable request with HTTP 200 and an error body. */
function noaaError(payload: unknown): string | null {
  const message = (payload as { error?: { message?: unknown } })?.error?.message
  return typeof message === 'string' ? message.trim() : null
}

const cache = new Map<string, PredictionsResult>()

export function clearPredictionCache(): void {
  cache.clear()
}

async function getJson(params: URLSearchParams, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(`${PREDICTIONS_URL}?${params.toString()}`, { signal })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.json()
}

/**
 * High and low water plus the level curve for the day a shoot falls on.
 *
 * The range is padded by a day either side because the dates are UTC while the
 * window is venue local: without the padding a late afternoon shoot on the US
 * east coast can fall outside a single UTC day.
 */
/** The key a day's table is kept under on the phone: the same padded range fetchPredictions asks for. */
export function predictionsKey(stationId: string, at: Date): string {
  const day = 86_400_000
  return tideKey(stationId, stamp(new Date(at.getTime() - day)), stamp(new Date(at.getTime() + day)))
}

/** Days asked for in one request, the day itself first (Batch CORE, Section 3.1). */
export const TIDE_AHEAD_DAYS = 7
/** With a saved table, how long the network has before the table is shown (Batch CORE, Section 7A.3). */
export const SAVED_WAIT_MS = 4000

/** A day's window, as fetchPredictions has always asked it: the day before to the day after, in UTC days. */
function windowOf(at: Date): { begin: string; end: string; from: number; to: number } {
  const day = 86_400_000
  const begin = stamp(new Date(at.getTime() - day))
  const end = stamp(new Date(at.getTime() + day))
  const ymd = (x: string) => Date.UTC(Number(x.slice(0, 4)), Number(x.slice(4, 6)) - 1, Number(x.slice(6, 8)))
  return { begin, end, from: ymd(begin), to: ymd(end) + day }
}

export async function fetchPredictions(
  stationId: string,
  at: Date,
): Promise<PredictionsResult> {
  const day = 86_400_000
  const begin = stamp(new Date(at.getTime() - day))
  const end = stamp(new Date(at.getTime() + day))
  const key = `${stationId}|${begin}|${end}`
  const hit = cache.get(key)
  if (hit !== undefined) return hit
  /* Batch CORE, Section 3.1: asked to TIDE_AHEAD_DAYS ahead in the same request; each day's window is kept (below). */
  const wideEnd = stamp(new Date(at.getTime() + TIDE_AHEAD_DAYS * day))

  const base = {
    product: 'predictions',
    application: APPLICATION,
    begin_date: begin,
    end_date: wideEnd,
    datum: 'MLLW',
    station: stationId,
    time_zone: 'gmt',
    units: 'english',
    format: 'json',
  }

  const controller = new AbortController()
  /*
   * Batch CORE, Section 7A.3: network first, then the saved table. With a
   * table kept for this day the network gets SAVED_WAIT_MS before it is
   * shown; with none, the full TIMEOUT_MS, since there is nothing else.
   */
  const hasSaved = readForecast(tideKey(stationId, begin, end)) !== null
  const timer = setTimeout(() => controller.abort(), hasSaved ? SAVED_WAIT_MS : TIMEOUT_MS)
  try {
    const [hiloRaw, curveRaw] = await Promise.all([
      getJson(new URLSearchParams({ ...base, interval: 'hilo' }), controller.signal),
      getJson(new URLSearchParams(base), controller.signal),
    ])

    /*
     * THE HIGH AND LOW WATERS ARE REQUIRED. THE SIX MINUTE CURVE IS NOT.
     *
     * This used to be `noaaError(hiloRaw) ?? noaaError(curveRaw)`, failing the
     * whole station if EITHER request errored. That threw away every
     * subordinate station in the country, because a subordinate station is
     * defined as offsets from a reference station and NOAA publishes only its
     * turns, answering the curve request with "No Predictions data was found.
     * Please make sure the Datum input is valid."
     *
     * Measured at Lynnhaven Inlet, where the sandbars are the shot:
     *
     *   8638888  Lynnhaven Inlet, Virginia Pilots Dock  0.57km  S  hilo OK, curve ERROR
     *   8638916  Long Creek                             1.25km  S  hilo OK, curve ERROR
     *   8638923  Broad Bay Canal                        2.01km  S  hilo OK, curve ERROR
     *   8638863  Chesapeake Bay Bridge Tunnel           7.22km  R  hilo OK, curve OK
     *
     * STATION_ATTEMPTS is 3, so all three attempts were subordinate stations,
     * all three were discarded, and the panel said there were no tide
     * predictions for the date. The nearest station, 570m from the bridge, was
     * publishing good high and low water the whole time.
     *
     * Falling back to the Bridge Tunnel instead would be worse than deriving
     * the curve: it is 7km away through an inlet, and tide phase shifts along
     * an inlet, which is the entire reason the station distance is on screen.
     */
    const failure = noaaError(hiloRaw)
    if (failure !== null) {
      /*
       * NOAA answers a station that publishes nothing against MLLW with a
       * message about the "Datum input", which reads as though the user typed
       * something wrong. They did not: the station simply does not predict on
       * this datum. Said plainly instead, and the caller moves to the next
       * station rather than stopping here.
       */
      const noData = /no predictions data was found|datum/i.test(failure)
      const result: PredictionsResult = {
        status: 'unavailable',
        reason: noData
          ? 'That station publishes no tide predictions for this date.'
          : `NOAA: ${failure}`,
      }
      cache.set(key, result)
      return result
    }

    const extremesWide = parseExtremes(hiloRaw)
    const extremes = extremesWide.filter((e) => e.at.getTime() >= windowOf(at).from && e.at.getTime() < windowOf(at).to)
    if (extremes.length === 0) {
      const result: PredictionsResult = {
        status: 'unavailable',
        reason: 'That station published no high or low water for this date.',
      }
      cache.set(key, result)
      return result
    }

    /*
     * The published curve when there is one, and one derived from the turns
     * when there is not. Derived in core, labelled either way.
     */
    const publishedAll = noaaError(curveRaw) === null ? parseCurve(curveRaw) : []
    const curveSource: CurveSource = publishedAll.length > 0 ? 'published' : 'derived'
    const extremesAll = extremesWide
    const curveAll = publishedAll.length > 0 ? publishedAll : curveFromExtremes(extremesAll)
    /* SIMPLE-8d-2d, 6.3: when this phone fetched the table, for the Tide page's freshness line. */
    const live: Provenance = { kind: 'live', fetchedAt: new Date().toISOString() }
    /*
     * SAVED AHEAD (Batch CORE, Section 3.1; 15 Nov 5:22 PM on 5G: "Could not
     * reach NOAA for tide predictions, and none is saved for this date"). One
     * answer to TIDE_AHEAD_DAYS ahead keeps each following day's window on the
     * phone, so a later day with a failed request still has its table, said
     * with its age. The day asked gets the same window as before.
     */
    for (let k = 1; k < TIDE_AHEAD_DAYS; k += 1) {
      const d = new Date(at.getTime() + k * day)
      const w = windowOf(d)
      const ex = extremesAll.filter((e) => e.at.getTime() >= w.from && e.at.getTime() < w.to)
      const cv = curveAll.filter((c) => c.at.getTime() >= w.from && c.at.getTime() < w.to)
      if (ex.length < 2 || cv.length < 2) continue
      cache.set(`${stationId}|${w.begin}|${w.end}`, { status: 'ok', predictions: { extremes: ex, curve: cv, curveSource, provenance: live } })
      saveForecast(tideKey(stationId, w.begin, w.end), { extremes: ex, curve: cv, curveSource })
    }
    const w0 = windowOf(at)
    const curve = curveAll.filter((c) => c.at.getTime() >= w0.from && c.at.getTime() < w0.to)

    /* Two turns is the least that can be interpolated between. */
    if (curve.length === 0) {
      const result: PredictionsResult = {
        status: 'unavailable',
        reason: 'That station published only one turn for this date, which is not a curve.',
      }
      cache.set(key, result)
      return result
    }

    const result: PredictionsResult = {
      status: 'ok',
      predictions: { extremes, curve, curveSource, provenance: live },
    }
    cache.set(key, result)
    reportNetwork(true)
    saveForecast(tideKey(stationId, begin, end), { extremes, curve, curveSource })
    return result
  } catch (error) {
    reportNetwork(false)
    /*
     * NO SIGNAL: THE SAVED TABLE, IF THERE IS ONE, SAYING IT IS SAVED. Not put
     * in the in-memory cache, so the next attempt with signal asks NOAA again.
     */
    const saved = readForecast<{ extremes: TideExtreme[]; curve: TideSample[]; curveSource: CurveSource }>(
      tideKey(stationId, begin, end),
    )
    if (saved !== null && Array.isArray(saved.payload?.extremes)) {
      return {
        status: 'ok',
        predictions: {
          extremes: saved.payload.extremes.map((e) => ({ ...e, at: new Date(e.at) })),
          curve: saved.payload.curve.map((c) => ({ ...c, at: new Date(c.at) })),
          curveSource: saved.payload.curveSource,
          provenance: { kind: 'saved', fetchedAt: saved.fetchedAt },
        },
      }
    }
    return {
      status: 'unavailable',
      unreachable: true,
      reason:
        error instanceof Error && error.name === 'AbortError'
          ? 'The tide prediction timed out, and none is saved for this date.'
          : 'Could not reach NOAA for tide predictions, and none is saved for this date.',
    }
  } finally {
    clearTimeout(timer)
  }
}
