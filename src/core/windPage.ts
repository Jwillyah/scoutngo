/*
 * THE ONE WIND PAGE, AS ARITHMETIC (SIMPLE-8, 4.12; mockups docs/mockups/
 * wind_A.png, wind_A2.png). Wind › Charts and Surf › Wind draw one page; every
 * number and every word on it that is worked out is worked out here, from the
 * one wind by the hour (src/lib/windNow.ts windHours, the home Wind tile's):
 *
 *   now      "Calm" under NOW_CALM_KT (5 kt, the surf call's "Calm · glassy"
 *            and the home tile's "Calm ·"), else the speed
 *   next     one line: "Building to 8 kt from the NW by noon"
 *   chart    the next 24 hours as a line, the gusts as a band over it, the
 *            scale, the nights, now, an arrow every ARROW_STEP_H hours
 *            pointing where the wind goes
 *   hours    now and every 2 h: the speed, "NW → SE", the gusts; calm rows
 *            "Calm" with no direction
 *   beach    at an ocean beach: the side of the wind to the beach through the
 *            next 12 hours, in one plain line
 *   water    on a bay, a lake or a river: glassy, ripples or choppy by the
 *            wind's speed (GLASSY_KT, CHOPPY_KT)
 *   height   the next 12 hours at the ground, 100, 200 and 400 ft, a number a
 *            cell, amber over the limit (10 kt, or the drone's rating)
 *
 * The component only draws. An hour the forecast did not say stays null: no
 * point, no row, no cell number, never a zero.
 */
import { windSide, type WindSide } from './coastFacing.ts'
import { windAtRow } from './droneHeight.ts'
import { compassPoint } from './field.ts'
import { HOUR_MS, KT_PER_MPS, type BarSpan, type WindHour } from './layerTimeline.ts'
import { CALM_MPS } from './markerWind.ts'
import { CALM_GLASSY_KT } from './surfCall.ts'
import { formatShortHour } from './timezone.ts'
import { GRID_FT, GRID_HOURS, TREND_MPS } from './windCharts.ts'
import { windTo } from './windModels.ts'

/** Under this the page says "Calm" (the big word, the hour rows, the beach line): the home tile's and the surf call's 5 kt. */
export const NOW_CALM_KT = CALM_GLASSY_KT
/** One direction arrow over the chart every this many hours. */
export const ARROW_STEP_H = 3
/** The hour rows: now, then every ROW_STEP_H hours, ROW_COUNT rows in all (the home tile's now, +2 h, +4 h …). */
export const ROW_STEP_H = 2
export const ROW_COUNT = 6
/** The water's face (4.12): glassy under GLASSY_KT, ripples up to CHOPPY_KT, choppy over it. */
export const GLASSY_KT = 3
export const CHOPPY_KT = 7
/** The by-height grid's amber, with no drone rating: over 10 kt. */
export const GRID_LIMIT_KT = 10
/** The beach and water lines look this far ahead. */
export const AHEAD_H = 12

const kt = (mps: number | null): number | null => (mps === null || !Number.isFinite(mps) ? null : mps * KT_PER_MPS)
export const calmWord = (mps: number | null): boolean => mps !== null && Number.isFinite(mps) && mps * KT_PER_MPS < NOW_CALM_KT

/** "noon", "midnight", else the strip's hour ("10a", "2p", or "14"). */
export function hourWord(at: Date, timeZone: string): string {
  const s = formatShortHour(at, timeZone)
  return s === '12p' ? 'noon' : s === '12a' ? 'midnight' : s
}

/**
 * The station said by its place (SIMPLE-8, 3.4): "Cape Henry station", and an
 * airport, already "Oceana airport", as it is, not "Oceana airport station".
 */
export function stationSaid(label: string): string {
  return /\bairport$/i.test(label) ? label : `${label} station`
}

/** The big word: "Calm" under NOW_CALM_KT, else the speed as `say` writes it ("8 kt"); a dash when not known. */
export function nowWord(mps: number | null, say: (mps: number) => string): string {
  if (mps === null || !Number.isFinite(mps)) return '—'
  return calmWord(mps) ? 'Calm' : say(mps)
}

