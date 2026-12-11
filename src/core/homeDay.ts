/*
 * THE NEW HOME'S ARITHMETIC (Batch M, Section 3). Everything the home says
 * in words is worked out here from the forecast the phone already holds:
 * the sky in a word, the rain line, the six steps of the hourly strip, and
 * the best windows across what the user does. Facts, never advice (rule
 * 28): "Rain from 3 PM", never "bring a jacket"; nothing is ever "clear" in
 * the sense of safe, and the sky word for WMO code 0 is "Sunny" by day and
 * "Clear sky" at night only as a description of cloud.
 */
import { CALM_GLASSY_KT, type SurfCall } from './surfCall.ts'
import { windTag, type WindTag } from './briefing.ts'
import type { StepEvidence } from './skyStep.ts'
import { oneSkyCall } from './oneSkyCall.ts'
import { getTimes } from 'suncalc'
import { formatClock, formatShortHour, wallClock } from './timezone.ts'
import { surfOn, surfTag, type SurfShape } from './surf.ts'
import { rangeEnds } from './surfRange.ts'

const HOUR = 3_600_000
const KT_PER_MPS = 3600 / 1852

/* ------------------------------------------------------------ the sky word */

export type SkyIcon = 'sun' | 'moon' | 'partly' | 'partly-night' | 'cloud' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm'

/** The forecast's WMO weather code in a word and an icon. Null code: a dash. */
export function conditionOf(code: number | null, day: boolean): { word: string; icon: SkyIcon } | null {
  if (code === null || !Number.isFinite(code)) return null
  if (code === 0) return day ? { word: 'Sunny', icon: 'sun' } : { word: 'No cloud', icon: 'moon' }
  if (code === 1) return day ? { word: 'Mostly sunny', icon: 'partly' } : { word: 'Few clouds', icon: 'partly-night' }
  if (code === 2) return { word: 'Partly cloudy', icon: day ? 'partly' : 'partly-night' }
  if (code === 3) return { word: 'Cloudy', icon: 'cloud' }
  if (code === 45 || code === 48) return { word: 'Fog', icon: 'fog' }
  if (code >= 51 && code <= 57) return { word: 'Drizzle', icon: 'drizzle' }
  if (code === 66 || code === 67) return { word: 'Freezing rain', icon: 'rain' }
  if (code >= 61 && code <= 65) return { word: code === 65 ? 'Heavy rain' : 'Rain', icon: 'rain' }
  if (code >= 71 && code <= 77) return { word: 'Snow', icon: 'snow' }
  if (code >= 80 && code <= 82) return { word: 'Showers', icon: 'rain' }
  if (code === 85 || code === 86) return { word: 'Snow showers', icon: 'snow' }
  if (code >= 95) return { word: 'Thunderstorms', icon: 'storm' }
  return null
}

/* ------------------------------------------------------------ the rain line */

/** An hour wetter than this is rain; less is a trace the models scatter everywhere. */
export const RAIN_MM = 0.2
export const RAIN_AHEAD_H = 6

export interface RainHour {
  at: Date
  mm: number | null
}

/** "No rain next 6 h", "Rain from 3 PM", "Rain now", or null when the forecast does not say. */
export function rainLine(hours: readonly RainHour[], now: Date, timeZone: string): string | null {
  const ahead = hours.filter((h) => h.at.getTime() + HOUR > now.getTime() && h.at.getTime() < now.getTime() + RAIN_AHEAD_H * HOUR)
  if (ahead.length === 0 || ahead.every((h) => h.mm === null)) return null
  const wet = ahead.find((h) => h.mm !== null && h.mm >= RAIN_MM)
  if (wet === undefined) return ahead.some((h) => h.mm === null) ? null : `No rain next ${RAIN_AHEAD_H} h`
  if (wet.at.getTime() <= now.getTime()) return 'Rain now'
  return `Rain from ${hourWord(wet.at, timeZone)}`
}

/* ---------------------------------------------------------- the hourly strip */

export interface StripStep {
  at: Date
  /** 'hour' a forecast hour; 'sunrise' / 'sunset' the event itself, at its minute. */
  kind: 'hour' | 'sunrise' | 'sunset'
  label: string
}

/**
 * Six steps from now, two hours apart, with the day's sunrise or sunset in
 * place of the step nearest it when it falls inside the span: "Now, 11a,
 * 1p, 3p, Sunset 4:59, 7p".
 */
