/*
 * THE FIGURES BEHIND SKY FIRE, fetched. Arithmetic is src/core/skyFire.ts.
 *
 * WHAT LEAVES THE PHONE. To Open-Meteo: eight points along the sun's line
 * and two on the opposite sky (Batch NOW, Section 0: the afterglow), each
 * rounded to 2 decimals (about a kilometre), and a date. To
 * api.weather.gov, only in the two hours before the event: the venue rounded
 * the same way, to find the nearest stations, then station ids. To this
 * app's /api/metar, only when weather.gov gives no METAR text: a station id.
 * No key, nothing stored server-side.
 */
import { isUsOnlySourceAvailableAt } from '../core/usOnly.ts'
import { OPPOSITE_SAMPLES } from '../core/afterglow.ts'
import { FIRE_MODELS, oppositePoints, PATH_KM, pathPoints, roundCoord, type FireModel, type Layers, type ModelPath } from '../core/skyFire.ts'
import { metarTime, parseMetarSky, type MetarSky } from '../core/metar.ts'
import { distanceMeters, type LatLon } from '../core/geo.ts'
import { stationChain } from '../core/stationChain.ts'
import { inScrubDays, scrubDays } from '../core/layerTimeline.ts'
import { OPEN_METEO_URL, TIMEOUT_MS } from './forecast.ts'
import { loadAirportNames } from './airportNames.ts'
import { FORECAST_MAX_AGE_MS, SLOW_MAX_AGE_MS, weatherJson } from './weatherStore.ts'

export interface FirePaths {
  /** ISO hours, UTC, "2026-10-29T11:00". */
  hours: string[]
  /** paths[model][hourIndex] */
  byModel: Partial<Record<FireModel, ModelPath[]>>
  /** When the answer arrived, and whether it is the last good one because no new one could be had. */
  fetchedAt?: number
  stale?: boolean
}

/** One event's points: the sun's line, then the opposite sky. */
const linePoints = (from: LatLon, azimuthDeg: number) => [...pathPoints(from, azimuthDeg), ...oppositePoints(from, azimuthDeg)]
/** Points in one event's answer. */
export const LINE_POINTS = PATH_KM.length + OPPOSITE_SAMPLES.length

export function firePathsUrl(from: LatLon, azimuthDeg: number, date: string): string {
  const pts = linePoints(from, azimuthDeg)
  const params = new URLSearchParams({
    latitude: pts.map((p) => p.at.lat.toFixed(2)).join(','),
    longitude: pts.map((p) => p.at.lon.toFixed(2)).join(','),
    hourly: 'cloud_cover_low,cloud_cover_mid,cloud_cover_high',
    models: FIRE_MODELS.join(','),
    start_date: date,
    end_date: date,
    timezone: 'GMT',
  })
  return `${OPEN_METEO_URL}?${params.toString()}`
}

/*
 * A WEEK OF ONE EVENT IN ONE QUESTION (Batch H, the briefing's This week):
 * the same eight points along the sun's line, for several days. The sun's
 * bearing at an event moves about a degree a week in November, so the
 * middle day's line stands for the run; Today and Tomorrow are asked the
 * Sky fire page's own way (firePathsUrl), so they read the same verdict.
 */
export function firePathsRangeUrl(from: LatLon, azimuthDeg: number, startDate: string, endDate: string): string {
  const u = new URL(firePathsUrl(from, azimuthDeg, startDate))
  u.searchParams.set('end_date', endDate)
  return u.toString()
}

export async function fetchFirePathsRange(from: LatLon, azimuthDeg: number, startDate: string, endDate: string, fetchImpl: typeof fetch = fetch): Promise<FirePaths | null> {
  const got = await weatherJson(firePathsRangeUrl(from, azimuthDeg, startDate, endDate), { maxAgeMs: FORECAST_MAX_AGE_MS, fetchImpl, timeoutMs: TIMEOUT_MS * 2 })
  if (!got.ok) return null
  const paths = parseFirePaths(got.payload)
  return paths === null ? null : { ...paths, fetchedAt: got.fetchedAt, stale: got.stale }
}

