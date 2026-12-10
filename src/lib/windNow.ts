/*
 * ONE WIND NOW (Batch Map A2/A4). The home's wind card, its hero line and
 * the Wind page's headline each read the wind at this hour their own way
 * (the briefing's hours, the hero's hourly, the five models' median). Now
 * they read this: the briefing's wind (fetchBriefWind, through the forecast
 * cache, the path that works on cellular) at this hour's half past, said one
 * way. The Wind page's models draw the dial, the strip and the spread; when
 * they have not arrived the page still has this (A4: never a blank page).
 */
import type { Hourly } from './tideSheetData.ts'
import type { BarSpan, WindHour, WindStrip } from '../core/layerTimeline.ts'
import { hourHolding, leanedModelHours, oneWindHours, stripHours } from '../core/windCharts.ts'
import type { WindModels } from './windModelsData.ts'
import { CALM_KT, CALM_MPS, calmDirection, halfHour, isCalm } from '../core/markerWind.ts'
import { nowcastAt, nowcastWeight, obsFresh, type StationObs } from '../core/nowcast.ts'
import { hourlyAt } from './tideSheetData.ts'
import { saneAzimuth, saneGust, saneWind } from '../core/sanity.ts'
import { saneAloft } from '../core/windProfile.ts'
import { compass } from './tideWords.ts'
import { windIn, windUnitLabel, type WindUnit } from './units.ts'

export interface WindNow {
  mps: number
  fromDeg: number | null
  gustMps: number | null
}

/* Calm has no direction (Batch QA, Section 0B); the rule and the half hour live in src/core/markerWind.ts, the one place a wind at the marker is computed (Batch 3D, Section 4.1). */
export { CALM_KT, CALM_MPS, calmDirection, isCalm, halfHour }

/** The model's wind at the hour, raw. */
export function modelWindAt(wx: Hourly | null, t: Date): WindNow | null {
  if (wx === null) return null
  const at = halfHour(t)
  /* Sanity (Batch QA, Section 4, src/core/sanity.ts): no negative wind, no gust under it, a bearing 0-360. */
  const mps = saneWind(hourlyAt(wx, 'wind_speed_10m', at))
  if (mps === null) return null
  return { mps, fromDeg: calmDirection(mps, saneAzimuth(hourlyAt(wx, 'wind_direction_10m', at))), gustMps: saneGust(hourlyAt(wx, 'wind_gusts_10m', at), mps) }
}

/*
 * Batch MAP2, Section 2: the wind at `t`, leaned toward a station's report
 * under an hour old (src/core/nowcast.ts), fading back to the model over
 * three hours. Every screen passes the same report (src/lib/useStationObs.ts).
 */
export function windAt(wx: Hourly | null, t: Date, obs: StationObs | null = null, now: Date = new Date()): WindNow | null {
  const lean = obsFresh(obs, now) ? obs : null
  const w = nowcastAt((tt) => modelWindAt(wx, tt), lean, halfHour(t)) as WindNow | null
  return w === null ? null : { ...w, fromDeg: calmDirection(w.mps, w.fromDeg) }
}

/*
 * THE ONE WIND AT 400 FT (Batch SIMPLE-3, Section 1c). The home's Drone tile
 * read the briefing's day hours, 5:30 AM to 8:30 PM, so at 11:14 PM it said
 * 8:30 PM's 120 m; the Drone page read the 120 m at the hour; neither knew
 * the station the 10 m wind leans on. Now both read this: the same series
 * as windAt (the brief's), the same half hour, and the surface wind windAt
 * gives (station-leaned), with 400 ft never under ALOFT_MIN_RATIO of it
 * unless `measuredMps` (a measured profile) says otherwise
 * (src/core/windProfile.ts saneAloft). `surface` is that same windAt, for
 * the screen that shows both.
 */
export interface AloftNow {
  mps: number
  /** Held up to 0.9 of the surface wind: the model's 120 m was under it. */
  floored: boolean
  measured: boolean
  /** The model's own 120 m at that half hour, m/s. */
  modelMps: number | null
  /** windAt at the same time, the wind the home shows. */
  surface: WindNow | null
}
export function droneWindAt(wx: Hourly | null, t: Date, obs: StationObs | null = null, now: Date = new Date(), measuredMps: number | null = null): AloftNow | null {
  const surface = windAt(wx, t, obs, now)
  const modelMps = wx === null ? null : saneWind(hourlyAt(wx, 'wind_speed_120m', halfHour(t)))
  const got = saneAloft(surface?.mps ?? null, modelMps, measuredMps)
  return got === null ? null : { ...got, modelMps, surface }
}

/*
 * EVERY HOUR AT 400 FT BY THE SAME RULE (Batch SIMPLE-4, 3.4). droneWindAt
 * fixed the home's Drone tile, the Drone page's headline and the menu on
 * 24 Nov (af749e3), but the Drone page's hour bars and height grid still read
 * the series' raw 120 m and raw 10 m, and the Wind page's "At 400 ft" the
 * five models' raw 120 m median: in the 23 Nov 11:14 PM run, 8 kt at 400 ft
 * under an 18 kt headline on both pages. Each hour here is droneWindAt's: the
 * 10 m leaned to the station (leanHourly, windAt by the hour), 120 m held at
 * ALOFT_MIN_RATIO of it (src/core/windProfile.ts saneAloft).
 */