export function stripSteps(now: Date, lat: number, lon: number, timeZone: string, n = 6, stepH = 2): StripStep[] {
  const top = new Date(Math.floor(now.getTime() / HOUR) * HOUR)
  const steps: StripStep[] = Array.from({ length: n }, (_, i) => {
    const at = new Date(top.getTime() + i * stepH * HOUR)
    return { at, kind: 'hour' as const, label: i === 0 ? 'Now' : formatShortHour(at, timeZone) }
  })
  const end = steps[steps.length - 1].at.getTime() + HOUR
  for (const day of [0, 1]) {
    const t = getTimes(new Date(now.getTime() + day * 24 * HOUR), lat, lon)
    for (const kind of ['sunrise', 'sunset'] as const) {
      const e = t[kind]
      if (!(e instanceof Date) || Number.isNaN(e.getTime()) || e.getTime() <= now.getTime() || e.getTime() > end) continue
      let near = 1
      for (let i = 1; i < steps.length; i += 1) if (Math.abs(steps[i].at.getTime() - e.getTime()) < Math.abs(steps[near].at.getTime() - e.getTime())) near = i
      if (steps[near].kind !== 'hour') continue
      steps[near] = { at: e, kind, label: formatClock(e, timeZone).replace(/ [AP]M$/, '') }
    }
  }
  return steps
}

/* ---------------------------------------------------------- the best windows */

export type Activity = 'surf' | 'shoot' | 'drone' | 'fish' | 'weather'
export const ACTIVITIES: readonly Activity[] = ['surf', 'shoot', 'drone', 'fish', 'weather']

export interface SpanHour<T> {
  at: Date
  value: T
}

/** The longest run of consecutive hours passing `ok`, at least `minH` long; its first hour and the hour after its last. */
export function bestRun<T>(hours: readonly SpanHour<T>[], ok: (v: T) => boolean, minH = 2): { from: Date; to: Date; values: T[] } | null {
  const sorted = [...hours].sort((a, b) => a.at.getTime() - b.at.getTime())
  let best: { from: Date; to: Date; values: T[] } | null = null
  let run: SpanHour<T>[] = []
  const close = () => {
    if (run.length >= minH && (best === null || run.length > best.values.length)) best = { from: run[0].at, to: new Date(run[run.length - 1].at.getTime() + HOUR), values: run.map((r) => r.value) }
    run = []
  }
  for (const h of sorted) {
    if (run.length > 0 && h.at.getTime() - run[run.length - 1].at.getTime() > HOUR * 1.5) close()
    if (ok(h.value)) run.push(h)
    else close()
  }
  close()
  return best
}

/** "8–11 AM", "10 AM–1 PM", "4:22–4:59 PM": a span the short way. */
export function spanWords(from: Date, to: Date, timeZone: string): string {
  const a = formatClock(from, timeZone).replace(/:00 /, ' ')
  const b = formatClock(to, timeZone).replace(/:00 /, ' ')
  const [aT, aM] = a.split(' ')
  const [bT, bM] = b.split(' ')
  if (aM !== undefined && aM === bM) return `${aT}–${bT} ${bM}`
  return `${a}–${b}`
}

function hourWord(at: Date, timeZone: string): string {
  return formatClock(at, timeZone).replace(/:00 /, ' ')
}

export interface WindowRow {
  activity: Activity
  /** Bold: "Surf 8–11 AM". */
  head: string
  /** "2 ft, offshore". */
  reason: string
  /** Batch Flow, Section 3: when it starts, for the home's "Next:" line. */
  from?: Date
}

/** Up to three rows, in the order the user's activities were picked; the first that qualify. */
export function bestWindows(picked: readonly Activity[], rows: Partial<Record<Activity, WindowRow | null>>, max = 3): WindowRow[] {
  return picked.flatMap((a) => (rows[a] == null ? [] : [rows[a] as WindowRow])).slice(0, max)
}

/** When nothing qualifies: "Nothing standout today · Tue sunset looks good", or the first half alone. */
export function nothingLine(day: 'today' | 'tomorrow', nextGood: { day: string; what: string } | null): string {
  return `Nothing standout ${day}${nextGood === null ? '' : ` · ${nextGood.day} ${nextGood.what} looks good`}`
}

