/*
 * WHAT THE TODAY BRIEFING READS (Batch H, Section 2). Arithmetic is
 * src/core/briefing.ts; this fetches and assembles.
 *
 *   Sky colour sunrise and sunset for the week in one 16-point question
 *              (fetchFirePathsBoth, Batch M), each line on tomorrow's
 *              bearing; the Sky color page asks its own day's line, so the
 *              two can differ by a degree of bearing. The nearest
 *              stations only in the two hours before an event, as the page.
 *   Sea        Open-Meteo Marine, the week (the Surf page's question)
 *   Wind       the week by the hour, gusts and 400 ft (fetchBriefWind)
 *   Tide       the nearest NOAA station's highs and lows
 *   Facing     which way the beach faces (the map's own sea polygons)
 *   Satellite  GOES-East infrared along the sun's line, 3 h to 30 min
 *              before the next event only (src/lib/goesNowcast.ts)
 *
 * WHAT LEAVES THE PHONE: what those screens already send, coordinates
 * rounded to 2 decimals (src/lib/weatherStore.ts). Every answer is kept on
 * the phone for the hour, so opening the app again asks nothing new.
 */
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { getPosition, getTimes } from 'suncalc'
import { windsNear } from '../core/deckMotion.ts'
import { FIRE_MODELS } from '../core/skyFire.ts'
import { windAnswer } from '../core/freshLine.ts'
import { certainty, dayCall, eventCall, kt, moonOn, surfLine, surfTag, tideDay, windLevel, windTag, type CallRead, type Kind, type MoonDay, type SurfBar, type TideDay, type WindHourIn } from '../core/briefing.ts'
import { calmDirection } from './windNow.ts'
import { factorHere } from './beachFactorHere.ts'
import { saneGust, saneSunsetHour, saneWind } from '../core/sanity.ts'
import { saneAloft } from '../core/windProfile.ts'
import { wallClock } from '../core/timezone.ts'
import type { FireVerdict } from '../core/fireOutlook.ts'
import { keptVerdict } from './keptVerdict.ts'
import type { LatLon } from '../core/geo.ts'
import { surfShape } from '../core/surf.ts'
import type { TideExtreme } from '../core/tide.ts'
import { venueToday } from '../core/eventDay.ts'
import { zonedTimeToUtc } from '../core/timezone.ts'
import { coastFacing } from './coast.ts'
import { fetchFirePathsBoth, fetchStationSkies, firePathsBothUrl, nearestHour, type FirePaths, type StationSky } from './skyFireData.ts'
import { surfAt } from './surfDay.ts'
import { briefWindUrl, fetchBriefWind, fetchMarine, fetchMonthExtremes, hourlyAt, marineUrl, type Hourly } from './tideSheetData.ts'
import { useTide } from './useTide.ts'
import { fetchNwsHourly } from './nwsHourly.ts'
import { fetchSatRead } from './goesNowcast.ts'
import { inNowcast, type SatRead } from '../core/goesNowcast.ts'
import { gapClosing } from '../core/skyTrend.ts'
import type { Drama } from '../core/dramaticSky.ts'
import { dramaNow, loadStationPlaces } from './dramaNow.ts'
import { obsDue, skyObsFailed, skyObsKey, useSkyObs } from './useSkyObs.ts'
import { freshKey, keepFresh, STALE_AFTER_MS, type Answer } from './freshness.ts'
import { weatherFetchedAt, weatherMiss } from './weatherStore.ts'

/** SIMPLE-8d-2d, 6.3: the service the briefing's wind came from. */
export type WindFrom = 'open-meteo' | 'nws'

/** The drone the home and the menu read the wind against: the kit's, the lowest wind rating. */
export interface BriefingDrone {
  name: string
  maxWindMps: number | null
}

export const WEEK_DAYS = 7
const KINDS: Kind[] = ['sunrise', 'sunset']

export interface DayBrief {
  iso: string
  index: number
  start: Date
  end: Date
  events: Record<Kind, Date | null>
  verdicts: Record<Kind, FireVerdict | null>
  reads: Record<Kind, CallRead | null>
  /** The day's call: its better event still to come. Null: nothing left today, or no forecast. */
  call: CallRead | null
  surf: SurfBar[]
  surfWords: string | null
  surfTag: ReturnType<typeof surfTag> | null
  /** The biggest hour's face is offshore-clean (the week grid's bright bar). */
  surfClean: boolean
  wind: WindHourIn[]
  windTag: ReturnType<typeof windTag>
  /** The day's strongest steady wind, knots, and its gust; the direction at that hour. */
  windMaxKt: number | null
  gustMaxKt: number | null
  windFrom: number | null
  windLevel: ReturnType<typeof windLevel>
  windOffshore: boolean
  tide: TideDay | null
  moon: MoonDay
  certainty: 1 | 2 | 3
}