/** "NW → SE": where it comes from and where it goes; null when calm or no direction. */
export function dirPair(mps: number | null, fromDeg: number | null): string | null {
  if (fromDeg === null || !Number.isFinite(fromDeg) || mps === null || calmWord(mps)) return null
  return `${compassPoint(fromDeg)} → ${compassPoint(windTo(fromDeg))}`
}

export interface NextWind {
  kind: 'building' | 'easing' | 'steady' | 'calm'
  /** The hour it builds or eases to; null for steady and calm. */
  at: Date | null
  mps: number | null
  fromDeg: number | null
}

/**
 * Where the next AHEAD_H hours take the wind now: the strongest hour when one
 * is TREND_MPS or more over now (the first of equals), else the lightest when
 * one is that much under it, else steady; "calm" when now and every hour
 * ahead are under NOW_CALM_KT. The same rule as Charts' old trend (src/core/
 * windCharts.ts windTrend), with calm said as calm. Null when unknown.
 */
export function nextWind(nowMps: number | null, hours: readonly WindHour[], span: BarSpan, now: Date): NextWind | null {
  if (nowMps === null || !Number.isFinite(nowMps)) return null
  const start = Math.max(0, Math.floor((now.getTime() - span.from.getTime()) / HOUR_MS) + 1)
  const ahead = hours
    .slice(start, start + AHEAD_H)
    .map((h, i) => ({ ...h, at: new Date(span.from.getTime() + (start + i) * HOUR_MS) }))
    .filter((h): h is WindHour & { mps: number; at: Date } => h.mps !== null && Number.isFinite(h.mps))
  if (ahead.length === 0) return null
  if (calmWord(nowMps) && ahead.every((h) => calmWord(h.mps))) return { kind: 'calm', at: null, mps: null, fromDeg: null }
  const most = ahead.reduce((a, b) => (b.mps > a.mps ? b : a))
  const least = ahead.reduce((a, b) => (b.mps < a.mps ? b : a))
  if (most.mps - nowMps >= TREND_MPS) return { kind: 'building', at: most.at, mps: most.mps, fromDeg: most.fromDeg }
  if (nowMps - least.mps >= TREND_MPS) return { kind: 'easing', at: least.at, mps: least.mps, fromDeg: least.fromDeg }
  return { kind: 'steady', at: null, mps: nowMps, fromDeg: null }
}

/** "Building to 8 kt from the NW by noon", "Easing to calm by 3p", "Steady around 8 kt the next 12 h", "Calm the next 12 h". */
export function nextWords(n: NextWind | null, say: (mps: number) => string, timeZone: string): string | null {
  if (n === null) return null
  if (n.kind === 'calm') return `Calm the next ${AHEAD_H} h`
  if (n.kind === 'steady') return n.mps === null || calmWord(n.mps) ? `Calm the next ${AHEAD_H} h` : `Steady around ${say(n.mps)} the next ${AHEAD_H} h`
  const to = n.mps === null || calmWord(n.mps) ? 'calm' : say(n.mps)
  const from = to === 'calm' || n.fromDeg === null ? '' : ` from the ${compassPoint(n.fromDeg)}`
  return `${n.kind === 'building' ? 'Building' : 'Easing'} to ${to}${from} by ${hourWord(n.at as Date, timeZone)}`
}

/* ------------------------------------------------------------- the chart */

export interface LinePlot {
  /** The scale's top, in the user's unit, and its labelled lines (0 first). */
  top: number
  ticks: number[]
  /** x 0..1 along the span, v in the user's unit; null hours break the line. */
  wind: ({ x: number; v: number } | null)[]
  gust: ({ x: number; v: number } | null)[]
  /** The nights inside the span, as fractions. */
  nights: { a: number; b: number }[]
  /** Now: x, and the wind now in the user's unit. */
  now: { x: number; v: number | null } | null
  /** An arrow every ARROW_STEP_H hours from now's hour: where the wind GOES (TO = FROM + 180); null when calm or no direction. */
  arrows: { x: number; at: Date; toDeg: number | null }[]
}

/** A scale top that clears the highest gust: 10, 15, 20, 30, 40, 60 … in the user's unit. */
export function scaleTop(max: number): number {
  for (const t of [10, 15, 20, 30, 40, 60, 80, 100, 150]) if (max <= t) return t
  return Math.ceil(max / 50) * 50
}

