/*
 * THE RECORD'S GRADES (LEDGER-0, 4). Every grade is code, never a model.
 * Pure: each function takes the frozen call and what happened, and returns
 * numbers. The sky's grade is the app's own (src/core/skyStep.ts callGrade,
 * rangeMiss), so the record and the phone can never grade one call two ways.
 */
import { surfSize, type SurfSize } from '../surf.ts'
import { MODERATE_MMH } from '../rainNow.ts'
import { callGrade, rangeMiss, type CallGrade } from '../skyStep.ts'
import type { SkyCallRec, SurfCallRec, TideTurn, WindCallRec } from './calls.ts'

export interface Range {
  lo: number
  hi: number
}

/* --------------------------------------------------------------- sky */

/** "Worth going": a call of 3 or more, and a sky that gave 3 or more. */
export const WORTH_GOING = 3

export interface SkyGrade {
  grade: CallGrade
  /** Within one step either side (the record's ±1). */
  withinOne: boolean
  /** Inside the call's range, or the step itself. */
  exact: boolean
  goCall: boolean
  goTruth: boolean
  /** The "worth going" call was right, either way. */
  goRight: boolean
  /** Call minus truth, steps, 0 when they overlap: positive is called too high. */
  signed: number
}

export function gradeSky(said: Range, truth: Range): SkyGrade {
  const grade = callGrade(said, truth)
  const gap = rangeMiss(said, truth)
  const goCall = said.lo >= WORTH_GOING
  const goTruth = truth.lo >= WORTH_GOING
  return { grade, withinOne: grade !== 'miss', exact: grade === 'hit', goCall, goTruth, goRight: goCall === goTruth, signed: gap === 0 ? 0 : said.lo > truth.hi ? gap : -gap }
}

/* -------------------------------------------------------------- surf */

const SIZES: readonly SurfSize[] = ['Flat', 'Small', 'Fun', 'Solid', 'Big']
/** The app's size step for a face height (src/core/surf.ts surfSize), 0 Flat to 4 Big. */
export const sizeStep = (ft: number): number => SIZES.indexOf(surfSize(ft))

export interface SurfGrade {
  /** Our centre minus what happened, ft (positive: called too big). */
  errorFt: number
  withinStep: boolean
  /** The raw model at the beach cell minus what happened, ft; null when the call kept none. */
  rawErrorFt: number | null
}

/** Graded against one height (a buoy-derived face) or the middle of a range (a by-eye size range). */
export function gradeSurf(call: Pick<SurfCallRec, 'centerFt' | 'rawFt'>, truth: Range): SurfGrade {
  const mid = (truth.lo + truth.hi) / 2
  return {
    errorFt: round2(call.centerFt - mid),
    withinStep: Math.abs(sizeStep(call.centerFt) - sizeStep(mid)) <= 1,
    rawErrorFt: call.rawFt === null ? null : round2(call.rawFt - mid),
  }
}

/** Skill against the raw model: 1 minus our mean absolute error over the raw model's, on the same rows; null with none, or a raw model that was perfect. */
export function surfSkill(rows: readonly SurfGrade[]): number | null {
  const both = rows.filter((r): r is SurfGrade & { rawErrorFt: number } => r.rawErrorFt !== null)
  if (both.length === 0) return null
  const ours = both.reduce((s, r) => s + Math.abs(r.errorFt), 0) / both.length
  const raw = both.reduce((s, r) => s + Math.abs(r.rawErrorFt), 0) / both.length
  return raw === 0 ? null : round2(1 - ours / raw)
}

/* -------------------------------------------------------------- wind */

/** A wind call is a hit with the direction class right and the speed within this. */
export const WIND_HIT_KT = 5

export interface WindGrade {
  errorKt: number | null
  clsRight: boolean | null
  hit: boolean | null
}

export function gradeWind(call: WindCallRec, seen: WindCallRec): WindGrade {
  const errorKt = call.kt === null || seen.kt === null ? null : round2(call.kt - seen.kt)
  const clsRight = call.cls === null || seen.cls === null ? null : call.cls === seen.cls
  return { errorKt, clsRight, hit: errorKt === null || clsRight === null ? null : clsRight && Math.abs(errorKt) <= WIND_HIT_KT }
}

/* ------------------------------------------------------ temperature */

export const TEMP_HIT_F = 3

export function gradeTemp(callF: number, seenF: number): { errorF: number; within3: boolean } {
  const errorF = round2(callF - seenF)
  return { errorF, within3: Math.abs(errorF) <= TEMP_HIT_F }
}

/* ------------------------------------------------------------- rain */

/** The Brier score of one chance, 0 (perfect) to 1. A hit: 50% or more and it rained, or under 50% and it did not. */
export function gradeRain(chancePct: number, rained: boolean): { brier: number; hit: boolean } {
  const p = Math.min(1, Math.max(0, chancePct / 100))
  const o = rained ? 1 : 0
  return { brier: round4((p - o) ** 2), hit: p >= 0.5 === rained }
}

/*
 * THE RAIN HOUR BY ITS OBSERVED AMOUNT (SIMPLE-8d-2i, 9; 24 Dec: the 1 PM
 * hour was called 47% and it rained hard at the beach by 1:07). The truth is
 * the airport's ASOS hourly precipitation (p01i, inches, the hour ending at
 * its time; scripts/record/truth.ts asks ASOS already). Rain is any measured
 * amount, heavy is the AMS line MODERATE_MMH (7.6 mm, 0.30 in) or more in the
 * hour. A call under 50% for an hour that rained is a miss low, heavy or not;
 * at 50% or more for a dry hour, a miss high. Null when the amount is not
 * known: never graded dry.
 */
