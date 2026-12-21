/*
 * THE TEMPERATURE NOW, AND TODAY'S HIGH AND LOW (SIMPLE-8, 4.1). 9 Dec at
 * 7:46 AM in Virginia Beach every screen said 45° (H 53 L 45) while Apple
 * said 35° (57/33): our 45° was the forecast's 7 AM hour (Open-Meteo's
 * temperature_2m), read by hourlyAt on the home tile, the Weather page, the
 * menu and the old home alike. KNTU (Oceana, 6 km away) had reported 1.1 °C
 * (34 °F) at 6:56 AM, and its METAR was on the phone already (the station
 * store's airport reports, src/lib/useStationObs.ts), read for wind, sky and
 * fog but never for the air. The night's low was the forecast's too.
 *
 * Now, one rule for every screen:
 *
 *   now        the nearest airport whose report is under TEMP_OBS_MAX_MS
 *              (60 min) old and carries a temperature; else the forecast's
 *              hour, and `from` says so; else nothing (a dash)
 *   high/low   today's (the venue's calendar day): that station's reports
 *              since local midnight, now's reading, and the forecast's hours
 *              still to come; a past forecast hour counts only where no
 *              report lies within half an hour of it (a history that did not
 *              come back leaves the forecast in its place, never a gap)
 *
 * Arithmetic only. src/lib/tempNowHere.ts feeds it; the screens say it.
 */
import { metarAir } from './fogRisk.ts'
import { metarTime } from './metar.ts'
import { localDate } from './moonTimes.ts'

/** A report older than this is not now (SIMPLE-8, 4.1: "under 60 min old"). */
export const TEMP_OBS_MAX_MS = 60 * 60_000
/** A report "ahead" of the phone's clock by more than this is a clock problem, not now. */
const AHEAD_MS = 10 * 60_000
/** A past forecast hour with a report this close is covered by the report. */
const COVER_MS = 30 * 60_000

/** One airport's air at one time. */
export interface TempReading {
  at: Date
  tempC: number
  /** The report's dew point, when it gave one (the drone page's lens fog pairs it with the station's air). */
  dewC?: number | null
}

/** One airport: what the page calls it ("Oceana"), its distance, its latest report and any earlier ones. */
export interface TempStation {
  id: string
  name: string
  km: number
  latest: TempReading | null
  /** Earlier reports (any order); may be empty when the history did not come back. */
  past: readonly TempReading[]
}

export interface TempNow {
  tempC: number | null
  from: 'station' | 'forecast' | null
  /** The station that said it, when one did. */
  station: { id: string; name: string; at: Date } | null
  /** That report's dew point (null from the forecast, or when the report gave none). */
  dewC: number | null
}

const fresh = (r: TempReading | null, now: Date): r is TempReading => r !== null && now.getTime() - r.at.getTime() <= TEMP_OBS_MAX_MS && r.at.getTime() <= now.getTime() + AHEAD_MS

/*
 * SIMPLE-8b, 1.12 (10 Dec 7:56–7:58 AM: the home 47° "Oceana · 7:56", the
 * Weather page 46° "Fentress station · 7:58", L46 against L45). Both read this
 * rule from one store, but a minute apart: the navy fields report hourly at
 * :56 and :58, a report is "now" for 60 min, and the store asks every 10 min,
 * so for a few minutes each hour the nearer station's last report has aged
 * out and its next is not yet on the phone. Nearest-fresh then names the other
 * station, and the next load names the first again. `held`, the station "now"
 * last named for this spot (src/lib/tempNowHere.ts), keeps its place while its
 * own report is fresh; only when it goes stale does the nearest take over.
 */
/** The station whose report says now: the held one while its report is fresh, else the nearest with a fresh temperature; null when none is. */
export function tempStation(stations: readonly TempStation[], now: Date, held: string | null = null): TempStation | null {
  const kept = held === null ? undefined : stations.find((s) => s.id === held && fresh(s.latest, now))
  if (kept !== undefined) return kept
  return [...stations].filter((s) => fresh(s.latest, now)).sort((a, b) => a.km - b.km || (b.latest as TempReading).at.getTime() - (a.latest as TempReading).at.getTime())[0] ?? null
}

/** Now's temperature: the station's report under an hour old, else the forecast's, else nothing. */
export function tempNow(stations: readonly TempStation[], forecastC: number | null, now: Date, held: string | null = null): TempNow {
  const s = tempStation(stations, now, held)
  if (s !== null && s.latest !== null) return { tempC: s.latest.tempC, from: 'station', station: { id: s.id, name: s.name, at: s.latest.at }, dewC: s.latest.dewC ?? null }
  if (forecastC !== null && Number.isFinite(forecastC)) return { tempC: forecastC, from: 'forecast', station: null, dewC: null }
  return { tempC: null, from: null, station: null, dewC: null }
}