/**
 * The 24 h chart's geometry. Each hour sits at its middle (the hour's wind is
 * windAt at its half past). `toUnit` turns m/s into the user's unit;
 * `isDay` says whether the sun is up at an instant (src/lib/surfTapIn.ts
 * daylightAt). `nowMps` is the one wind now, the headline's, for the dot.
 */
export function windLine(hours: readonly WindHour[], span: BarSpan, now: Date, nowMps: number | null, toUnit: (mps: number) => number, isDay: (t: Date) => boolean): LinePlot {
  const total = span.hours * HOUR_MS
  const xOf = (t: number) => (t - span.from.getTime()) / total
  const mid = (i: number) => (i + 0.5) / span.hours
  const val = (m: number | null) => (m === null || !Number.isFinite(m) ? null : toUnit(m))
  const wind = hours.map((h, i) => {
    const v = val(h.mps)
    return v === null ? null : { x: mid(i), v }
  })
  const gust = hours.map((h, i) => {
    const g = val(h.gustMps)
    const v = val(h.mps)
    return g === null || v === null ? null : { x: mid(i), v: Math.max(g, v) }
  })
  const max = Math.max(0, ...wind.map((p) => p?.v ?? 0), ...gust.map((p) => p?.v ?? 0), val(nowMps) ?? 0)
  const top = scaleTop(max)
  const step = top <= 15 ? 5 : top <= 40 ? 10 : 20
  const ticks: number[] = []
  for (let t = 0; t <= top; t += step) ticks.push(t)
  /* The nights: the sun under the horizon, hour by hour, as runs (an hour is night when its middle is). */
  const nights: { a: number; b: number }[] = []
  for (let i = 0; i < span.hours; i += 1) {
    if (isDay(new Date(span.from.getTime() + (i + 0.5) * HOUR_MS))) continue
    const last = nights.at(-1)
    const a = i / span.hours
    if (last !== undefined && Math.abs(last.b - a) < 1e-9) last.b = (i + 1) / span.hours
    else nights.push({ a, b: (i + 1) / span.hours })
  }
  const nx = xOf(now.getTime())
  const arrows: LinePlot['arrows'] = []
  const first = Math.max(0, Math.floor((now.getTime() - span.from.getTime()) / HOUR_MS))
  for (let i = first; i < span.hours; i += ARROW_STEP_H) {
    const h = hours[i]
    if (h === undefined) continue
    const toDeg = h.fromDeg === null || h.mps === null || calmWord(h.mps) ? null : windTo(h.fromDeg)
    arrows.push({ x: mid(i), at: new Date(span.from.getTime() + i * HOUR_MS), toDeg })
  }
  return { top, ticks, wind, gust, nights, now: nx < 0 || nx > 1 ? null : { x: nx, v: val(nowMps) }, arrows }
}

/* ------------------------------------------------------------- the hour rows */

export interface HourRow {
  at: Date
  /** "Now" for the first. */
  now: boolean
  mps: number | null
  calm: boolean
  /** "NW → SE", null when calm or not said. */
  dir: string | null
  /** Where it comes from, for a calm row's small "3 kt W" (calmDetail). */
  fromDeg: number | null
  gustMps: number | null
}

/** Now (the one wind now, the headline's) and every ROW_STEP_H hours from the hour holding now: the home tile's hours. */
export function hourRows(hours: readonly WindHour[], span: BarSpan, now: Date, nowWind: WindHour | null): HourRow[] {
  const first = Math.max(0, Math.floor((now.getTime() - span.from.getTime()) / HOUR_MS))
  const rows: HourRow[] = []
  for (let k = 0; k < ROW_COUNT; k += 1) {
    const i = first + k * ROW_STEP_H
    const h = k === 0 && nowWind !== null ? nowWind : hours[i]
    if (h === undefined) break
    const at = new Date(span.from.getTime() + i * HOUR_MS)
    rows.push({ at, now: k === 0, mps: h.mps, calm: calmWord(h.mps), dir: dirPair(h.mps, h.fromDeg), fromDeg: h.fromDeg, gustMps: h.gustMps })
  }
  return rows
}

/*
 * SIMPLE-8b, 1.12 (10 Dec 8:47 AM: every row "Calm —" to 6p while the line
 * climbed to 13 kt after midnight). A calm row keeps its number, small:
 * "Calm" and "3 kt W" (no direction under 3 kt, calmDirection). Null when the
 * row is not calm or its speed was not said.
 */