/*
 * A WEEK DAY'S SURF (Batch QA, Section 0B; field 10 Nov: "Best this week: Wed
 * surf · Fri surf" and "Surf" on every day while the swell faded). Days 1-3
 * say "Surf" only when the day's peak hour is Fun or Firing on the one scale
 * (src/core/surf.ts surfTag), else the day's range; days 4-7 (index 3 and
 * on) never say Fun: the range and the odds, the share of the day's hours the
 * scale calls Fun or better. Facts, never a promise.
 */
export const WEEK_SURE_DAYS = 3
export type SurfOdds = 'good odds' | 'some odds' | 'low odds'
/*
 * Batch Polish, Section 4: a day's range follows the model's whole sea, which
 * on a windy day is mostly wind waves (VB, 14 Nov in the 11 Nov forecast:
 * "3–4 ft" with the swell at 1.9 ft and the wind waves at 3.2 ft). The range
 * is not widened past the model; it says which made it, "· wind sea", when
 * the wind waves outran the swell at the day's biggest hour.
 */
export function weekSurf(bars: readonly { faceFt: number; shape: SurfShape | null; swellFt?: number | null; windWaveFt?: number | null }[], dayIndex: number): { on: boolean; words: string | null } {
  if (bars.length === 0) return { on: false, words: null }
  const lo = Math.min(...bars.map((b) => b.faceFt))
  const hi = Math.max(...bars.map((b) => b.faceFt))
  const [a, b] = rangeEnds(lo, hi)
  const top = bars.reduce((m, x) => (x.faceFt > m.faceFt ? x : m))
  const windSea = top.windWaveFt != null && top.swellFt != null && top.windWaveFt > top.swellFt
  const range = `${a}–${b} ft${windSea ? ' · wind sea' : ''}`
  const onShare = bars.filter((x) => surfOn(surfTag(x.faceFt, x.shape))).length / bars.length
  if (dayIndex >= WEEK_SURE_DAYS) return { on: false, words: `${range} · ${onShare >= 0.5 ? 'good odds' : onShare > 0 ? 'some odds' : 'low odds'}` }
  const peak = bars.reduce((m, x) => (x.faceFt > m.faceFt ? x : m))
  const on = surfOn(surfTag(peak.faceFt, peak.shape))
  return { on, words: on ? null : range }
}

/**
 * A week row's surf from the day's one call (Batch TRUTH, Section 1;
 * src/core/surfCall.ts): "Surf" when the call is Fun or Firing in the first
 * WEEK_SURE_DAYS days, else its range; the range is the fact either way, the
 * same the cards and the Surf page print.
 */
export function weekSurfRow(call: SurfCall | null, dayIndex: number): { on: boolean; words: string | null; fact: string | null } {
  if (call === null) return { on: false, words: null, fact: null }
  const on = dayIndex < WEEK_SURE_DAYS && surfOn(call.size)
  return { on, words: on ? null : call.words, fact: call.words }
}

/**
 * A week row's pill (Batch TRUTH, Section 4): its best activity, the one the
 * "Best this week" line names, as a go; else, with Shoot picked, the
 * sunset's call; else none. The line and the pills read the same worth, so a
 * row the line calls best never says Skip.
 */
/** The pill's word for a day's best activity; the "Best this week" line says the same word (Batch LIVE, Section 3.6: "Tue fish" over a pill saying "Calm"). */
export const WEEK_WORD: Record<Activity, string> = { surf: 'Surf', shoot: 'Color', drone: 'Drone', fish: 'Calm', weather: 'Dry' }

export function weekPill(worth: Activity | null, sunsetCall: 'Go' | 'Maybe' | 'Skip' | null, shoot: boolean): { word: string; tone: 'go' | 'maybe' | 'skip' | 'none' } | null {
  const WORD = WEEK_WORD
  if (worth !== null) return { word: WORD[worth], tone: 'go' }
  if (!shoot) return null
  return sunsetCall === null ? { word: '—', tone: 'none' } : { word: sunsetCall, tone: sunsetCall.toLowerCase() as 'go' | 'maybe' | 'skip' }
}

/** "Best this week: Mon sunset · Thu surf", or null when nothing in the week stands out. */
export function weekHeadline(best: readonly { day: string; what: string }[]): string | null {
  if (best.length === 0) return null
  return `Best this week: ${best.slice(0, 2).map((b) => `${b.day} ${b.what}`).join(' · ')}`
}

/* ------------------------------------------------------------- the cards */

export type CardKind = 'surf' | 'wind' | 'tide' | 'sky' | 'drone' | 'moon'

