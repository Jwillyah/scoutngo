/*
 * STORM MODE, THE TWO OBSERVED FACTS (Batch SIMPLE-4, Section 4.1).
 *
 * Under the warning card, in a storm, two things a station measured, each
 * with the station and the time it was measured, and nothing when either is
 * not known:
 *
 *   water   the tide station's OBSERVED level minus NOAA's PREDICTED level
 *           at the same minute, same station, same datum: "+2 ft above
 *           normal". "Normal" is the astronomical tide NOAA published; the
 *           difference is the storm's push on the water. Only from a
 *           published prediction curve (a curve this app derived from the
 *           turns is not NOAA's prediction), only while the observation is
 *           WATER_FRESH_MS old or less.
 *   gust    the nearest station with a gust in a fresh report: the peak
 *           wind group of an airport's METAR remarks ("PK WND 25041/1536":
 *           41 kt at 15:36 UTC) when it has one, else the report's own gust
 *           group, at the report's time.
 *
 * Arithmetic only. No word here says the water or the wind is safe, low or
 * fine: a level below the prediction is said as a number below normal.
 */
import { parseMetarWind } from './metar.ts'
import type { TideSample } from './tide.ts'
import { airportName } from './stationNames.ts'

/** An observation older than this is not said. CO-OPS publishes its six-minute water levels within minutes. */
export const WATER_FRESH_MS = 30 * 60_000
/** Two curve samples further apart than this do not bracket a minute well enough to say a prediction for it. */
export const CURVE_GAP_MS = 30 * 60_000
/** A gust older than this is not said (the station store's own limit, src/lib/nearWind.ts MAX_AGE_MS). */
export const GUST_FRESH_MS = 75 * 60_000

const FT_PER_M = 1 / 0.3048
const KT = 0.514444

export interface WaterObs {
  at: Date
  /** Feet, on the same datum as the prediction curve (MLLW). */
  feet: number
}

/** NOAA's predicted level at `at`, straight between the published samples either side; null when the curve does not cover it. */
export function predictedAt(curve: readonly TideSample[], at: Date): number | null {
  const t = at.getTime()
  for (let i = 0; i < curve.length - 1; i += 1) {
    const a = curve[i]
    const b = curve[i + 1]
    if (t < a.at.getTime() || t > b.at.getTime()) continue
    const span = b.at.getTime() - a.at.getTime()
    if (span > CURVE_GAP_MS) return null
    if (span === 0) return a.feet
    return a.feet + ((b.feet - a.feet) * (t - a.at.getTime())) / span
  }
  return null
}

/** Observed minus predicted, feet; null when the observation is stale or from the future, or the curve does not cover it. */
export function waterAnomalyFt(obs: WaterObs | null, curve: readonly TideSample[], now: Date): number | null {
  if (obs === null || !Number.isFinite(obs.feet)) return null
  const age = now.getTime() - obs.at.getTime()
  if (age > WATER_FRESH_MS || age < -10 * 60_000) return null
  const p = predictedAt(curve, obs.at)
  return p === null ? null : obs.feet - p
}

/**
 * "+2 ft above normal", "−1.5 ft below normal", "+0.3 ft above normal", "at
 * the predicted level". Feet: to the half foot from a foot up, to the tenth
 * under it (a gauge reads to about a tenth). Metres: to the tenth.
 */
export function waterWords(diffFt: number, unit: 'ft' | 'm'): string {
  const v = unit === 'ft' ? diffFt : diffFt / FT_PER_M
  const step = unit === 'ft' && Math.abs(v) >= 1 ? 0.5 : 0.1
  const r = Math.round(Math.abs(v) / step) * step
  if (r < 0.05) return 'at the predicted level'
  const n = Number.isInteger(r) ? String(r) : r.toFixed(1)
  return v > 0 ? `+${n} ${unit} above normal` : `−${n} ${unit} below normal`
}

/* ------------------------------------------------------------------ gust */

/**
 * A METAR's peak wind remark, "PK WND dddff(f)/(hh)mm": the speed and when.
 * The time is in the report's hour when only minutes are given (the hour
 * before when those minutes are still ahead of the report).
 */
export function parsePeakWind(raw: string, reportAt: Date): { kt: number; at: Date } | null {
  const m = /\bPK WND (\d{3})(\d{2,3})\/(\d{2})?(\d{2})\b/.exec(raw)
  if (m === null) return null
  const kt = Number(m[2])
  const min = Number(m[4])
  if (!Number.isFinite(kt) || min > 59) return null
  const r = new Date(reportAt.getTime())
  const hour = m[3] === undefined ? r.getUTCHours() : Number(m[3])
  if (hour > 23) return null
  let t = Date.UTC(r.getUTCFullYear(), r.getUTCMonth(), r.getUTCDate(), hour, min)
  if (t > r.getTime()) t -= m[3] === undefined ? 3_600_000 : 86_400_000
  return { kt, at: new Date(t) }
}