export function calmDetail(mps: number | null, fromDeg: number | null, say: (mps: number) => string): string | null {
  if (mps === null || !Number.isFinite(mps) || !calmWord(mps)) return null
  return `${say(mps)}${fromDeg === null || !Number.isFinite(fromDeg) || mps < CALM_MPS ? '' : ` ${compassPoint(fromDeg)}`}`
}

export interface AfterRows {
  kind: 'builds' | 'eases'
  /** The hour after which the change starts (the last hour still near the last row's speed). */
  after: Date
  mps: number
  fromDeg: number | null
}

/**
 * The rest of the 24 hours after the last hour row (1.12): the rows stop
 * ROW_COUNT × ROW_STEP_H hours out, so a wind that builds after them is said
 * in one line: "Builds to 13 kt from the W after 2a". The strongest hour past
 * the last row when it is TREND_MPS or more over that row and not calm
 * (else the lightest, "Eases to …", when that much under it); `after` is the
 * last hour before it still within TREND_MPS of the last row. Null when the
 * rest is steady, or nothing is said.
 */
export function afterRows(rows: readonly HourRow[], hours: readonly WindHour[], span: BarSpan): AfterRows | null {
  const last = rows.at(-1)
  if (last === undefined || last.mps === null || !Number.isFinite(last.mps)) return null
  const base = last.mps
  const i0 = Math.round((last.at.getTime() - span.from.getTime()) / HOUR_MS)
  const rest = hours
    .map((h, i) => ({ ...h, i }))
    .slice(i0 + 1)
    .filter((h): h is WindHour & { mps: number; i: number } => h.mps !== null && Number.isFinite(h.mps))
  if (rest.length === 0) return null
  const most = rest.reduce((a, b) => (b.mps > a.mps ? b : a))
  const least = rest.reduce((a, b) => (b.mps < a.mps ? b : a))
  const pick = most.mps - base >= TREND_MPS && !calmWord(most.mps) ? { kind: 'builds' as const, h: most } : base - least.mps >= TREND_MPS ? { kind: 'eases' as const, h: least } : null
  if (pick === null) return null
  let after = i0
  for (const h of rest) {
    if (h.i >= pick.h.i) break
    if (Math.abs(h.mps - base) < TREND_MPS) after = h.i
  }
  return { kind: pick.kind, after: new Date(span.from.getTime() + after * HOUR_MS), mps: pick.h.mps, fromDeg: pick.h.fromDeg }
}

/** "Builds to 13 kt from the W after 2a", "Eases to calm after 9p". */
export function afterRowsWords(a: AfterRows | null, say: (mps: number) => string, timeZone: string): string | null {
  if (a === null) return null
  const to = calmWord(a.mps) ? 'calm' : say(a.mps)
  const from = to === 'calm' || a.fromDeg === null ? '' : ` from the ${compassPoint(a.fromDeg)}`
  return `${a.kind === 'builds' ? 'Builds' : 'Eases'} to ${to}${from} after ${hourWord(a.after, timeZone)}`
}

/* ------------------------------------------------------------- at the beach */

/**
 * SIMPLE-8b, 1.9 BUG (9 Dec 1:34 PM: the map said "6 kt N · onshore" at
 * Virginia Beach, whose oceanfront faces about east). The side of a wind to
 * the beach in one word, as the At the beach card decides it (beachState
 * below, src/core/coastFacing.ts windSide): none when calm (under
 * NOW_CALM_KT), with no direction, or with no ocean beach. The map's marker
 * readout says this word.
 */
export function beachSideWord(mps: number | null, fromDeg: number | null, facing: number | null): string | null {
  if (facing === null || !Number.isFinite(facing)) return null
  const s = beachState(mps === null ? undefined : { mps, fromDeg, gustMps: null }, facing)
  return s === null || s.calm ? null : SIDE_WORD[s.side].toLowerCase()
}

