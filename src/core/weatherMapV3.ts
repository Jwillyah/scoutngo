/*
 * THE WEATHER MAP, MAP FIRST (Batch SIMPLE-8c, Sections 1-4; boards
 * docs/mockups/map3r.png, map3w.png, map3x.png). The arithmetic and the words
 * the new screen must agree on, and nothing that draws:
 *
 *   range    Live · 24 h · 3 days: the slider's span and its 4-5 labelled
 *            ticks, each placed so no label is cut at the ends
 *   tag      what the time on show is read from: "RADAR · LIVE",
 *            "STATION · LIVE", "SATELLITE · LIVE" for real data, "FORECAST"
 *            for the model's; one tag, never both
 *   bubble   the answer beside the marker in plain words: "6 kt from the N" /
 *            "gusts 9 · cross-shore", "Dry here" / "rain stays south",
 *            "Overcast" / "high + mid cloud · sun hidden"
 *   fit      the controls under 15% of the screen's height (1.1)
 *
 * The model proposes, code computes: every direction here is a bearing the
 * code worked out from coordinates, never a word anybody handed it.
 */
/* SIMPLE-8d-2i, 9: the one word for each intensity, Home's and the Weather page's. */
import { rainWord } from './rainIntensity.ts'
import { compassPoint, compassPoint8 } from './field.ts'
import { bearingBetween, distanceMeters, type LatLon } from './geo.ts'
import { CALM_WORD_KT, gustSaid, HIGH_ONLY_UNDER } from './markerReadout.ts'
import { mmhIntensity, type RainNow } from './rainNow.ts'
import { formatShortClock, formatShortHour, zoneDateFormatter } from './timezone.ts'

export type MapLayer = 'wind' | 'radar' | 'clouds'
export type MapRange = 'live' | '24h' | '3d' | '7d'
/* SIMPLE-8d-2, 2: Live · 24 h · 3 days · 7 days. */
/*
 * The words on the chips are short ("24h", "3d", "7d"; each says its whole name to a screen reader):
 * the 21 Dec dry run with "3 days · 7 days" written out cut "SATELLITE · 3:00p" on the card at 390 px.
 */
export const MAP_RANGES: readonly { id: MapRange; label: string; name: string }[] = [
  { id: 'live', label: 'Live', name: 'Live' },
  { id: '24h', label: '24h', name: '24 hours' },
  { id: '3d', label: '3d', name: '3 days' },
  { id: '7d', label: '7d', name: '7 days' },
]
/** The chip row's words, in its order (1.2). 'radar' is the address's name for Rain. */
export const MAP_CHIPS: readonly { id: MapLayer; label: string }[] = [
  { id: 'wind', label: 'Wind' },
  { id: 'radar', label: 'Rain' },
  { id: 'clouds', label: 'Clouds' },
]

/** Live: the past 2 h of real data and the next hour's nowcast (1.5). */
export const LIVE_PAST_MS = 2 * 3_600_000
export const LIVE_AHEAD_MS = 3_600_000
const H = 3_600_000
/** 3 days: the forecast the map calls sure (1.5). */
export const MAX_AHEAD_MS = 72 * H
/** SIMPLE-8d-2, 2: 7 days is the most the map shows; past SURE_AHEAD_MS it is 3-hourly and "less sure". */
export const WEEK_AHEAD_MS = 168 * H
export const SURE_AHEAD_MS = MAX_AHEAD_MS
export const LESS_SURE_STEP_MS = 3 * H
/** Days 4-7: the forecast is said to be less sure (2). */
export const lessSure = (at: number, now: number): boolean => at - now > SURE_AHEAD_MS
/** Days 4-7 step 3-hourly: a time there is held to its 3-hour slot (2: "days 4-7 are 3-hourly"). */
export function weekSnap(at: number, now: number): number {
  if (!lessSure(at, now)) return at
  return Math.round(at / LESS_SURE_STEP_MS) * LESS_SURE_STEP_MS
}

/** The range a layer opens on: Rain on its radar, Wind and Clouds on the day ahead (map3x, map3w). */
export const openingRange = (layer: MapLayer): MapRange => (layer === 'radar' ? 'live' : '24h')

export interface Tick {
  at: number
  label: string
  /** 0-1 along the slider. */
  x: number
  /** How the label hangs on its tick: never past the slider's ends (1.5, "never clipped at the ends"). */
  align: 'start' | 'center' | 'end'
}
export interface RangeSpan {
  from: number
  to: number
  ticks: Tick[]
  /** 7 days: where, 0-1 along the slider, the "less sure" days begin. */
  lessSureX?: number
}