/*
 * SUNRISE AND SUNSET, THE WEEK, IN ONE QUESTION (Batch M, Section 1). The
 * home asked six: each event for today, for tomorrow and for the rest of the
 * week, each on its own day's line, so each was a new 8-point request (14.4
 * of Open-Meteo's calls apiece, about 86 an open; measurements/
 * 2026-11-08-cellular.md). Now one 16-point request: the sunrise line's
 * eight points then the sunset line's, each on tomorrow's bearing (it moves
 * about a degree in two days in November), the week's dates.
 */
export function firePathsBothUrl(from: LatLon, riseAzDeg: number, setAzDeg: number, startDate: string, endDate: string): string {
  const pts = [...linePoints(from, riseAzDeg), ...linePoints(from, setAzDeg)]
  const u = new URL(firePathsUrl(from, riseAzDeg, startDate))
  u.searchParams.set('latitude', pts.map((p) => p.at.lat.toFixed(2)).join(','))
  u.searchParams.set('longitude', pts.map((p) => p.at.lon.toFixed(2)).join(','))
  u.searchParams.set('end_date', endDate)
  return u.toString()
}

/** The two halves of the 16-point answer, each parsed as its own path. */
export function splitBoth(payload: unknown): { sunrise: FirePaths | null; sunset: FirePaths | null } {
  /* Answers kept from before the opposite sky was asked have the eight path points a line. */
  const n = Array.isArray(payload) && payload.length === 2 * LINE_POINTS ? LINE_POINTS : PATH_KM.length
  if (!Array.isArray(payload) || payload.length !== 2 * n) return { sunrise: null, sunset: null }
  return { sunrise: parseFirePaths(payload.slice(0, n)), sunset: parseFirePaths(payload.slice(n)) }
}

export async function fetchFirePathsBoth(from: LatLon, riseAzDeg: number, setAzDeg: number, startDate: string, endDate: string, fresh: { maxAgeMs?: number; wait?: boolean } = {}): Promise<{ sunrise: FirePaths | null; sunset: FirePaths | null; reason?: string }> {
  /* Batch SIMPLE-5, Section 0.5: 8 s, retried by the engine (src/lib/freshness.ts), not one 16 s wait. */
  const got = await weatherJson(firePathsBothUrl(from, riseAzDeg, setAzDeg, startDate, endDate), { maxAgeMs: fresh.maxAgeMs ?? FORECAST_MAX_AGE_MS, timeoutMs: TIMEOUT_MS, wait: fresh.wait })
  if (!got.ok) return { sunrise: null, sunset: null, reason: got.reason }
  const both = splitBoth(got.payload)
  const stamp = (p: FirePaths | null) => (p === null ? null : { ...p, fetchedAt: got.fetchedAt, stale: got.stale })
  return { sunrise: stamp(both.sunrise), sunset: stamp(both.sunset) }
}

type Hourly = Record<string, (number | null)[] | string[] | undefined> & { time?: string[] }

/** Open-Meteo's answer for many points and models, as one path per model per hour. Tolerant: a bad payload is null. */
export function parseFirePaths(payload: unknown): FirePaths | null {
  const locations = Array.isArray(payload) ? payload : [payload]
  if (locations.length !== PATH_KM.length && locations.length !== LINE_POINTS) return null
  const hourly = locations.map((l) => (l as { hourly?: Hourly }).hourly)
  const hours = hourly[0]?.time
  if (!Array.isArray(hours) || hourly.some((h) => h === undefined)) return null
  const byModel: FirePaths['byModel'] = {}
  for (const model of FIRE_MODELS) {
    const read = (h: Hourly, v: string, i: number): number | null => {
      const series = h[`${v}_${model}`] as (number | null)[] | undefined
      const x = series?.[i]
      return typeof x === 'number' && Number.isFinite(x) ? x : null
    }
    const layers = (h: Hourly, i: number): Layers => ({ low: read(h, 'cloud_cover_low', i), mid: read(h, 'cloud_cover_mid', i), high: read(h, 'cloud_cover_high', i) })
    const paths: ModelPath[] = hours.map((_, i) => {
      const samples = hourly.slice(0, PATH_KM.length).map((h) => layers(h as Hourly, i))
      return hourly.length === LINE_POINTS ? { model, samples, opposite: hourly.slice(PATH_KM.length).map((h) => layers(h as Hourly, i)) } : { model, samples }
    })
    if (paths.some((p) => p.samples.some((s) => s.low !== null))) byModel[model] = paths
  }
  return { hours: hours as string[], byModel }
}