/** What a wind from each side does at a beach, in plain words (the "(blowing out to sea)" of the mockup). */
export const SIDE_GLOSS: Record<WindSide, string> = {
  offshore: 'blowing out to sea',
  'cross-offshore': 'along the beach and out to sea',
  'cross-shore': 'along the beach',
  'cross-onshore': 'along the beach and in from the sea',
  onshore: 'blowing in from the sea',
}
export const SIDE_WORD: Record<WindSide, string> = { offshore: 'Offshore', 'cross-offshore': 'Cross-offshore', 'cross-shore': 'Cross-shore', 'cross-onshore': 'Cross-onshore', onshore: 'Onshore' }

type BeachState = { calm: true } | { calm: false; side: WindSide; fromDeg: number }

/** Each hour's state at the beach: calm under NOW_CALM_KT; else its side to the beach. Null when the hour or its direction was not said. */
function beachState(h: WindHour | undefined, facing: number): BeachState | null {
  if (h === undefined || h.mps === null || !Number.isFinite(h.mps)) return null
  if (calmWord(h.mps)) return { calm: true }
  if (h.fromDeg === null) return null
  return { calm: false, side: windSide(h.fromDeg, facing), fromDeg: h.fromDeg }
}
const sameState = (a: BeachState, b: BeachState) => (a.calm && b.calm) || (!a.calm && !b.calm && a.side === b.side)

export interface BeachWords {
  title: string
  line: string
  /** The direction the picture's arrow shows: the headline's hour's. Null: calm, no arrow. */
  fromDeg: number | null
}

/**
 * The At the beach card's words (4.12): the side the wind takes to this
 * beach over the next AHEAD_H hours, from now. "Offshore by noon" and "Calm
 * now. Turns NW (blowing out to sea) around 11a, back to calm after 5p."
 * `nowWind` is the one wind now; `hours` the one wind by the hour on `span`.
 */
export function beachWords(nowWind: WindHour | null, hours: readonly WindHour[], span: BarSpan, now: Date, facing: number, timeZone: string): BeachWords | null {
  const first = Math.max(0, Math.floor((now.getTime() - span.from.getTime()) / HOUR_MS))
  const s0 = beachState(nowWind ?? hours[first], facing)
  if (s0 === null) return null
  const ahead: { at: Date; s: BeachState }[] = []
  for (let i = first + 1; i <= first + AHEAD_H && i < hours.length; i += 1) {
    const s = beachState(hours[i], facing)
    if (s !== null) ahead.push({ at: new Date(span.from.getTime() + i * HOUR_MS), s })
  }
  const t = (d: Date) => hourWord(d, timeZone)
  const change = ahead.find((h) => !sameState(h.s, s0))
  const parts: string[] = []
  if (s0.calm) parts.push('Calm now')
  else parts.push(`${SIDE_WORD[s0.side]} now, from the ${compassPoint(s0.fromDeg)} (${SIDE_GLOSS[s0.side]})`)
  let title: string
  let arrow: number | null = s0.calm ? null : s0.fromDeg
  if (change === undefined) {
    title = s0.calm ? `Calm the next ${AHEAD_H} h` : `${SIDE_WORD[s0.side]} the next ${AHEAD_H} h`
  } else if (change.s.calm) {
    title = `${SIDE_WORD[(s0 as { side: WindSide }).side]} until ${t(change.at)}`
    parts.push(`calm from ${t(change.at)}`)
  } else {
    title = `${SIDE_WORD[change.s.side]} by ${t(change.at)}`
    arrow = change.s.fromDeg
    parts.push(`${s0.calm ? 'Turns' : 'turns'} ${compassPoint(change.s.fromDeg)} (${SIDE_GLOSS[change.s.side]}) around ${t(change.at)}`)
    /* Back to calm after the windy run, when it comes inside the hours looked at. */
    const after = ahead.slice(ahead.indexOf(change) + 1)
    const calmAgain = after.find((h) => h.s.calm)
    if (calmAgain !== undefined) {
      const lastWindy = [...ahead.slice(0, ahead.indexOf(calmAgain))].reverse().find((h) => !h.s.calm)
      parts.push(`back to calm after ${t(lastWindy?.at ?? change.at)}`)
    }
  }
  /* "Calm now. Turns …, back to calm after 5p." — the first part its own sentence, the rest joined. */
  const [head, ...rest] = parts
  const line = rest.length === 0 ? `${head}.` : `${head}. ${rest[0].charAt(0).toUpperCase()}${rest[0].slice(1)}${rest.slice(1).map((p) => `, ${p}`).join('')}.`
  return { title, line, fromDeg: arrow }
}