/** A label within this share of an end is hung inward from its tick, so it cannot be cut. */
export const END_SHARE = 0.08
export const alignAt = (x: number): Tick['align'] => (x <= END_SHARE ? 'start' : x >= 1 - END_SHARE ? 'end' : 'center')

const weekday = (at: number, timeZone: string): string => new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone }).format(new Date(at))

/**
 * THE SLIDER'S SPAN AND ITS TICKS for a range at `now`.
 *   live   now − 2 h to now + 1 h, ticks "-2h", "-1h", "now", "+1h" (map3r)
 *   24h    the hour of now to 24 h on, five ticks every 6 h: "2p 8p 2a 8a 2p"
 *   3d     now to 72 h on, four ticks a day apart named by their days: "Wed Thu Fri Sat"
 */
export function rangeSpan(range: MapRange, now: number, timeZone: string): RangeSpan {
  const tick = (from: number, to: number, at: number, label: string): Tick => {
    const x = (at - from) / (to - from)
    return { at, label, x, align: alignAt(x) }
  }
  if (range === 'live') {
    const from = now - LIVE_PAST_MS
    const to = now + LIVE_AHEAD_MS
    return { from, to, ticks: [tick(from, to, from, '-2h'), tick(from, to, now - H, '-1h'), tick(from, to, now, 'now'), tick(from, to, to, '+1h')] }
  }
  if (range === '24h') {
    const from = Math.floor(now / H) * H
    const to = from + 24 * H
    return { from, to, ticks: [0, 6, 12, 18, 24].map((h) => tick(from, to, from + h * H, formatShortHour(new Date(from + h * H), timeZone))) }
  }
  const from = Math.floor(now / H) * H
  if (range === '7d') {
    /* SIMPLE-8d-2, 2: a week, a tick every other day named by its day ("Mon Wed Fri Sun Mon"), the last four days marked less sure. */
    const to = from + WEEK_AHEAD_MS
    return { from, to, ticks: [0, 48, 96, 144, 168].map((h) => tick(from, to, from + h * H, weekday(from + h * H, timeZone))), lessSureX: SURE_AHEAD_MS / WEEK_AHEAD_MS }
  }
  const to = from + MAX_AHEAD_MS
  /* Four ticks a day apart, each this hour on its day, named by the day: "Thu Fri Sat Sun", evenly from end to end (map3r). */
  return { from, to, ticks: [0, 24, 48, 72].map((h) => tick(from, to, from + h * H, weekday(from + h * H, timeZone))) }
}

/** Where "less sure" is written under the slider: midway between the two ticks past its start that have room between them (7 days: Fri and Sun). */
export function lessSureLabelX(span: RangeSpan): number {
  const from = span.lessSureX ?? 1
  const past = span.ticks.filter((t) => t.x > from)
  return past.length >= 2 ? (past[0].x + past[1].x) / 2 : (from + 1) / 2
}

/** A time held inside a range (a layer switch keeps the time when it fits, 5: "Switching layers keeps the selected time"). */
export const clampTo = (span: RangeSpan, at: number): number => Math.max(span.from, Math.min(span.to, at))

/** The step Play moves by, and its end: a range's own grain (radar frames step themselves). */
export const PLAY_STEP_MS: Record<MapRange, number> = { live: 10 * 60_000, '24h': H, '3d': 3 * H, '7d': 3 * H }
/** Play's next time, or null at the end: it stops there, never wraps (5: "stops at the end"). */
export function playNext(span: RangeSpan, at: number, range: MapRange): number | null {
  if (at >= span.to) return null
  return Math.min(span.to, at + PLAY_STEP_MS[range])
}

/*
 * SIMPLE-8d-2, 1 (time label): no day name when it's today. The 21 Dec dry run's Rain › Live card said
 * "Mon 1:00p" on a Monday, the bubble "Mon 3p". Today's own day (in the place's zone) is the clock alone.
 */
const venueDate = (at: number, timeZone: string): string => zoneDateFormatter(timeZone).format(new Date(at))
export const sameDay = (a: number, b: number, timeZone: string): boolean => venueDate(a, timeZone) === venueDate(b, timeZone)
/** "6a" today, "Thu 6a" on another day: the bubble's short day and hour. */
export const dayHour = (at: number, timeZone: string, now: number = Date.now()): string => (sameDay(at, now, timeZone) ? formatShortHour(new Date(at), timeZone) : `${weekday(at, timeZone)} ${formatShortHour(new Date(at), timeZone)}`)