/** Said quietly under the number: "Oceana station · 7:35 AM" ("Oceana · 7:35 AM" where room is short), or "forecast"; nothing when nothing said it. */
export function tempSourceLine(n: TempNow, clock: (d: Date) => string, short = false): string | null {
  if (n.from === 'station' && n.station !== null) return `${n.station.name}${short ? '' : ' station'} · ${clock(n.station.at)}`
  return n.from === 'forecast' ? 'forecast' : null
}

export interface DayHiLo {
  hiC: number | null
  loC: number | null
  /** At least one station report went into them. */
  observed: boolean
}

/**
 * Today's high and low at the venue: the now-station's reports since local
 * midnight (and now's reading), with the forecast's hours of today still to
 * come and the past hours no report covers.
 */
export function todayHiLo(station: TempStation | null, forecast: readonly { at: Date; tempC: number | null }[], nowC: TempNow, now: Date, timeZone: string): DayHiLo {
  const today = localDate(now, timeZone)
  const isToday = (d: Date) => localDate(d, timeZone) === today
  const reports = station === null ? [] : [...station.past, ...(station.latest === null ? [] : [station.latest])].filter((r) => r.at.getTime() <= now.getTime() + AHEAD_MS && isToday(r.at) && Number.isFinite(r.tempC))
  const covered = (t: Date) => reports.some((r) => Math.abs(r.at.getTime() - t.getTime()) <= COVER_MS)
  const hours = forecast.filter((h): h is { at: Date; tempC: number } => h.tempC !== null && Number.isFinite(h.tempC) && isToday(h.at) && (h.at.getTime() > now.getTime() || !covered(h.at)))
  const vals = [...reports.map((r) => r.tempC), ...hours.map((h) => h.tempC), ...(nowC.tempC === null ? [] : [nowC.tempC])]
  if (vals.length === 0) return { hiC: null, loC: null, observed: false }
  return { hiC: Math.max(...vals), loC: Math.min(...vals), observed: reports.length > 0 || nowC.from === 'station' }
}

/** One airport's raw METARs (the newest and earlier ones) as temperature readings; reports without a time or a temperature are left out. */
export function metarTemps(raws: readonly string[], now: Date): TempReading[] {
  return raws.flatMap((raw) => {
    const at = metarTime(raw, now)
    const air = metarAir(raw)
    const t = air.tempC
    return at === null || t === null || !Number.isFinite(t) ? [] : [{ at, tempC: t, dewC: air.dewC }]
  })
}

/**
 * Feels-like now beside a station's temperature: the forecast's feels-like
 * moved by the station's miss (what wind and damp add or take is the
 * forecast's; the air under it is the station's). The forecast's own when
 * the forecast said now. Null when the forecast did not say.
 */
export function feelsNow(feelsForecastC: number | null, forecastC: number | null, n: TempNow): number | null {
  if (feelsForecastC === null) return null
  if (n.from !== 'station' || n.tempC === null || forecastC === null) return feelsForecastC
  return feelsForecastC + (n.tempC - forecastC)
}

/**
 * SIMPLE-8d-1d 4: TODAY'S HIGH AND LOW, ONE PAIR ON EVERY ROW. 14 Dec the
 * Weather page's header said H 67° (todayHiLo: the reports and the forecast's
 * hours) while its 7-day row said 68° (the six-model blend's daily high, which
 * todayRow only widened with the reports when there were some). Today's row,
 * the header, the 7 days page and the home's tile all say the day's own pair
 * (src/lib/tempNowHere.ts); the blend's day only where the day's own is not
 * known.
 */
export function todayShown(lo: number | null, hi: number | null, day: { loC: number | null; hiC: number | null }): { lo: number | null; hi: number | null } {
  return { lo: day.loC ?? lo, hi: day.hiC ?? hi }
}

/** A week row's low and high for today, with the day's own (todayHiLo) in them: the reports can only widen the forecast's range. */
export function todayRow(lo: number | null, hi: number | null, day: DayHiLo): { lo: number | null; hi: number | null } {
  if (!day.observed) return { lo, hi }
  const pick = (a: number | null, b: number | null, f: (x: number, y: number) => number) => (a === null ? b : b === null ? a : f(a, b))
  return { lo: pick(lo, day.loC, Math.min), hi: pick(hi, day.hiC, Math.max) }
}