export interface GustSource {
  /** What the screens call the station: "Norfolk airport", "Cape Henry". */
  label: string
  km: number
  /** The report's time. */
  at: Date
  /** The report's gust, knots, or null. */
  gustKt: number | null
  /** An airport's raw METAR, for its peak wind remark. */
  raw?: string
}

export interface PeakGust {
  label: string
  kt: number
  at: Date
}

/** The nearest station with a gust in a report under GUST_FRESH_MS old: its peak (remark) or its gust, and when. Null when none has one. */
export function nearestPeakGust(sources: readonly GustSource[], now: Date): PeakGust | null {
  const out: (PeakGust & { km: number })[] = []
  for (const s of sources) {
    const age = now.getTime() - s.at.getTime()
    if (age > GUST_FRESH_MS || age < -10 * 60_000) continue
    const pk = s.raw === undefined ? null : parsePeakWind(s.raw, s.at)
    const pkFresh = pk !== null && now.getTime() - pk.at.getTime() <= GUST_FRESH_MS ? pk : null
    const best = pkFresh !== null && (s.gustKt === null || pkFresh.kt >= s.gustKt) ? { kt: pkFresh.kt, at: pkFresh.at } : s.gustKt === null ? null : { kt: s.gustKt, at: s.at }
    if (best !== null) out.push({ label: s.label, km: s.km, ...best })
  }
  const n = out.sort((a, b) => a.km - b.km)[0]
  return n === undefined ? null : { label: n.label, kt: n.kt, at: n.at }
}

/** "Peak gust 41 kt · Norfolk airport 3:36 PM", in the user's wind unit (SIMPLE-8, 3.4: the station by name). */
export function peakGustWords(g: PeakGust, wind: (mps: number) => string, clock: (d: Date) => string): string {
  return `Peak gust ${wind(g.kt * KT)} · ${g.label} ${clock(g.at)}`
}

/** The station store's answer (src/lib/useStationObs.ts StationNow), as much of it as the gust needs. */
export interface StationGustIn {
  label: string
  km: number
  at: Date
  /** What the station itself read, m/s (not carried to the spot). */
  rawGustMps: number | null
  /** Every airport report the load brought back. */
  reports?: readonly { id: string; km: number; at: Date; raw: string }[]
}

/** The airport reports (each with its raw METAR, for the peak wind remark), then the picked station's own reading. */
export function gustSources(obs: StationGustIn | null): GustSource[] {
  if (obs === null) return []
  const reports = (obs.reports ?? []).map((r) => ({ label: airportName(r.id), km: r.km, at: r.at, gustKt: parseMetarWind(r.raw)?.gustKt ?? null, raw: r.raw }))
  return [...reports, { label: obs.label, km: obs.km, at: obs.at, gustKt: obs.rawGustMps === null ? null : Math.round(obs.rawGustMps / KT) }]
}

/* ------------------------------------------------------------ the line */

/** A gust said as "Now" is at most this old: a peak from an hour back is not now. */
export const GUST_NOW_MS = 30 * 60_000

/**
 * THE ONE FACTS LINE UNDER THE WARNING (SIMPLE-8d-1d, 6). The strip has two
 * one-line rows, the warning and this, so this says ONE measured fact, at
 * most two parts ("Water +2 ft above normal · Sewells Point 9:30 AM"): the
 * two facts joined made four, past the right edge at 390 px.
 *
 * Before the warning starts (shown from 3 h ahead, src/core/stormWords.ts
 * STORM_AHEAD_MS), "Peak gust 9 kt · Cape Henry 9:30 AM" under it read as
 * the warning's gust. Then the gust is "Now: gusts 9 kt", only while the
 * reading is GUST_NOW_MS old or less, else nothing. The water leads when it
 * is known: it is measured against NOAA's own prediction at the station,
 * whatever the warning is.
 */
export function stormFactLine(i: { water: string | null; gust: PeakGust | null; started: boolean; now: Date; wind: (mps: number) => string; clock: (d: Date) => string }): string | null {
  if (i.water !== null) return i.water
  if (i.gust === null) return null
  if (i.started) return peakGustWords(i.gust, i.wind, i.clock)
  const age = i.now.getTime() - i.gust.at.getTime()
  return age <= GUST_NOW_MS && age >= -10 * 60_000 ? `Now: gusts ${i.wind(i.gust.kt * KT)}` : null
}