/** Within this of now the big time says "Now". */
export const NOW_SLACK_MS = 10 * 60_000
/** "Now 1:34p"; "6:00p" later today; "Thu 6:00a" on another day (map3x, map3w; SIMPLE-8d-2, 1). */
export function bigTime(at: number, now: number, timeZone: string): string {
  const clock = formatShortClock(new Date(at), timeZone)
  if (Math.abs(at - now) <= NOW_SLACK_MS) return `Now ${clock}`
  return sameDay(at, now, timeZone) ? clock : `${weekday(at, timeZone)} ${clock}`
}

/*
 * THE TAG (1.5; 5 "Live shows the RADAR tag, forecast shows FORECAST; never
 * both"). Green for real data, blue for the model's. Rain: a radar scan is
 * RADAR · LIVE, its nowcast frames and every model hour FORECAST. Wind: at
 * now with the spot's station read into the number, STATION · LIVE. Clouds:
 * a satellite frame on show, SATELLITE · LIVE.
 */
export type TagKind = 'live' | 'forecast'
export interface Tag {
  text: string
  kind: TagKind
  /** A satellite frame's own time, ms, when its tag says it: the big time says this, never "Now". */
  frameAt?: number
}
export const FORECAST_TAG: Tag = { text: 'FORECAST', kind: 'forecast' }
/** SIMPLE-8d-2, 2: days 4-7 say so on the tag. */
/* Blue, the forecast's colour; "FORECAST · LESS SURE" did not fit beside the four ranges at 390 px (21 Dec dry run). */
export const LESS_SURE_TAG: Tag = { text: 'LESS SURE', kind: 'forecast' }
/* SIMPLE-8d-0, 3: a satellite frame is tagged with its own time, "SATELLITE · 4:40p" (GIBS runs 10-40 min behind, so "LIVE" said a time it was not). */
export function sourceTag(i: { layer: MapLayer; range: MapRange; radarFrame?: 'radar' | 'nowcast' | null; stationNow?: boolean; satellite?: boolean; satelliteAt?: Date | null; satelliteWord?: string; timeZone?: string; lessSure?: boolean }): Tag {
  const t = sourceTagOf(i)
  return t === FORECAST_TAG && i.lessSure === true ? LESS_SURE_TAG : t
}
function sourceTagOf(i: { layer: MapLayer; range: MapRange; radarFrame?: 'radar' | 'nowcast' | null; stationNow?: boolean; satellite?: boolean; satelliteAt?: Date | null; satelliteWord?: string; timeZone?: string }): Tag {
  if (i.layer === 'radar') return i.range === 'live' && i.radarFrame === 'radar' ? { text: 'RADAR · LIVE', kind: 'live' } : FORECAST_TAG
  if (i.layer === 'wind') return i.stationNow === true ? { text: 'STATION · LIVE', kind: 'live' } : FORECAST_TAG
  if (i.satellite !== true) return FORECAST_TAG
  /* SIMPLE-8d-2c, 5.3: the source by name ("GOES-EAST · 4:40p", "GLOBAL SATELLITE · INFRARED · 4:00p", src/core/gmgsi.ts; 8d-2e wording); unnamed, SATELLITE. */
  const word = i.satelliteWord ?? 'SATELLITE'
  return i.satelliteAt != null && i.timeZone !== undefined ? { text: `${word} · ${formatShortClock(i.satelliteAt, i.timeZone)}`, kind: 'live', frameAt: i.satelliteAt.getTime() } : { text: `${word} · LIVE`, kind: 'live' }
}

/*
 * SIMPLE-8d-1d 4 (satellite): with a satellite frame on show the big time
 * said "Now 1:34p" over "SATELLITE · 1:10p": the picture is 24 min old. The
 * big time is the frame's own then, its clock with no "Now" (its day when it
 * is not today's); every other layer keeps bigTime.
 */
export function bigTimeShown(at: number, now: number, timeZone: string, tag: Tag): string {
  if (tag.frameAt === undefined) return bigTime(at, now, timeZone)
  const clock = formatShortClock(new Date(tag.frameAt), timeZone)
  return sameDay(tag.frameAt, now, timeZone) ? clock : `${weekday(tag.frameAt, timeZone)} ${clock}`
}