export interface Briefing {
  status: 'loading' | 'ready'
  days: DayBrief[]
  facing: number | null
  /** When the newest forecast in it arrived, ms; null before any did. */
  checkedAt: number | null
  /** SIMPLE-8d-2d, 6.3: which service answered `wx` (Open-Meteo, or the NWS fallback) and when this phone fetched it, ms; null not known. */
  wxFrom?: WindFrom | null
  wxAt?: number | null
  /** SIMPLE-8d-2c, 6.3: the models the sky's answer holds numbers from (src/lib/skyFireData.ts byModel keeps only those), FIRE_MODELS order; absent before it arrived. */
  skyModels?: string[]
  /** The next event's observations are due and not in yet: its call is not settled (Batch J, Section 6). */
  obsPending?: boolean
  /** The week by the hour (wind, air, the sky's code, rain): the home's weather block (Batch M). */
  wx: Hourly | null
  /** The station's highs and lows from the start of today on (the map's tide source, useTide's station): the home's next turn after midnight too (Batch N E6). */
  turns: TideExtreme[]
  /** Batch SIMPLE-3, Section 0: which parts have answered for this spot (or said there is none): the home draws a part only once it has. */
  settled: { sky: boolean; sea: boolean; facing: boolean; tide: boolean }
  /** Batch SIMPLE-4, Section 1.1: the stores (src/lib/freshness.ts freshKey) each part reads, for the age a tile says. */
  fresh?: { sea: string[]; sky: string[]; tide: string[] }
  /** Batch SIMPLE-6, H9: "Dramatic sky now", from the stations, the satellite and the winds this briefing read (src/lib/dramaNow.ts); null: not all of it, or not now. */
  drama?: Drama | null
}