/** Every model's path at one hour. */
export function pathsAt(data: FirePaths, hour: string): ModelPath[] {
  const i = data.hours.indexOf(hour)
  if (i < 0) return []
  return FIRE_MODELS.flatMap((m) => {
    const p = data.byModel[m]?.[i]
    return p === undefined ? [] : [p]
  })
}

/** The forecast hour nearest an instant, as Open-Meteo writes it in GMT. */
export function nearestHour(t: Date): string {
  const d = new Date(Math.round(t.getTime() / 3_600_000) * 3_600_000)
  return d.toISOString().slice(0, 13) + ':00'
}

/** Through the shared store (src/lib/weatherStore.ts): Fire, Preview and Special ask this same question once between them. */
export async function fetchFirePaths(from: LatLon, azimuthDeg: number, date: string, fetchImpl: typeof fetch = fetch): Promise<FirePaths | null> {
  const got = await weatherJson(firePathsUrl(from, azimuthDeg, date), { maxAgeMs: FORECAST_MAX_AGE_MS, fetchImpl, timeoutMs: TIMEOUT_MS })
  if (!got.ok) return null
  const paths = parseFirePaths(got.payload)
  return paths === null ? null : { ...paths, fetchedAt: got.fetchedAt, stale: got.stale }
}

/* ---------------------------------------------------------------- aerosol */

/*
 * HOW HAZY: the aerosol optical depth at 550 nm for the event's hour, from
 * Open-Meteo's air-quality service (no key). The venue rounded to 2 decimals,
 * as for the path. For the colour clock (src/core/skyColour.ts).
 */
export const AIR_QUALITY_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality'

export function aerosolUrl(at: LatLon, event: Date): string {
  const date = event.toISOString().slice(0, 10)
  const params = new URLSearchParams({
    latitude: roundCoord(at.lat).toFixed(2),
    longitude: roundCoord(at.lon).toFixed(2),
    hourly: 'aerosol_optical_depth',
    start_date: date,
    end_date: date,
    timezone: 'GMT',
  })
  return `${AIR_QUALITY_URL}?${params.toString()}`
}

/** The value for the hour nearest the event, or null. */
export function parseAerosol(payload: unknown, event: Date): number | null {
  const hourly = (payload as { hourly?: { time?: unknown; aerosol_optical_depth?: unknown } } | null)?.hourly
  if (!Array.isArray(hourly?.time) || !Array.isArray(hourly?.aerosol_optical_depth)) return null
  const i = (hourly.time as string[]).indexOf(nearestHour(event))
  const v = i < 0 ? null : (hourly.aerosol_optical_depth as unknown[])[i]
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null
}

export async function fetchAerosol(at: LatLon, event: Date, fetchImpl: typeof fetch = fetch): Promise<number | null> {
  const got = await weatherJson(aerosolUrl(at, event), { maxAgeMs: SLOW_MAX_AGE_MS, fetchImpl, timeoutMs: TIMEOUT_MS })
  return got.ok ? parseAerosol(got.payload, event) : null
}

/* --------------------------------------------------------------- stations */

export const METAR_ENDPOINT = '/api/metar'
const NWS = 'https://api.weather.gov'
const NWS_HEADERS = { accept: 'application/geo+json' }

export interface StationSky {
  sky: MetarSky
  at: string
  /** The METAR as the station sent it, for its other groups (the wind, on the Wind page). */
  raw: string
  /** Who answered (Batch DRONE, Section 0.1): the screen says it beside the time. */
  via: StationVia
}

export type StationVia = 'weather.gov' | 'aviationweather.gov'

/*
 * NO STATION FROM SOMEWHERE ELSE (Batch SIMPLE-4, Section 3.5). weather.gov's
 * list for a grid point is the office's stations in its own order, not
 * nearest-first (live, 30 Nov, 36.84,-76.14: KNTU 10 km listed before KORF
 * 8 km), and the app took the first ones however far. A station further than
 * STATION_SKY_KM from the spot is not its station: the screen says "no
 * station report" rather than another town's sky.
 */