/* ---------------------------------------------------------------- the bubble */

/** One or two lines: the answer, then what qualifies it. */
export type Bubble = readonly [string] | readonly [string, string]

/**
 * WIND (1.4): "6 kt from the N" / "gusts 9 · cross-shore"; calm "Calm · 3 kt W".
 * Calm is the Wind page's calm (CALM_WORD_KT, in knots whatever the unit); the
 * gusts are said only when they add something (markerReadout gustSaid), the
 * rule every wind screen keeps. `side` is the At the beach card's word.
 * A wind the forecast did not give is a dash, never a zero.
 */
export function windBubble(speed: number | null, fromDeg: number | null, gust: number | null, unit: string, side: string | null, unitPerKt = 1): Bubble {
  if (speed === null || !Number.isFinite(speed)) return [`— ${unit}`, 'the forecast did not say']
  const n = Math.round(speed)
  const dir = fromDeg === null || !Number.isFinite(fromDeg) ? null : compassPoint(fromDeg)
  if (speed / unitPerKt < CALM_WORD_KT) return [n === 0 ? 'Calm' : `Calm · ${n} ${unit}${dir === null ? '' : ` ${dir}`}`]
  const head = `${n} ${unit}${dir === null ? '' : ` from the ${dir}`}`
  const rest = [gustSaid(speed, gust, unitPerKt) ? `gusts ${Math.round(gust)}` : null, side === null ? null : side === 'cross' ? 'cross-shore' : side].filter((x): x is string => x !== null)
  return rest.length === 0 ? [head] : [head, rest.join(' · ')]
}

/** Under this many mm/h the model's rain is no rain (a trace is not a shower). */
export const RAIN_FROM_MMH = 0.1
const WORD8: Record<string, string> = { N: 'north', NE: 'northeast', E: 'east', SE: 'southeast', S: 'south', SW: 'southwest', W: 'west', NW: 'northwest' }
/** "0.04 in/h", "0.1 in/h", "1.2 mm/h". */
export function rainRate(mmh: number, inches: boolean): string {
  if (!inches) return `${mmh < 10 ? mmh.toFixed(1) : Math.round(mmh)} mm/h`
  const inh = mmh / 25.4
  return `${inh < 0.1 ? inh.toFixed(2) : inh.toFixed(1)} in/h`
}

export interface RainCell {
  at: LatLon
  /** mm in the hour; null where the forecast said nothing. */
  rain: number | null
}

/**
 * FORECAST RAIN AT THE MARKER (1.4, 3): "Light rain" / "Thu 6a · 0.04 in/h"
 * from the model's grid, read at the cell nearest the marker; dry there and
 * wet elsewhere on the grid, "Dry here" / "rain stays south", the way to the
 * nearest wet cell worked out from the coordinates. Nothing known: a dash.
 * Never "no rain anywhere": the map shows what the model says, nothing more.
 */
/** SIMPLE-8d-0, 3b: the rain map's own failure, said as itself: never "Dry here" over a layer that did not load. */
export const RAIN_MAP_FAILED: Bubble = ["Rain map didn't load"]
export function forecastRainBubbleOr(cells: readonly RainCell[] | null, failed: boolean, marker: LatLon, when: string, inches: boolean): Bubble {
  if (failed) return RAIN_MAP_FAILED
  if (cells === null) return ['Reading the forecast…']
  return forecastRainBubble(cells, marker, when, inches)
}
export function forecastRainBubble(cells: readonly RainCell[], marker: LatLon, when: string, inches: boolean): Bubble {
  const known = cells.filter((c) => c.rain !== null && Number.isFinite(c.rain))
  if (known.length === 0) return ['Rain —', 'the forecast did not say']
  const near = known.reduce((a, b) => (distanceMeters(a.at, marker) <= distanceMeters(b.at, marker) ? a : b))
  const mmh = near.rain as number
  if (mmh >= RAIN_FROM_MMH) return [rainWord(mmhIntensity(mmh)), `${when} · ${rainRate(mmh, inches)}`]
  const wet = known.filter((c) => (c.rain as number) >= RAIN_FROM_MMH)
  if (wet.length === 0) return ['Dry here', when]
  const w = wet.reduce((a, b) => (distanceMeters(a.at, marker) <= distanceMeters(b.at, marker) ? a : b))
  return ['Dry here', `rain stays ${WORD8[compassPoint8(bearingBetween(marker, w.at))] ?? compassPoint8(bearingBetween(marker, w.at)).toLowerCase()}`]
}