export const RAIN_HEAVY_MM = MODERATE_MMH
export function gradeRainHour(chancePct: number, precipIn: number | null): { brier: number; hit: boolean; miss: 'low' | 'high' | null; heavy: boolean } | null {
  if (precipIn === null || !Number.isFinite(precipIn) || precipIn < 0 || !Number.isFinite(chancePct)) return null
  const mm = precipIn * 25.4
  const rained = mm > 0
  const g = gradeRain(chancePct, rained)
  return { ...g, miss: g.hit ? null : rained ? 'low' : 'high', heavy: mm >= RAIN_HEAVY_MM }
}

/* ------------------------------------------------------------- tide */

export const TIDE_HIT_MIN = 30
export const TIDE_HIT_FT = 0.5

export function gradeTide(call: TideTurn, seen: TideTurn): { timeErrorMin: number; heightErrorFt: number; hit: boolean } {
  const timeErrorMin = Math.round((Date.parse(call.at) - Date.parse(seen.at)) / 60_000)
  const heightErrorFt = round2(call.ft - seen.ft)
  return { timeErrorMin, heightErrorFt, hit: Math.abs(timeErrorMin) <= TIDE_HIT_MIN && Math.abs(heightErrorFt) <= TIDE_HIT_FT }
}

/**
 * The observed turn nearest a predicted one, from a water-level series: the
 * highest (or lowest) reading within `withinMin` of the predicted time. Null
 * when the series has nothing there. Arithmetic on the readings only.
 */
export function observedTurn(series: readonly { at: number; ft: number }[], predicted: TideTurn, kind: 'high' | 'low', withinMin = 180): TideTurn | null {
  const t = Date.parse(predicted.at)
  const near = series.filter((s) => Math.abs(s.at - t) <= withinMin * 60_000 && Number.isFinite(s.ft))
  if (near.length === 0) return null
  const best = near.reduce((a, b) => (kind === 'high' ? (b.ft > a.ft ? b : a) : b.ft < a.ft ? b : a))
  return { at: new Date(best.at).toISOString().slice(0, 16) + 'Z', ft: round2(best.ft) }
}

/* ----------------------------------------------------- cause tags */

export const CAUSES = ['handoff cell', 'overcast cap', 'sky floor', 'models disagreed', 'timing', 'inland station', 'missing data', 'data miss'] as const
export type Cause = (typeof CAUSES)[number]

/** What the sky's rules read: from a frozen call, or a backfilled row (agree and of null when the replay did not keep them). */
export type SkyCauseIn = Pick<SkyCallRec, 'floor' | 'capped' | 'anyModelCloud'> & { agree: number | null; of: number | null }

export interface CauseIn {
  category: 'sky' | 'surf' | 'wind' | 'temp' | 'rain' | 'tide'
  /** Called right (the sky's exact grade, the others' hit). */
  hit: boolean
  /** Positive: called too high or too big; negative: too low. */
  signed: number
  sky?: SkyCauseIn | null
  /** An input the call needed was missing (a source that did not answer). */
  missing?: boolean
  /** What happened fell outside the call's window, or a turn came at another time. */
  timing?: boolean
  /** The observing station is away from the spot's water (src/core/tide.ts inlandWaterName, or an airport over STATION_KM away). */
  inlandStation?: boolean
  /** SIMPLE-8d-2i, 3: the call's own wind was read at an inland station (src/core/beachWind.ts), not at the coast or the beach cell: the frozen lead's wind source (src/core/record/calls.ts WindSourceRec, wired in scores.ts rowsOf). */
  callWindInland?: boolean
  /** The model's beach cell was a handoff between grids. Not known yet: no source says so. */
  handoffCell?: boolean
}

/**
 * The miss's cause, by rule, in this order; null for a hit, or when no rule
 * fits (said as untagged, never guessed).
 */
export function causeTag(c: CauseIn): Cause | null {
  if (c.hit) return null
  if (c.category === 'sky' && c.sky != null) {
    if (c.signed > 0 && c.sky.floor) return 'sky floor'
    if (c.signed < 0 && c.sky.capped) return 'overcast cap'
    if (c.signed < 0 && !c.sky.anyModelCloud) return 'data miss'
  }
  if (c.missing === true) return 'missing data'
  if (c.category === 'sky' && c.sky != null && c.sky.of !== null && c.sky.agree !== null && c.sky.of >= 2 && c.sky.agree > 0 && c.sky.agree < c.sky.of) return 'models disagreed'
  if (c.timing === true) return 'timing'
  if (c.inlandStation === true) return 'inland station'
  /* SIMPLE-8d-2i, 3: a surf or wind miss whose call read the inland airport's wind (24 Dec: Oceana 8 kt, the beach 12 kt). */
  if (c.callWindInland === true && (c.category === 'surf' || c.category === 'wind')) return 'inland station'
  if (c.handoffCell === true) return 'handoff cell'
  return null
}

function round2(x: number): number {
  return Math.round(x * 100) / 100
}
function round4(x: number): number {
  return Math.round(x * 10_000) / 10_000
}