/**
 * Six on the home (Batch Pages, Section 1; board HomeV9): Surf · Wind · Tide
 * · Sky · Drone · Moon. The tall phone's spare height goes to them, never to
 * gaps. Sky is the old Sunset card: the time, the colour call and one reason.
 */
export const HOME_CARDS = 6

/** The cards in the picker's order: each activity's own first, then the rest; the drone only when picked or in the kit; the first HOME_CARDS shown. */
export function cardList(order: readonly Activity[], drone: boolean, max = HOME_CARDS): CardKind[] {
  const own: Record<Activity, CardKind[]> = { surf: ['surf', 'wind', 'tide'], shoot: ['sky', 'moon'], drone: ['drone', 'wind'], fish: ['wind', 'tide'], weather: ['wind', 'tide'] }
  const list: CardKind[] = []
  for (const a of order) for (const c of own[a]) if (!list.includes(c)) list.push(c)
  for (const c of ['surf', 'wind', 'tide', 'sky', 'drone', 'moon'] as const) if (!list.includes(c)) list.push(c)
  return list.filter((c) => c !== 'drone' || drone).slice(0, max)
}

/**
 * The colour call in words, the one set every screen uses (Batch QA, Section
 * 0). Batch SIMPLE-6, H12: the call's step on the 5-step scale (src/core/
 * skyStep.ts), "Flat", "A little", "Some color", "Good", "Fire"; no call,
 * null. It takes the read, not the bare call: a Skip is 1 or 2 by its
 * evidence.
 */
export function colorWords(read: StepEvidence | null | undefined): string | null {
  /* SIMPLE-8c, 8: through the one selector Color tonight reads too (src/core/oneSkyCall.ts). */
  return oneSkyCall(read).word
}

/** The wind to the beach in words: "cross-shore", never the bare "cross" (Batch Pages, Section 1); five bands since Batch TRUTH ("cross-offshore"). */
export function sideWords(tag: WindTag): string {
  return tag === 'Cross' ? 'cross-shore' : tag.toLowerCase()
}

/** The side in a short word, for a narrow card line: "cross-off", "cross-on", "cross" (Batch TRUTH, Section 4). */
export function sideShort(tag: WindTag): string {
  return tag === 'Cross-offshore' ? 'cross-off' : tag === 'Cross-onshore' ? 'cross-on' : tag === 'Cross' ? 'cross' : tag.toLowerCase()
}

/**
 * The wind card's side line, short enough for two lines at most (Batch TRUTH,
 * Section 4: "cross-shore until 9 AM" wrapped to three): the side now and,
 * when it turns, what it turns to and when: "cross-off · offshore 9a".
 */
export function sideSpanWords(now: WindTag, change: { tag: WindTag; at: Date } | null, timeZone: string): string {
  if (change === null) return `${sideWords(now)} all day`
  const h = wallClock(change.at, timeZone)
  const hour = h === null ? '' : ` ${h.hour === 0 ? 12 : h.hour > 12 ? h.hour - 12 : h.hour}${h.minute === 0 ? '' : `:${String(h.minute).padStart(2, '0')}`}${h.hour < 12 ? 'a' : 'p'}`
  /* Batch NOW, Section 2.4: one line, the side now to the side it turns: "offshore → cross-shore 5p". */
  return `${sideShort(now)} → ${change.tag === 'Cross' ? 'cross-shore' : sideShort(change.tag)}${hour}`
}

/* ------------------------------------------------------------- the ground */

export type Ground = 'night' | 'storm' | 'fog' | 'rain' | 'golden' | 'cloud' | 'day'
/** Night below this sun height: civil dusk (Batch N A1: by the sun, not the clock). */
export const NIGHT_SUN_DEG = -6
/** Sunrise and sunset colours while the sun is lower than this. */
export const GOLDEN_SUN_DEG = 8

/** The home's background: night by the sun; then storms, fog, rain; then sunrise or sunset; then overcast or a day sky. */
export function groundOf(sunDeg: number, code: number | null, storms: boolean): Ground {
  if (sunDeg < NIGHT_SUN_DEG) return 'night'
  if (storms || (code !== null && code >= 95)) return 'storm'
  if (code === 45 || code === 48) return 'fog'
  if (code !== null && code >= 51) return 'rain'
  if (sunDeg < GOLDEN_SUN_DEG) return 'golden'
  if (code === 3) return 'cloud'
  return 'day'
}