export interface AloftHour {
  at: Date
  /** The wind at 400 ft, m/s: the floored 120 m. */
  mps: number | null
  /** The 10 m wind, leaned to the station where its report still weighs. */
  mps10: number | null
  /** The same as `mps`, for the height grid's 400 ft row. */
  mps120: number | null
}
export function aloftHours(wx: Hourly | null, obs: StationObs | null = null, now: Date = new Date()): AloftHour[] {
  const leaned = leanHourly(wx, obs, now)
  if (leaned === null) return []
  return leaned.times.map((t, i) => {
    const mps10 = saneWind(leaned.values.wind_speed_10m?.[i] ?? null)
    const aloft = saneAloft(mps10, saneWind(leaned.values.wind_speed_120m?.[i] ?? null))?.mps ?? null
    return { at: new Date(t), mps: aloft, mps10, mps120: aloft }
  })
}

/*
 * SIMPLE-8, 4.13: THE ONE WIND BY THE HOUR. Each hour of `span` (on the
 * hour) is windAt at that hour: the briefing's forecast, read at its half
 * past, leaned toward a station's report under an hour old and fading back
 * to the forecast over three hours (src/core/nowcast.ts). The home's Wind
 * tile reads windAt at now + 2 h, + 4 h; the hour that holds that time here
 * is the same call, so the tile, Wind › Charts (bars and "building to") and
 * the Wind page's hour strip say one number for one hour. The station rule
 * is the one "now" has had since Batch MAP2: a report under an hour old
 * leads, and every screen passes the same report (src/lib/useStationObs.ts).
 * An hour the forecast did not say stays null, never a zero.
 */
export function windHours(wx: Hourly | null, span: BarSpan, obs: StationObs | null = null, now: Date = new Date()): WindHour[] {
  return Array.from({ length: span.hours }, (_, i) => {
    const w = windAt(wx, new Date(span.from.getTime() + i * 3_600_000), obs, now)
    return w === null ? { mps: null, gustMps: null, fromDeg: null } : { mps: w.mps, gustMps: w.gustMps, fromDeg: w.fromDeg }
  })
}

/** "9 kt WNW": the speed in the user's unit, and where it is from. */
export function windWords(w: WindNow | null, unit: WindUnit): string | null {
  if (w === null) return null
  const v = windIn(w.mps, unit)
  if (v === null) return null
  if (isCalm(w.mps)) return 'Calm'
  return `${Math.round(v)} ${windUnitLabel(unit)}${w.fromDeg === null ? '' : ` ${compass(w.fromDeg)}`}`
}

/** "gusts 16 kt", or null. */
export function gustWords(w: WindNow | null, unit: WindUnit): string | null {
  const v = w === null ? null : windIn(w.gustMps, unit)
  return v === null ? null : `gusts ${Math.round(v)} ${windUnitLabel(unit)}`
}

/*
 * THE WEEK'S WIND WITH "NOW" LEANED (Batch FIX, Section 1): the hours the
 * station's report still weighs on carry windAt's wind, the rest the
 * model's untouched. Each hour's stamp holds the wind at its half past, the
 * hour windAt reads, so a reader of the hour that holds now (the surf call,
 * src/lib/surfPageData.ts) reads exactly the home's and the Wind page's.
 */
export function leanHourly(wx: Hourly | null, obs: StationObs | null, now: Date = new Date()): Hourly | null {
  if (wx === null || obs === null || !obsFresh(obs, now)) return wx
  const speed = wx.values.wind_speed_10m
  if (speed === undefined) return wx
  const dir = wx.values.wind_direction_10m ?? speed.map(() => null)
  const gust = wx.values.wind_gusts_10m ?? speed.map(() => null)
  const s2 = [...speed]
  const d2 = [...dir]
  const g2 = [...gust]
  let moved = false
  wx.times.forEach((t, i) => {
    const at = halfHour(new Date(t))
    if (nowcastWeight(obs.at, at) === 0) return
    const w = windAt(wx, at, obs, now)
    if (w === null) return
    s2[i] = w.mps
    d2[i] = w.fromDeg
    g2[i] = w.gustMps
    moved = true
  })
  return moved ? { times: wx.times, values: { ...wx.values, wind_speed_10m: s2, wind_direction_10m: d2, wind_gusts_10m: g2 } } : wx
}

/*
 * SIMPLE-8b, 0.2: THE ONE WIND NOW IS THE HOUR THAT HOLDS NOW. At the wind
 * audit's pier (the briefing's forecast refused, Oceana airport 02007KT 34 min
 * old) Charts' big word and Now row said 25 kt, the five models' raw median
 * this hour, while the line and the grid's ground cell drew the map strip's
 * hours, leaned to the station: 10 kt. The page's hours are the first source
 * that says any (the briefing's leaned, the map's strip leaned, the models'
 * median now leaned too, src/core/windCharts.ts leanedModelHours), and the
 * wind now is that series' hour holding now: windAt itself when the briefing
 * answered (the home tile's), never a second source.
 */
export function oneWindPage(wx: Hourly | null, strip: WindStrip | null, models: WindModels | null, span: BarSpan, obs: StationObs | null, now: Date): { picked: { from: 'forecast' | 'map' | 'models' | null; hours: WindHour[] }; shared: WindNow | null } {
  const picked = oneWindHours([['forecast', windHours(wx, span, obs, now)], ['map', strip === null ? null : stripHours(strip, span)], ['models', models === null ? null : leanedModelHours(models.hours, models.byLevel.ground, span, obs, now)]] as const)
  const told = windAt(wx, now, obs, now)
  const h0 = hourHolding(picked.hours, span, now)
  const shared: WindNow | null = picked.from === 'forecast' && told !== null ? told : h0 === null ? null : { mps: h0.mps as number, fromDeg: calmDirection(h0.mps, h0.fromDeg), gustMps: h0.gustMps }
  return { picked, shared }
}