/**
 * LIVE RAIN AT THE SPOT (3: "agrees with the home rain banner"): the home's
 * own reading (src/core/rainNow.ts rainNow, the same radar, stations and
 * nowcast), in the bubble's words. A nowcast frame ahead of now reads that
 * quarter hour's bar.
 */
export function liveRainBubble(r: RainNow | null, at: number, now: number, timeZone: string, inches: boolean): Bubble {
  if (r === null || r.state === 'unknown') return ['Rain —', 'radar did not say']
  if (at > now + 5 * 60_000) {
    const bar = r.bars.find((b) => b.from.getTime() <= at && at < b.to.getTime()) ?? null
    if (bar !== null && bar.mm !== null) return bar.mm * 4 >= RAIN_FROM_MMH ? [rainWord(mmhIntensity(bar.mm * 4)), `${formatShortClock(new Date(at), timeZone)} · ${rainRate(bar.mm * 4, inches)}`] : ['Dry here', `${formatShortClock(new Date(at), timeZone)} · nowcast`]
  }
  if (r.state === 'raining') return [rainWord(r.intensity ?? 'light'), r.endsAt === null ? 'now' : `now · ends ${r.endsBy ? 'by ' : ''}~${formatShortClock(r.endsAt, timeZone)}`]
  if (r.state === 'starting' && r.startsAt !== null) return ['Dry here', `rain starts ~${formatShortClock(r.startsAt, timeZone)}`]
  if (r.state === 'nearby') return ['Dry here', r.movingTowardDeg === null ? 'showers nearby' : `showers nearby · moving ${compassPoint(r.movingTowardDeg)}`]
  return ['Dry here', 'now']
}

/*
 * CLOUDS (1.4): "Overcast" / "high + mid cloud · sun hidden", never "100%
 * cloud · low 4% · mid 100% · high 100%". The cover word from the total;
 * the decks that are there (each at HIGH_ONLY_UNDER or more), highest first;
 * and what the sun does, by day only. High cloud alone is thin cloud the sun
 * shows through (SIMPLE-7, S2.11), whatever its percentage.
 */
export function coverWord(total: number): string {
  return total >= 88 ? 'Overcast' : total >= 63 ? 'Mostly cloudy' : total >= 38 ? 'Partly cloudy' : total >= 13 ? 'A few clouds' : 'Clear sky'
}
export function cloudBubble(total: number | null, low: number | null, mid: number | null, high: number | null, day: boolean): Bubble {
  const ok = (v: number | null): v is number => v !== null && Number.isFinite(v)
  if (!ok(low) || !ok(mid) || !ok(high)) return ok(total) ? [coverWord(total)] : ['Cloud —', 'the forecast did not say']
  const decks = [high >= HIGH_ONLY_UNDER ? 'high' : null, mid >= HIGH_ONLY_UNDER ? 'mid' : null, low >= HIGH_ONLY_UNDER ? 'low' : null].filter((x): x is string => x !== null)
  const sum = ok(total) ? total : Math.max(low, mid, high)
  if (decks.length === 1 && decks[0] === 'high') return ['Thin high cloud', day ? 'sun shows through' : 'sky shows through']
  const head = coverWord(decks.length === 0 ? Math.min(sum, 12) : sum)
  if (decks.length === 0) return [head]
  const thick = Math.max(low, mid)
  const sun = !day ? null : thick >= 88 || (sum >= 88 && thick >= 60) ? 'sun hidden' : thick >= 38 ? 'sun in and out' : 'sun mostly out'
  return [head, [`${decks.join(' + ')} cloud`, sun].filter((x): x is string => x !== null).join(' · ')]
}

/* ---------------------------------------------------------------- the fit */

/** The controls' share of the screen's height (1: "controls under 15% of the screen"). */
export const CONTROLS_MAX_SHARE = 0.15
export const controlsFit = (cardPx: number, screenPx: number): boolean => screenPx > 0 && cardPx / screenPx < CONTROLS_MAX_SHARE

/* ---------------------------------------------------------------- first use */

/** "Hold anywhere to move the marker" is a first-use tip (1.6): shown until closed or used, then never again on this phone. */
export const HOLD_TIP_KEY = 'scoutngo.holdTip.v1'