/** Batch Beach, Section 6: the Sky card's strip is in colour only for a possible or likely call (Maybe, Go); grey for Unlikely (Skip) and for none. */
export const skyStripLit = (call: 'Go' | 'Maybe' | 'Skip' | null): boolean => call === 'Go' || call === 'Maybe'

/**
 * The Wind tile's side (Batch SIMPLE-5, Section 2.3): where the wind blows
 * from against the way the beach faces (src/core/coastFacing.ts windSide, via
 * briefing.ts windTag), in the Wind page's own words: "offshore",
 * "cross-offshore", "cross-shore", "cross-onshore", "onshore". No facing (an
 * inland spot, or the sea not read yet) or no direction (calm): null, never a guess.
 */
export function windSideWords(fromDeg: number | null, facing: number | null): string | null {
  const tag = windTag(fromDeg, facing)
  return tag === null ? null : sideWords(tag)
}

/*
 * THE WIND WORD A LITTLE INLAND (SIMPLE-5 addendum 4, E1; 25 mi decided by
 * Jwilly 7 Dec). Near Norfolk the spot is more than 1.5 km from a beach, so
 * it has no facing and the Wind tile said no side at all. With no beach at
 * the spot, the word is the beach's the Surf tile reads (its facing):
 * "onshore" (SIMPLE-8c, 8: no longer named; the spot is in the header), while that beach is within WIND_BEACH_MI;
 * further, no word. A spot on a beach keeps its own word, unnamed.
 */
export const WIND_BEACH_MI = 25
/*
 * ONE SIDE ON A SURF BEACH (SIMPLE-7, S2.5; 7 Dec, Sandbridge: the home said
 * "offshore" while the Surf page said "Choppy · cross-offshore"). The Wind
 * tile read the minute's wind against the briefing's facing, the surf the
 * hour's wind against the surf beach's: two sources for one fact. On its own
 * surf beach the spot says the surf read's side (`surfSide`, the one surf
 * object, src/lib/useSurfNow.ts sideWord), whenever that read has one.
 */
export function windSideAt(fromDeg: number | null, spotFacing: number | null, beach: { km: number; facing: number | null; name: string } | null, surfSide: string | null = null): string | null {
  if (spotFacing !== null && beach === null && surfSide !== null) return surfSide
  if (spotFacing !== null) return windSideWords(fromDeg, spotFacing)
  if (beach === null || beach.facing === null || beach.km / 1.609344 > WIND_BEACH_MI) return null
  /*
   * SIMPLE-8c, 8: the beach is not named any more. 11 Dec the tile read "cross-offshore at
   * Virginia Bea…", cut; the spot is in the header. `beach.name` stays in the type for the
   * callers that still pass it.
   */
  return windSideWords(fromDeg, beach.facing)
}

/*
 * THE CALM WORD (SIMPLE-5 addendum, D1.3; done in SIMPLE-7). 3 kt WSW at
 * Virginia Beach is offshore, and the tile said "offshore" as if it blew;
 * under WIND_CALM_WORD_KT the side leads with "Calm": "Calm · offshore".
 * The threshold is the Surf tile's "Calm · glassy" (src/core/surfCall.ts
 * CALM_GLASSY_KT, the raw speed, not the rounded one), so the two tiles call
 * the same hour calm. No side (under CALM_KT the vane has no direction, or no
 * beach): nothing added; the value already says "Calm" under 3 kt.
 */
export const WIND_CALM_WORD_KT = CALM_GLASSY_KT
export function windCalmSide(side: string | null, mps: number | null): string | null {
  if (side === null || mps === null || !Number.isFinite(mps)) return side
  return mps * KT_PER_MPS < WIND_CALM_WORD_KT ? `Calm · ${side}` : side
}

/*
 * THE WIND TILE'S ONE LINE (SIMPLE-6, follow-up to H3). "gusts 10 kt ·
 * cross-onshore" wrapped in a half-width tile at 390 px and left the arrows
 * 3 px. The side word is what was asked for, so it leads and is never cut;
 * the gusts come after it as one piece that GIVES WAY: on a line too narrow
 * for both, it goes whole (src/styles/home-tiles.css .htile__line--give), never
 * an ellipsis. No side (no beach, calm): the gusts alone, as before.
 */
export function windTileLine(gusts: string | null, side: string | null): { text: string; give?: true }[] {
  if (side === null) return gusts === null ? [] : [{ text: gusts }]
  return gusts === null ? [{ text: side }] : [{ text: side }, { text: `· ${gusts}`, give: true }]
}