/* ------------------------------------------------------------- on the water */

export type WaterFace = 'glassy' | 'ripples' | 'choppy'
/** The water's face from the wind's speed: glassy under GLASSY_KT, ripples to CHOPPY_KT, choppy over it. */
export function waterFace(mps: number | null): WaterFace | null {
  const k = kt(mps)
  if (k === null) return null
  return k < GLASSY_KT ? 'glassy' : k <= CHOPPY_KT ? 'ripples' : 'choppy'
}
const FACE_WORD: Record<WaterFace, string> = { glassy: 'Glassy', ripples: 'Ripples', choppy: 'Choppy' }

/**
 * The On the water card's words (4.12), for a spot on a bay, a lake or a
 * river: "Glassy until 10a, reflections" and "Ripples from 10a". The face
 * now, until it changes inside AHEAD_H hours, and what it changes to.
 */
export function waterWords(nowWind: WindHour | null, hours: readonly WindHour[], span: BarSpan, now: Date, timeZone: string): { title: string; line: string; face: WaterFace } | null {
  const first = Math.max(0, Math.floor((now.getTime() - span.from.getTime()) / HOUR_MS))
  const f0 = waterFace((nowWind ?? hours[first])?.mps ?? null)
  if (f0 === null) return null
  let change: { at: Date; f: WaterFace } | null = null
  for (let i = first + 1; i <= first + AHEAD_H && i < hours.length; i += 1) {
    const f = waterFace(hours[i]?.mps ?? null)
    if (f !== null && f !== f0) {
      change = { at: new Date(span.from.getTime() + i * HOUR_MS), f }
      break
    }
  }
  const tail = f0 === 'glassy' ? ', reflections' : ''
  if (change === null) return { title: `${FACE_WORD[f0]} the next ${AHEAD_H} h${tail}`, line: f0 === 'glassy' ? `Wind under ${GLASSY_KT} kt` : f0 === 'ripples' ? `Wind ${GLASSY_KT}–${CHOPPY_KT} kt` : `Wind over ${CHOPPY_KT} kt`, face: f0 }
  const t = hourWord(change.at, timeZone)
  return { title: `${FACE_WORD[f0]} until ${t}${tail}`, line: `${FACE_WORD[change.f]} from ${t}`, face: f0 }
}

/* ------------------------------------------------------------- by height */

export interface HeightCell {
  at: Date
  mps: number | null
  /** Over the limit: amber. */
  over: boolean
}
export interface HeightGrid {
  /** The limit the amber is against, m/s, and whether it is the drone's rating. */
  limitMps: number
  drone: boolean
  rows: { ft: number; cells: HeightCell[] }[]
}

/**
 * The by-height grid (4.12): GRID_HOURS hours from the hour holding now, at
 * the ground and 100, 200, 400 ft. The ground row is the one wind by the hour
 * (`ground`, the home's); 400 ft is the one wind aloft (`aloft`, src/lib/
 * windNow.ts droneWindAt, the home Drone tile's); between, on a log of the
 * height (src/core/droneHeight.ts windAtRow). Amber: over the drone's rated
 * wind when one is set, else over GRID_LIMIT_KT.
 */
export function heightGrid(ground: readonly WindHour[], aloft: readonly (number | null)[], span: BarSpan, now: Date, droneMps: number | null): HeightGrid {
  const first = Math.max(0, Math.floor((now.getTime() - span.from.getTime()) / HOUR_MS))
  const limitMps = droneMps !== null && Number.isFinite(droneMps) && droneMps > 0 ? droneMps : GRID_LIMIT_KT / KT_PER_MPS
  const idx = Array.from({ length: GRID_HOURS }, (_, k) => first + k).filter((i) => i < ground.length)
  return {
    limitMps,
    drone: limitMps === droneMps,
    rows: GRID_FT.map((ft) => ({
      ft,
      cells: idx.map((i) => {
        const mps = windAtRow(ft, ground[i]?.mps ?? null, aloft[i] ?? null)
        return { at: new Date(span.from.getTime() + i * HOUR_MS), mps, over: mps !== null && mps > limitMps }
      }),
    })),
  }
}