export const STATION_SKY_KM = 50

interface StationFeature {
  properties?: { stationIdentifier?: string }
  geometry?: { coordinates?: unknown }
}

/** The list's ids in its order, only those within STATION_SKY_KM; where the answer has no point for one, the bundled list's (src/data/asosStations.ts); unknown is left out. */
async function stationsWithin(venue: LatLon, rows: readonly StationFeature[]): Promise<string[]> {
  let bundled: Map<string, LatLon> | null = null
  const out: string[] = []
  for (const f of rows) {
    const id = f.properties?.stationIdentifier as string
    const c = f.geometry?.coordinates
    let at: LatLon | null = Array.isArray(c) && typeof c[0] === 'number' && typeof c[1] === 'number' ? { lat: c[1], lon: c[0] } : null
    if (at === null) {
      bundled ??= new Map((await import('../data/asosStations.ts')).ASOS_STATIONS.map(([sid, , lat, lon]) => [sid, { lat, lon }] as const))
      at = bundled.get(id) ?? null
    }
    if (at !== null && distanceMeters(venue, at) <= STATION_SKY_KM * 1000) out.push(id)
  }
  return out
}

/** The nearest stations' latest skies, nearest first: weather.gov's METAR text, else /api/metar's. */
export async function fetchStationSkies(venue: LatLon, fetchImpl: typeof fetch = fetch, count = 2, now: Date = new Date()): Promise<StationSky[]> {
  /* Batch SIMPLE-5, addendum B1: the NWS covers the US only (src/core/usOnly.ts); outside it nothing is asked. */
  if (!isUsOnlySourceAvailableAt('nws', venue.lat, venue.lon)) return []
  try {
    const point = await fetchImpl(`${NWS}/points/${roundCoord(venue.lat).toFixed(2)},${roundCoord(venue.lon).toFixed(2)}`, { headers: NWS_HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!point.ok) return []
    const stationsUrl = ((await point.json()) as { properties?: { observationStations?: string } }).properties?.observationStations
    if (typeof stationsUrl !== 'string' || !stationsUrl.startsWith(`${NWS}/`)) return []
    const list = await fetchImpl(stationsUrl, { headers: NWS_HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!list.ok) return []
    const rows = (((await list.json()) as { features?: StationFeature[] }).features ?? []).filter((f) => typeof f.properties?.stationIdentifier === 'string' && /^[A-Z0-9]{4}$/.test(f.properties.stationIdentifier))
    const ids = (await stationsWithin(venue, rows)).slice(0, count)
    const out: StationSky[] = []
    for (const id of ids) {
      const sky = await stationSky(id, fetchImpl, now)
      if (sky !== null) out.push(sky)
    }
    return out
  } catch {
    return []
  }
}

/*
 * SIMPLE-8d-0, 2: STATION NOW ASKS DOWN A CHAIN (src/core/stationChain.ts): the
 * nearest station, then the next 2 nearest within 30 mi, and the first one
 * with a report under NWS_STALE_MS old is the answer. None: the newest report
 * any of them gave (the screen then holds it to its own freshness), or null,
 * and the screen says "model · no station report". One failing station (12
 * Dec: /api/metar 502, AbortError) no longer stands for all of them.
 */
export async function stationNowChain(venue: LatLon, fetchImpl: typeof fetch = fetch, now: Date = new Date()): Promise<StationSky | null> {
  if (!isUsOnlySourceAvailableAt('nws', venue.lat, venue.lon)) return null
  try {
    const point = await fetchImpl(`${NWS}/points/${roundCoord(venue.lat).toFixed(2)},${roundCoord(venue.lon).toFixed(2)}`, { headers: NWS_HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!point.ok) return null
    const stationsUrl = ((await point.json()) as { properties?: { observationStations?: string } }).properties?.observationStations
    if (typeof stationsUrl !== 'string' || !stationsUrl.startsWith(`${NWS}/`)) return null
    const list = await fetchImpl(stationsUrl, { headers: NWS_HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!list.ok) return null
    const rows = (((await list.json()) as { features?: StationFeature[] }).features ?? []).filter((f) => typeof f.properties?.stationIdentifier === 'string' && /^[A-Z0-9]{4}$/.test(f.properties.stationIdentifier))
    let bundled: Map<string, LatLon> | null = null
    const located: { id: string; at: LatLon | null }[] = []
    for (const f of rows) {
      const id = f.properties?.stationIdentifier as string
      const c = f.geometry?.coordinates
      let at: LatLon | null = Array.isArray(c) && typeof c[0] === 'number' && typeof c[1] === 'number' ? { lat: c[1], lon: c[0] } : null
      if (at === null) {
        bundled ??= new Map((await import('../data/asosStations.ts')).ASOS_STATIONS.map(([sid, , lat, lon]) => [sid, { lat, lon }] as const))
        at = bundled.get(id) ?? null
      }
      located.push({ id, at })
    }
    let best: StationSky | null = null
    for (const id of stationChain(venue, located, STATION_SKY_KM)) {
      const sky = await stationSky(id, fetchImpl, now).catch(() => null)
      if (sky === null) continue
      const at = timeOf(sky)
      if (Number.isFinite(at) && now.getTime() - at <= NWS_STALE_MS) return sky
      if (best === null || (Number.isFinite(at) && !(timeOf(best) >= at))) best = sky
    }
    return best
  } catch {
    return null
  }
}

/**
 * A report older than this from weather.gov is not taken alone: the METAR source is asked too, and the newer kept.
 * Batch CORE, Section 0.1 (16 Nov): weather.gov's KNTU feed runs behind. At 14:47Z on 16 Nov its newest KNTU
 * observation was 12:56Z while aviationweather.gov had 13:56Z; on 14 Nov at 4:39 PM the phone showed KNTU's 2:56 PM
 * deck (BKN055). The app took weather.gov's answer however old, and Sky Now said "no station report in the last 75
 * minutes" on any build.
 */
export const NWS_STALE_MS = 75 * 60_000

/*
 * NEVER AN OLDER REPORT THAN ONE ALREADY SHOWN (Batch SIMPLE-4, 3.2). Two
 * sources answer here: weather.gov's while it is under NWS_STALE_MS old, else
 * the newer of it and aviationweather.gov's. Asked every ten minutes before
 * an event, they can hand back, in turn, 2:56 PM (weather.gov, 74 min
 * old), 4:12 PM (weather.gov now 84 min old, so the METAR source) and 3:56
 * PM (weather.gov caught up to its next report): the report goes back in
 * time. With KNTU's reports of 30 Nov, the sunset call made at 4:18 PM
 * from the 4:12 PM report (BKN050) is Likely, from the 3:56 PM one (SCT060
 * BKN220) Possible (tests/skyFastDeck.test.ts).
 * The newest report each station has
 * given in the last NEWEST_KEPT_MS is kept, and an older answer never
 * replaces it.
 */
export const NEWEST_KEPT_MS = 3 * 3_600_000
const newest = new Map<string, StationSky>()
/** For tests: forget the reports kept. */
export function forgetStationReports(): void {
  newest.clear()
}
const timeOf = (s: StationSky | null) => (s === null || s.at === '' ? NaN : Date.parse(s.at))

export async function stationSky(id: string, fetchImpl: typeof fetch = fetch, now: Date = new Date()): Promise<StationSky | null> {
  /* SIMPLE-8, 3.4 leftovers: the report goes on with its airport's name ready (src/core/stationNames.ts). */
  const [got] = await Promise.all([stationSkyAsked(id, fetchImpl, now), loadAirportNames()])
  const kept = newest.get(id) ?? null
  const keptAt = timeOf(kept)
  const keptLive = kept !== null && Number.isFinite(keptAt) && now.getTime() - keptAt <= NEWEST_KEPT_MS && keptAt <= now.getTime() + 10 * 60_000
  const gotAt = timeOf(got)
  if (keptLive && (got === null || !Number.isFinite(gotAt) || gotAt < keptAt)) return kept
  if (got !== null && Number.isFinite(gotAt)) newest.set(id, got)
  return got
}

async function stationSkyAsked(id: string, fetchImpl: typeof fetch, now: Date): Promise<StationSky | null> {
  let nws: StationSky | null = null
  try {
    const r = await fetchImpl(`${NWS}/stations/${id}/observations/latest`, { headers: NWS_HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (r.ok) {
      const p = ((await r.json()) as { properties?: { rawMessage?: string; timestamp?: string } }).properties
      const sky = typeof p?.rawMessage === 'string' ? parseMetarSky(p.rawMessage) : null
      if (sky !== null) nws = { sky, at: p?.timestamp ?? metarTime(p?.rawMessage ?? '', now)?.toISOString() ?? '', raw: p?.rawMessage ?? '', via: 'weather.gov' as const }
    }
  } catch {
    /* weather.gov did not answer: the METAR source below. */
  }
  const nwsAt = nws === null || nws.at === '' ? NaN : Date.parse(nws.at)
  if (nws !== null && Number.isFinite(nwsAt) && now.getTime() - nwsAt <= NWS_STALE_MS) return nws
  /* weather.gov had no METAR text for it, or an old one: ask this app's function, which reads aviationweather.gov. */
  try {
    const m = await fetchImpl(METAR_ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ station: id }), signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!m.ok) return nws
    const body = (await m.json()) as { metar?: string; at?: string }
    const sky = typeof body.metar === 'string' ? parseMetarSky(body.metar) : null
    /* The function's answer carries no time: the report's own (DDHHMMZ), so Sky Now and Sky Tonight read the same station (Batch LIVE, Section 10.2). */
    const metar = sky === null ? null : { sky, at: body.at ?? metarTime(body.metar ?? '', now)?.toISOString() ?? '', raw: body.metar ?? '', via: 'aviationweather.gov' as const }
    if (metar === null) return nws
    const metarAt = metar.at === '' ? NaN : Date.parse(metar.at)
    /* The newer of the two; weather.gov's when the other says no time. */
    return nws === null || (Number.isFinite(metarAt) && (!Number.isFinite(nwsAt) || metarAt > nwsAt)) ? metar : nws
  } catch {
    return nws
  }
}

/* ------------------------------------------------------- the chip's split */

/**
 * Low cloud overhead from the five named models, for every hour of a day:
 * the chip says "models split" when they are far apart. One point, the venue
 * rounded to 2 decimals.
 */
export async function fetchModelLows(venue: LatLon, date: string, fetchImpl: typeof fetch = fetch, endDate: string = date): Promise<{ hours: string[]; lows: (number | null)[][] } | null> {
  const models = FIRE_MODELS.filter((m) => m !== 'best_match')
  const params = new URLSearchParams({
    latitude: roundCoord(venue.lat).toFixed(2),
    longitude: roundCoord(venue.lon).toFixed(2),
    hourly: 'cloud_cover_low',
    models: models.join(','),
    start_date: date,
    end_date: endDate,
    timezone: 'GMT',
  })
  try {
    const got = await weatherJson(`${OPEN_METEO_URL}?${params.toString()}`, { maxAgeMs: FORECAST_MAX_AGE_MS, fetchImpl, timeoutMs: TIMEOUT_MS })
    if (!got.ok) return null
    const h = (got.payload as { hourly?: Record<string, unknown> }).hourly
    const hours = h?.time
    if (!Array.isArray(hours)) return null
    const lows = (hours as string[]).map((_, i) => models.map((m) => {
      const v = (h?.[`cloud_cover_low_${m}`] as (number | null)[] | undefined)?.[i]
      return typeof v === 'number' ? v : null
    }))
    return { hours: hours as string[], lows }
  } catch {
    return null
  }
}

/**
 * THE MODELS' LOW CLOUD FOR THE MAP'S CHIP, BY THE RANGE (Batch FIX, Section
 * 2.6): the day the bar is on (GMT, as the request counts days) inside
 * src/core/layerTimeline.ts scrubDays is one answer for the whole range, so the
 * thumb crossing midnight asks nothing; a day outside it is asked alone. The
 * returned `key` names the request: the same key is the same answer.
 */
export function modelLowsAsk(at: Date, now: Date = new Date()): { key: string; start: string; end: string } {
  const day = at.toISOString().slice(0, 10)
  /* A day more each side: the bar's days are the spot's, these are GMT's (its last evening is the next GMT day). */
  const r = scrubDays(now.toISOString().slice(0, 10), 1)
  return inScrubDays(day, r) ? { key: `${r.start}|${r.end}`, ...r } : { key: `${day}|${day}`, start: day, end: day }
}