const dayIso = (start: string, n: number) => {
  const d = new Date(`${start}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

function eventsOn(iso: string, venue: LatLon, timeZone: string): Record<Kind, Date | null> {
  const noon = zonedTimeToUtc(iso, '12:00', timeZone) ?? new Date(`${iso}T17:00:00Z`)
  const t = getTimes(noon, venue.lat, venue.lon)
  const ok = (d: Date | null | undefined) => (d instanceof Date && !Number.isNaN(d.getTime()) ? d : null)
  /* Batch QA, Section 4: a sunset outside 4 to 9 PM at the spot is not believed (src/core/sanity.ts): "—", never a wrong time. */
  const set = ok(t.sunset)
  const w = set === null ? null : wallClock(set, timeZone)
  return { sunrise: ok(t.sunrise), sunset: set !== null && w !== null && saneSunsetHour(w.hour + w.minute / 60) ? set : null }
}


/*
 * ONE BRIEFING PER SPOT (Batch SIMPLE-3, Section 0; 23 Nov 5:10 PM the home
 * said "Possible" and "Likely" for the same sunset in the same minute). Each
 * screen's useBriefing used to keep what it had fetched in its own state:
 * the satellite read is asked only from 3 h to 30 min before the event, so a
 * home mounted at 4:20 PM still held it at 5:10 and called the sunset a Go,
 * while the home mounted again at 5:10 (Back from the Surf page, the spot
 * search closed) and the Sky page, opened then, had none and said Maybe
 * (measurements/2026-11-24-home-flicker.md has the printed evidence).
 * Now what was fetched for a spot and day lives here, once, for every
 * screen and every mount: the same inputs give the same calls. The
 * satellite read is kept on this phone for its event (BRIEF_SAT_KEY), so a
 * reload at 5:10 does not lose it either.
 */
interface BriefInputs {
  fire?: { week: Record<Kind, FirePaths | null> }
  /** `windFrom`/`windAt` (SIMPLE-8d-2d, 6.3): which service answered the wind (Open-Meteo, or the NWS fallback) and when this phone fetched it. */
  sea?: { marine: Hourly | null; wind: Hourly | null; windFrom?: WindFrom | null; windAt?: number | null }
  /** The beach's facing; undefined until the map's sea polygons have answered. */
  facing?: number | null
  stations?: StationSky[]
  /** The station's highs and lows; undefined until asked and answered. */
  tides?: TideExtreme[]
}
const inputs = new Map<string, BriefInputs>()
const inputListeners = new Set<() => void>()
let inputsVersion = 0
function putInputs(key: string, patch: Partial<BriefInputs>): void {
  inputs.set(key, { ...inputs.get(key), ...patch })
  if (inputs.size > 12) inputs.delete(inputs.keys().next().value as string)
  inputsVersion += 1
  for (const l of [...inputListeners]) l()
}
const subscribeInputs = (l: () => void) => {
  inputListeners.add(l)
  return () => inputListeners.delete(l)
}
const inputsNow = () => inputsVersion

/** For tests: the inputs a spot's briefing reads, as one fetch would put them. */
/** For tests: what a spot's briefing holds now. */
export function briefInputsHeld(key: string): Readonly<BriefInputs> | undefined {
  return inputs.get(key)
}
export function putBriefInputs(key: string, patch: Partial<BriefInputs>): void {
  putInputs(key, patch)
}
export function clearBriefInputs(memoryOnly = false): void {
  inputs.clear()
  tideAsked.clear()
  sats.clear()
  satsLoaded = false
  inputsVersion += 1
  if (memoryOnly) return
  try {
    localStorage.removeItem(BRIEF_SAT_KEY)
  } catch {
    /* none kept */
  }
}
export const briefKey = (at: LatLon, today: string) => `${at.lat.toFixed(3)},${at.lon.toFixed(3)},${today}`

/* The satellite reads, per spot and event, kept on this phone until a day after the event. */
export const BRIEF_SAT_KEY = 'scoutngo.briefSat.v1'
const SAT_KEEP_MS = 86_400_000
const sats = new Map<string, { event: number; read: SatRead | null }>()
let satsLoaded = false
const satKey = (lat: number, lon: number, event: number) => `${lat.toFixed(2)},${lon.toFixed(2)}@${event}`
function loadSats(): void {
  if (satsLoaded) return
  satsLoaded = true
  try {
    const raw = JSON.parse(localStorage.getItem(BRIEF_SAT_KEY) ?? '{}') as Record<string, { event: number; read: (Omit<SatRead, 'at'> & { at: string }) | null }>
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v?.event !== 'number' || Date.now() - v.event > SAT_KEEP_MS) continue
      sats.set(k, { event: v.event, read: v.read === null ? null : { ...v.read, at: new Date(v.read.at) } })
    }
  } catch {
    /* Nothing kept, or no storage: asked again in its window. */
  }
}
/*
 * Batch SIMPLE-6, H10: the frame before the newest, per spot and event, this session only, so the deck closing the
 * gap toward the sun is said from two frames the app really read (src/core/skyTrend.ts gapClosing), never from one.
 */
const prevSats = new Map<string, SatRead>()
export function putSatRead(lat: number, lon: number, event: number, read: SatRead | null): void {
  loadSats()
  const had = sats.get(satKey(lat, lon, event))?.read ?? null
  if (had !== null && read !== null && read.at.getTime() > had.at.getTime()) prevSats.set(satKey(lat, lon, event), had)
  sats.set(satKey(lat, lon, event), { event, read })
  try {
    const keep: Record<string, unknown> = {}
    for (const [k, v] of sats) if (Date.now() - v.event <= SAT_KEEP_MS) keep[k] = v
    localStorage.setItem(BRIEF_SAT_KEY, JSON.stringify(keep))
  } catch {
    /* Kept for this session only. */
  }
  inputsVersion += 1
  for (const l of [...inputListeners]) l()
}
/** The satellite read kept for a spot's event (this session's, else this phone's), or null when none was taken. */
export function satFor(lat: number, lon: number, event: number): { read: SatRead | null } | null {
  loadSats()
  return sats.get(satKey(lat, lon, event)) ?? null
}
/**
 * SIMPLE-8 item 3: the newest satellite read kept for this spot, with its event, for the Weather page's one sky
 * word now (src/core/weatherSkyNow.ts, which judges its age by src/core/skyFace.ts nowSky). Only what the
 * briefing already read: nothing is asked.
 */
export function satLatestFor(lat: number, lon: number): { read: SatRead; event: Date } | null {
  loadSats()
  const prefix = `${lat.toFixed(2)},${lon.toFixed(2)}@`
  let best: { read: SatRead; event: Date } | null = null
  for (const [k, v] of sats) {
    if (!k.startsWith(prefix) || v.read === null) continue
    if (best === null || v.read.at.getTime() > best.read.at.getTime()) best = { read: v.read, event: new Date(v.event) }
  }
  return best
}
/** H10: the frame read before satFor's, this session; null with only one. */
export function satBeforeFor(lat: number, lon: number, event: number): SatRead | null {
  return prevSats.get(satKey(lat, lon, event)) ?? null
}
/** H10: the two latest frames toward the sun at an event show the deck closing the gap (src/core/skyTrend.ts gapClosing). */
export function gapClosingAt(lat: number, lon: number, event: number): boolean {
  return gapClosing(satBeforeFor(lat, lon, event), satFor(lat, lon, event)?.read ?? null)
}

/*
 * THE BRIEFING'S STORES, KEPT FRESH (Batch SIMPLE-4, Section 1.1). Each is
 * one question, asked by the one rule (src/lib/freshness.ts): on open, on
 * return to the app, every 10 minutes, after a failure, on Retry. A failed
 * refresh never puts an empty answer over a good one, and says why; a first
 * ask that fails is still an answer (the tile says "Didn't load · Retry"),
 * never a wait for ever. Forecasts are reused for at most STALE_AFTER_MS.
 * Each returns the stop, for an effect's cleanup; tests drive them directly
 * (src/lib/alwaysFresh.test.ts).
 */
const FRESH = { maxAgeMs: STALE_AFTER_MS, wait: true }
/** An Open-Meteo copy older than this, with Open-Meteo failing, gives way to the NWS hourly forecast (US only). */
export const NWS_AFTER_MS = 3 * 3_600_000
const oldest = (xs: readonly (number | null | undefined)[]): number | null => {
  const ok = xs.filter((x): x is number => typeof x === 'number' && Number.isFinite(x))
  return ok.length === 0 ? null : Math.min(...ok)
}

export function watchBriefFire(key: string, at: LatLon, today: string, timeZone: string): () => void {
  return keepFresh(
    'brief-fire',
    key,
    async (): Promise<Answer> => {
      const mid = eventsOn(dayIso(today, 1), at, timeZone)
      if (mid.sunrise === null || mid.sunset === null) {
        /* No sunrise or sunset to ask about (the polar day or night): answered, nothing to say. */
        putInputs(key, { fire: { week: { sunrise: null, sunset: null } } })
        return { ok: true, dataAt: Date.now() }
      }
      const first = eventsOn(dayIso(today, 0), at, timeZone)
      const last = eventsOn(dayIso(today, WEEK_DAYS - 1), at, timeZone)
      const startIso = (first.sunrise ?? first.sunset ?? new Date(`${today}T12:00:00Z`)).toISOString().slice(0, 10)
      const endIso = (last.sunset ?? last.sunrise ?? new Date(`${dayIso(today, WEEK_DAYS - 1)}T12:00:00Z`)).toISOString().slice(0, 10)
      const riseAz = getPosition(mid.sunrise, at.lat, at.lon).azimuth
      const setAz = getPosition(mid.sunset, at.lat, at.lon).azimuth
      const url = firePathsBothUrl(at, riseAz, setAz, startIso, endIso)
      const got = await fetchFirePathsBoth(at, riseAz, setAz, startIso, endIso, FRESH)
      const have = [got.sunrise, got.sunset].filter((p): p is FirePaths => p !== null)
      if (have.length === 0) {
        if (inputs.get(key)?.fire === undefined) putInputs(key, { fire: { week: { sunrise: null, sunset: null } } })
        return { ok: false, reason: got.reason ?? weatherMiss(url) ?? 'The sky forecast came back empty.' }
      }
      putInputs(key, { fire: { week: { sunrise: got.sunrise, sunset: got.sunset } } })
      const dataAt = oldest(have.map((p) => p.fetchedAt)) ?? Date.now()
      if (have.some((p) => p.stale === true)) return { ok: false, reason: weatherMiss(url) ?? 'Could not get a newer sky forecast.', dataAt }
      return { ok: true, dataAt }
    },
    { weather: true },
  )
}

const facingAsked = new Set<string>()
export function watchBriefSea(key: string, at: LatLon): () => void {
  return keepFresh(
    'brief-sea',
    key,
    async (): Promise<Answer> => {
      /*
       * The forecasts first, the beach's facing after (Batch M, Section 1): the
       * facing asks the map's sea polygons, which on a slow link took 8 s and
       * held the kept forecast off the home with it.
       */
      const [m, omWind] = await Promise.all([fetchMarine(at, FRESH).catch(() => null), fetchBriefWind(at, FRESH).catch(() => null)])
      /*
       * Batch SIMPLE-5, Section 0.5: Open-Meteo failed (no answer, or only a copy
       * over NWS_AFTER_MS old): the NWS hourly forecast, in the US. It says less
       * (no cloud by layer, no gusts, no weather code: those stay null, said as
       * "the forecast did not say"), so a younger Open-Meteo copy is kept over it.
       */
      const omAt = weatherFetchedAt(briefWindUrl(at))
      const omOut = omWind === null || omAt === null || Date.now() - omAt > NWS_AFTER_MS
      const nws = omOut ? await fetchNwsHourly(at).catch(() => null) : null
      const w = nws ?? omWind
      const nwsAt = nws === null ? null : Date.now()
      const had = inputs.get(key)?.sea
      /* SIMPLE-8d-2d, 6.3: which service answered is kept with the wind, so the Drone page's freshness line names it; a kept older answer keeps its own. */
      putInputs(key, { sea: { marine: m?.value ?? had?.marine ?? null, wind: w ?? had?.wind ?? null, ...windAnswer(nwsAt, omWind !== null, omAt, had) } })
      /*
       * Batch SIMPLE-5, Section 0: the beach's facing is asked beside the
       * forecast, not inside its answer: it reads the map's sea polygons, which
       * can take as long as they like on a slow link, and held the forecast
       * source past its deadline (a forecast that had arrived, said failed).
       */
      if (inputs.get(key)?.facing === undefined && !facingAsked.has(key)) {
        facingAsked.add(key)
        void coastFacing(at)
          .catch(() => 'unavailable' as const)
          /*
           * Phone, 5 Dec 2:49 PM: no offshore word on the Wind tile at 6 kt WNW in
           * Virginia Beach. 'unavailable' (the map tiles did not come) was kept as
           * null, "no beach", for the rest of the session: never asked again. Only
           * 'inland' is an answer; 'unavailable' leaves the facing unasked, so the
           * next refresh asks again (src/lib/useSurfSea.ts already did).
           */
          .then((f) => {
            if (f !== 'unavailable') putInputs(key, { facing: f === 'inland' ? null : Math.round(f.facing) })
          })
          .finally(() => facingAsked.delete(key))
      }
      const windAt = nwsAt ?? weatherFetchedAt(briefWindUrl(at))
      const seaAt = weatherFetchedAt(marineUrl(at)) ?? (m?.savedAt == null ? null : Date.parse(m.savedAt))
      const dataAt = oldest([windAt, m === null ? null : seaAt])
      const windMiss = nwsAt === null ? weatherMiss(briefWindUrl(at)) : null
      if (w === null) return { ok: false, reason: windMiss ?? "The forecast didn't load.", dataAt }
      if (windAt !== null && Date.now() - windAt > STALE_AFTER_MS) return { ok: false, reason: windMiss ?? 'Could not get a newer forecast.', dataAt }
      const seaMiss = weatherMiss(marineUrl(at))
      if (seaMiss !== null && (seaAt === null || Date.now() - seaAt > STALE_AFTER_MS)) return { ok: false, reason: seaMiss, dataAt }
      return { ok: true, dataAt: dataAt ?? Date.now() }
    },
    { weather: true },
  )
}

/** The stations near the next event, in the two hours before it. */
export function watchBriefStations(key: string, at: LatLon, event: number): () => void {
  return keepFresh('brief-stations', `${key}@${event}`, async (): Promise<Answer> => {
    /* Batch SIMPLE-7, H7: the stations' places (the ASOS list, off the boot code) are in before any report is kept, so "Dramatic sky now" reads them the moment the reports land. */
    const [list] = await Promise.all([fetchStationSkies(at), loadStationPlaces()])
    const had = inputs.get(key)?.stations
    /* fetchStationSkies says [] for a failure and for no station alike: an empty answer never replaces a report. */
    if (list.length === 0 && had !== undefined && had.length > 0) return { ok: false, reason: 'No station report came back.' }
    putInputs(key, { stations: list })
    return { ok: true, dataAt: Date.now() }
  })
}

/** The satellite along the sun's line, in the nowcast window; advected by the sea's wind at 500 hPa. */
export function watchBriefSat(key: string, at: LatLon, event: number): () => void {
  return keepFresh('brief-sat', `${key}@${event}`, async (): Promise<Answer> => {
    const seaWind = inputs.get(key)?.sea?.wind ?? null
    const e = new Date(event)
    const mps = seaWind === null ? null : hourlyAt(seaWind, 'wind_speed_500hPa', e)
    const from = seaWind === null ? null : hourlyAt(seaWind, 'wind_direction_500hPa', e)
    const airC = seaWind === null ? null : hourlyAt(seaWind, 'temperature_2m', e)
    let read: SatRead | null = null
    try {
      read = await fetchSatRead(at, getPosition(e, at.lat, at.lon).azimuth, e, new Date(), mps === null || from === null ? null : { mps, fromDeg: from }, airC)
    } catch {
      /* Answered with nothing: the call does not wait on it. */
      if (satFor(at.lat, at.lon, event) === null) putSatRead(at.lat, at.lon, event, null)
      return { ok: false, reason: "The satellite didn't load." }
    }
    /* A read that saw nothing does not replace one that did. */
    if (read !== null || satFor(at.lat, at.lon, event) === null) putSatRead(at.lat, at.lon, event, read)
    return { ok: true, dataAt: Date.now() }
  })
}

/*
 * The station's month of highs and lows from `from` (Batch SIMPLE-5, Section
 * 0.6): tide predictions do not go stale. NOAA publishes them ahead; one ask
 * brings MONTH_DAYS (src/lib/tideSheetData.ts), kept on the phone. So this is
 * a steady source: never said failed while it holds a table, and it asks the
 * network only when the table it holds runs short (under TIDE_AHEAD_MS left)
 * or is from an earlier day's ask than TIDE_REASK_MS. A copy saved on the
 * phone answers when NOAA does not.
 */
export const TIDE_AHEAD_MS = 7 * 86_400_000
export const TIDE_REASK_MS = 12 * 3_600_000
const tideAsked = new Map<string, number>()
export function watchBriefTides(key: string, stationId: string, from: Date): () => void {
  const k = `${key}@${stationId}`
  return keepFresh(
    'brief-tides',
    k,
    async (): Promise<Answer> => {
      const had = inputs.get(key)?.tides
      const asked = tideAsked.get(k)
      const last = had === undefined || had.length === 0 ? null : had[had.length - 1].at.getTime()
      if (asked !== undefined && last !== null && last - Date.now() >= TIDE_AHEAD_MS && Date.now() - asked < TIDE_REASK_MS) return { ok: true, dataAt: asked }
      const m = await fetchMonthExtremes(stationId, from).catch(() => null)
      if (m === null) {
        if (had === undefined) putInputs(key, { tides: [] })
        return { ok: false, reason: "The tide table didn't load." }
      }
      putInputs(key, { tides: m.value })
      const at = m.savedAt === null ? Date.now() : Date.parse(m.savedAt)
      tideAsked.set(k, at)
      return { ok: true, dataAt: at }
    },
    { steady: true },
  )
}

/*
 * SCOPE. 'week' is the briefing: today, tomorrow and the week. 'next' is the
 * menu's cards (Batch H, Section 3): only the next two sunrises or sunsets,
 * the sea and the wind, so opening the menu costs a few questions, most of
 * them the Sky fire page's own, kept for the hour.
 */
export function useBriefing(venue: LatLon | null, timeZone: string, now: Date, open: boolean, scope: 'week' | 'next' | 'sea' = 'week'): Briefing {
  /* 'sea' (Batch J, Section 7): the Water card's own beach, when it is not the venue: the sea, the wind and the tide only. */
  const sky = scope !== 'sea'
  const today = venueToday(now, timeZone)
  const lat = venue?.lat ?? null
  const lon = venue?.lon ?? null
  const key = lat === null || lon === null ? null : briefKey({ lat, lon }, today)
  const version = useSyncExternalStore(subscribeInputs, inputsNow, inputsNow)
  const got = key === null ? undefined : inputs.get(key)

  /*
   * Sky colour: sunrise and sunset, the whole week, in ONE request (Batch M,
   * Section 1: fetchFirePathsBoth). Each line on tomorrow's bearing; the menu
   * ('next') asks the same question, so it is the same kept answer. Batch
   * SIMPLE-4, Section 1.1: every store here is kept fresh by the one rule
   * (src/lib/freshness.ts keepFresh), not asked once per day.
   */
  useEffect(() => (!open || !sky || key === null || lat === null || lon === null ? undefined : watchBriefFire(key, { lat, lon }, today, timeZone)), [open, key, lat, lon, today, timeZone, sky])

  /* The sea, the wind, the beach's facing. */
  useEffect(() => (!open || key === null || lat === null || lon === null ? undefined : watchBriefSea(key, { lat, lon })), [open, key, lat, lon])

  /* The stations, only in the two hours before today's or tomorrow's next event (as the Sky fire page). */
  const nextEvent = useMemo(() => {
    if (lat === null || lon === null) return null
    const all = [0, 1].flatMap((n) => KINDS.map((k) => eventsOn(dayIso(today, n), { lat, lon }, timeZone)[k])).filter((e): e is Date => e !== null && e.getTime() > now.getTime() - 30 * 60_000)
    return all.sort((a, b) => a.getTime() - b.getTime())[0] ?? null
  }, [lat, lon, today, timeZone, now])
  const soon = nextEvent !== null && nextEvent.getTime() - now.getTime() <= 2 * 3_600_000
  const stationsEvent = soon ? nextEvent.getTime() : null
  useEffect(() => (!open || !sky || stationsEvent === null || key === null || lat === null || lon === null ? undefined : watchBriefStations(key, { lat, lon }, stationsEvent)), [open, sky, stationsEvent, key, lat, lon])

  /*
   * THE SATELLITE, in the nowcast window only (3 h to 30 min before the next
   * event, src/core/goesNowcast.ts): its look toward the sun overrides the
   * models where infrared can speak. Advected by the wind at 500 hPa; the
   * ground reference is the forecast's air at 2 m. Kept per spot and event
   * (putSatRead), so every screen and every later mount reads the same one.
   */
  const satDue = nextEvent !== null && inNowcast(nextEvent, now)
  const satEvent = satDue ? nextEvent.getTime() : null
  const seaReady = got?.sea?.wind != null
  useEffect(() => (!open || !sky || satEvent === null || key === null || lat === null || lon === null || !seaReady ? undefined : watchBriefSat(key, { lat, lon }, satEvent)), [open, sky, satEvent, key, lat, lon, seaReady])

  /* The observations before the next event (Batch J): the deck over you by its real height. */
  const stationList = soon ? (got?.stations ?? null) : null
  const st0 = stationList?.[0] ?? null
  const obs = useSkyObs(!sky || lat === null || lon === null ? null : { lat, lon }, nextEvent, st0 === null ? null : { id: st0.sky.station, sky: st0.sky }, null, now)

  /* The tide: the nearest station's month of highs and lows, from the start of today. */
  const tide = useTide(open ? venue : null, open ? now : null)
  const stationId = tide.status === 'ok' ? tide.station.id : null
  /* SIMPLE-8d-1e 4: the model's tide (no NOAA station within 50 km) has no station month to wait for. */
  const tideNone = tide.status === 'no-station' || tide.status === 'unavailable' || tide.status === 'model'
  useEffect(() => {
    if (!open || key === null || stationId === null) return
    return watchBriefTides(key, stationId, zonedTimeToUtc(today, '00:00', timeZone) ?? now)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key, stationId])

  /* Batch SIMPLE-4, Section 1.2: observations that failed are answered (the tile says so), not pending for ever; read here so the call below moves when they fail. */
  const obsKey = lat === null || lon === null ? null : skyObsKey({ lat, lon }, nextEvent, st0?.sky.station ?? null)
  const obsFailed = skyObsFailed(obsKey)

  return useMemo((): Briefing => {
    if (key === null || lat === null || lon === null) return { status: 'loading', days: [], facing: null, checkedAt: null, wx: null, turns: [], settled: { sky: false, sea: false, facing: false, tide: false }, fresh: { sea: [], sky: [], tide: [] } }
    const at = { lat, lon }
    const f = got?.fire ?? null
    const s = got?.sea ?? null
    const st = stationList
    const station = st?.[0] !== undefined && st[0].at !== '' ? { sky: st[0].sky, at: new Date(st[0].at) } : null
    const ext = got?.tides ?? null
    const facing = got?.facing ?? null
    const factor = factorHere(at)
    const days: DayBrief[] = []
    for (let n = 0; n < (scope === 'week' ? WEEK_DAYS : 2); n += 1) {
      const iso = dayIso(today, n)
      const start = zonedTimeToUtc(iso, '00:00', timeZone) ?? new Date(`${iso}T00:00:00Z`)
      const end = new Date(start.getTime() + 86_400_000)
      const events = eventsOn(iso, at, timeZone)
      const verdicts: Record<Kind, FireVerdict | null> = { sunrise: null, sunset: null }
      const reads: Record<Kind, CallRead | null> = { sunrise: null, sunset: null }
      for (const kind of KINDS) {
        const e = events[kind]
        if (e === null || f === null) continue
        const data = f.week[kind]
        /* Batch SIMPLE-5, C1: worked once per forecast for every screen (src/lib/keptVerdict.ts). */
        verdicts[kind] = data === null ? null : keptVerdict(data, nearestHour(e), { event: e, kind, venue: at, station, facing })
        const satHere = satFor(lat, lon, e.getTime())?.read ?? null
        const obsHere = nextEvent !== null && e.getTime() === nextEvent.getTime() ? obs : null
        reads[kind] = eventCall(verdicts[kind], kind, e, now, satHere, { venue: at, truth: obsHere?.truth ?? null, gap: obsHere?.gap ?? null, gapAt: obsHere == null ? null : new Date(obsHere.at), sky: station, winds: obsHere?.profile == null ? null : (t: Date) => windsNear(obsHere.profile?.windsByHour ?? [], t) })
      }
      const left = KINDS.map((k) => reads[k]).filter((r): r is CallRead => r !== null && (n > 0 || r.event.getTime() > now.getTime() - 30 * 60_000))
      const call = dayCall(left)

      /* The sea and the wind, by the hour, 5 AM to 8 PM local: the hours you shoot. */
      const hours = Array.from({ length: 16 }, (_, i) => new Date(start.getTime() + (5 + i) * 3_600_000 + 1_800_000))
      const w = s?.wind ?? null
      const wind: WindHourIn[] = hours.map((h) => ({
        at: h,
        /* Sanity (Batch QA, Section 4): no negative wind, no gust under it. */
        mps: w === null ? null : saneWind(hourlyAt(w, 'wind_speed_10m', h)),
        gustMps: w === null ? null : saneGust(hourlyAt(w, 'wind_gusts_10m', h), hourlyAt(w, 'wind_speed_10m', h)),
        /* Calm has no direction (src/lib/windNow.ts calmDirection, Batch QA, Section 0B). */
        fromDeg: w === null ? null : calmDirection(hourlyAt(w, 'wind_speed_10m', h), hourlyAt(w, 'wind_direction_10m', h)),
        /* Batch SIMPLE-3, Section 1c: never under 0.9 of the hour's own 10 m wind (src/core/windProfile.ts saneAloft). */
        highMps: w === null ? null : (saneAloft(saneWind(hourlyAt(w, 'wind_speed_10m', h)), hourlyAt(w, 'wind_speed_120m', h))?.mps ?? null),
      }))
      const surf: SurfBar[] = []
      let periodAtMax: number | null = null
      if (s?.marine != null) {
        for (const [i, h] of hours.entries()) {
          const sh = surfAt(s.marine, h, facing, factor)
          if (sh === null) continue
          const wh = wind[i]
          /* The Surf page's shape (src/core/surf.ts): Clean is light or offshore; with no direction, never Messy. */
          const shape = wh.mps === null ? null : surfShape(wh.mps, wh.fromDeg ?? 0, wh.fromDeg === null ? null : facing)
          surf.push({ at: h, faceFt: sh.estimate.faceFt, clean: shape === 'Clean', shape, swellFt: sh.swellFt, windWaveFt: sh.windWaveFt })
          if (periodAtMax === null || sh.estimate.faceFt >= Math.max(...surf.map((b) => b.faceFt))) periodAtMax = sh.periodS
        }
      }
      const maxBar = surf.length === 0 ? null : surf.reduce((a, b) => (b.faceFt > a.faceFt ? b : a))
      const strongest = wind.filter((x) => x.mps !== null).reduce<WindHourIn | null>((a, b) => (a === null || (b.mps ?? 0) > (a.mps ?? 0) ? b : a), null)
      const gustMax = wind.reduce<number | null>((a, b) => (b.gustMps === null ? a : Math.max(a ?? 0, b.gustMps)), null)
      /* The wind's side at the day's call, else at noon. */
      const callHour = call?.event ?? new Date(start.getTime() + 12 * 3_600_000)
      const atCall = wind.reduce<WindHourIn | null>((a, b) => (a === null || Math.abs(b.at.getTime() - callHour.getTime()) < Math.abs(a.at.getTime() - callHour.getTime()) ? b : a), null)
      const tag = windTag(atCall?.fromDeg ?? null, facing)
      days.push({
        iso,
        index: n,
        start,
        end,
        events,
        verdicts,
        reads,
        call,
        surf,
        surfWords: surfLine(surf, periodAtMax),
        surfTag: maxBar === null ? null : surfTag(maxBar.faceFt, maxBar.shape),
        surfClean: maxBar?.clean ?? false,
        wind,
        windTag: tag,
        windMaxKt: kt(strongest?.mps ?? null),
        gustMaxKt: kt(gustMax),
        windFrom: strongest?.fromDeg ?? null,
        windLevel: windLevel(kt(strongest?.mps ?? null)),
        windOffshore: tag === 'Offshore',
        tide: ext === null || ext.length === 0 ? null : tideDay(ext, start, end, n === 0 ? now : null),
        moon: moonOn(new Date(start.getTime() + 12 * 3_600_000)),
        certainty: certainty(call ?? reads.sunset ?? reads.sunrise, n),
      })
    }
    const times = [f, s].filter((x) => x !== null)
    const fetched = f === null ? [] : [f.week.sunrise, f.week.sunset].map((x) => x?.fetchedAt).filter((t): t is number => typeof t === 'number')
    const skyModels = f === null ? [] : FIRE_MODELS.filter((m) => [f.week.sunrise, f.week.sunset].some((x) => (x?.byModel[m]?.length ?? 0) > 0))
    const obsMissing = obs === null && !obsFailed
    const obsPending = obsDue(nextEvent, now) && (obsMissing || (soon && got?.stations === undefined))
    /* Section 0: whether each part has answered (or said why not), so a screen can wait for a whole answer rather than draw half of one. */
    const settled = {
      /* The satellite is asked once the sea's wind is in; a sea that answered with no wind cannot ask it, and does not hold the call. */
      sky: !sky || (f !== null && (!soon || got?.stations !== undefined) && (satEvent === null || satFor(lat, lon, satEvent) !== null || (s !== null && s.wind === null)) && !obsPending),
      sea: s !== null,
      facing: got?.facing !== undefined,
      tide: ext !== null || tideNone,
    }
    const fresh = {
      sea: [freshKey('brief-sea', key)],
      sky: !sky
        ? []
        : [
            freshKey('brief-fire', key),
            ...(stationsEvent === null ? [] : [freshKey('brief-stations', `${key}@${stationsEvent}`)]),
            ...(satEvent === null || s?.wind == null ? [] : [freshKey('brief-sat', `${key}@${satEvent}`)]),
            ...(obsDue(nextEvent, now) && obsKey !== null ? [freshKey('sky-obs', obsKey)] : []),
          ],
      tide: stationId === null ? [] : [freshKey('brief-tides', `${key}@${stationId}`)],
    }
    const drama = !sky || nextEvent === null ? null : dramaNow(at, now, st, { read: satFor(lat, lon, nextEvent.getTime())?.read ?? null, event: nextEvent }, obs?.profile?.windsByHour ?? null)
    return { status: times.length === (sky ? 2 : 1) ? 'ready' : 'loading', days, facing, checkedAt: fetched.length === 0 ? null : Math.max(...fetched), skyModels, obsPending, wx: s?.wind ?? null, wxFrom: s?.windFrom ?? null, wxAt: s?.windAt ?? null, turns: ext ?? [], settled, fresh, drama }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, lat, lon, got, version, stationList, satEvent, tideNone, obs, nextEvent, soon, sky, today, timeZone, now, scope, stationId, stationsEvent, obsKey, obsFailed])
}

