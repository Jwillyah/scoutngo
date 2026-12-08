/*
 * THE WEATHER PAGE'S WORDS AND SHAPES (Batch SIMPLE-7, Section 1, W1 "Sky
 * Glass"; mockup docs/mockups/simple7/wx_A.png). Everything the page says or
 * draws from a number is built here, in code, from the one weather store's
 * numbers; the model is asked for nothing. A value that is not known is null,
 * and the page says a dash and "the forecast did not say".
 *
 *   summary      one to three plain sentences: the rain, the gusts, tomorrow
 *   condition    the sky word, honest about rain that just fell ("Rain ended
 *                · cloudy now"; never the sky word alone after
 *                PAST_RAIN_SAY_MM in the last PAST_RAIN_HOURS)
 *   week bars    each day's range on the week's scale, the dot for now
 *   wind tile    the arrow's heading (where the wind blows to), easing or
 *                building in the next hours
 *   feels like   why, in words
 *   rain tile    the last 6 h, summed from the hours
 *   visibility   in words
 *   moon         full in N days
 */
import { RAIN_LIKELY, RAIN_SOME } from './weatherWords.ts'

/** 0.1 in: rain this much in the last PAST_RAIN_HOURS is said ("Rain ended"), never a bare sky word. */
export const PAST_RAIN_SAY_MM = 2.54
export const PAST_RAIN_HOURS = 3
/** Gusts from this are said in the summary: 25 mph. */
export const GUST_SAY_MPS = 11.2
/** Tomorrow's high this much off today's is "colder"/"warmer"; twice it, "much": 4 °F, 8 °F. */
export const TEMP_SWING_C = 2.2
/** The hours the summary looks ahead. */
export const SUMMARY_HOURS = 12
/** A wind that changes this much (and at least WIND_CHANGE_MPS) in the next WIND_LOOK_HOURS is easing or building. */
export const WIND_CHANGE_SHARE = 0.3
export const WIND_CHANGE_MPS = 2
export const WIND_LOOK_HOURS = 6
/** Feels-like this far off the air temperature has a reason said. */
export const FEELS_SAY_C = 1.5
export const SYNODIC_DAYS = 29.530588

export interface GlassHour {
  at: Date
  /** Chance of rain, 0-1; null when not said. */
  rain: number | null
  /** Gust, m/s; null when not said. */
  gustMps: number | null
}

export interface SummaryIn {
  now: Date
  /** The hours from now on (at least SUMMARY_HOURS), in order. */
  hours: readonly GlassHour[]
  /** The nowcast's rain line ("Light rain now · ends ~11:50 PM"); it wins when said. */
  rainLine: string | null
  todayHiC: number | null
  tomorrowHiC: number | null
  clock: (d: Date) => string
  speed: (mps: number) => string
  deg: (c: number) => string
}

/** The summary's sentences, in order; empty when nothing is known. */
export function summarySentences(s: SummaryIn): string[] {
  const out: string[] = []
  const ahead = s.hours.filter((h) => h.at.getTime() >= s.now.getTime() - 1_800_000 && h.at.getTime() <= s.now.getTime() + SUMMARY_HOURS * 3_600_000)
  if (s.rainLine !== null) out.push(`${s.rainLine.replace(/ · /g, ', ')}.`)
  else if (ahead.length > 0 && ahead.every((h) => h.rain !== null)) {
    const wet = ahead.findIndex((h) => (h.rain as number) >= RAIN_LIKELY)
    const some = ahead.findIndex((h) => (h.rain as number) >= RAIN_SOME)
    if (wet >= 0) {
      const dry = ahead.findIndex((h, i) => i > wet && (h.rain as number) < RAIN_SOME)
      out.push(`Rain likely around ${s.clock(ahead[wet].at)}${dry < 0 ? '' : `, drier by ${s.clock(ahead[dry].at)}`}.`)
    } else if (some >= 0) {
      out.push(`A chance of rain around ${s.clock(ahead[some].at)} (${Math.round((ahead[some].rain as number) * 100)}%).`)
    } else out.push(`Dry for the next ${SUMMARY_HOURS} hours.`)
  }
  const gusts = ahead.filter((h) => h.gustMps !== null)
  if (gusts.length > 0) {
    const top = gusts.reduce((a, b) => ((b.gustMps as number) > (a.gustMps as number) ? b : a))
    if ((top.gustMps as number) >= GUST_SAY_MPS) out.push(`Gusts to ${s.speed(top.gustMps as number)} around ${s.clock(top.at)}.`)
  }
  if (s.todayHiC !== null && s.tomorrowHiC !== null) {
    const d = s.tomorrowHiC - s.todayHiC
    if (Math.abs(d) >= TEMP_SWING_C) out.push(`${Math.abs(d) >= 2 * TEMP_SWING_C ? 'Much ' : ''}${d < 0 ? 'colder' : 'warmer'} tomorrow: ${s.deg(s.tomorrowHiC)}.`.replace(/^./, (c) => c.toUpperCase()))
  }
  return out
}

/** Rain summed over the `hours` before now, mm; null when any of those hours is missing. */
export function pastRainMm(series: readonly { at: number; mm: number | null }[], now: Date, hours: number): number | null {
  const end = Math.floor(now.getTime() / 3_600_000) * 3_600_000
  let sum = 0
  for (let k = 1; k <= hours; k += 1) {
    /* Open-Meteo's hourly precipitation at T is the hour before T: the hour ending at `end - (k - 1) h`. */
    const t = end - (k - 1) * 3_600_000
    const got = series.find((x) => x.at === t)
    if (got === undefined || got.mm === null) return null
    sum += got.mm
  }
  return Math.round(sum * 100) / 100
}

/** The condition line's first part: the sky word, or "Rain ended · <sky> now" after real rain that has stopped. */
export function conditionWords(sky: string | null, pastMm: number | null, rainingNow: boolean): string {
  const word = sky ?? '—'
  if (!rainingNow && pastMm !== null && pastMm >= PAST_RAIN_SAY_MM) return `Rain ended · ${sky === null ? 'dry' : sky.toLowerCase()} now`
  return word
}

/** A day's range on the week's scale, as % from the left; the dot for now on today. */
export function weekBar(lo: number | null, hi: number | null, weekLo: number, weekHi: number, now: number | null = null): { left: number; right: number; dot: number | null } | null {
  if (lo === null || hi === null || !Number.isFinite(weekLo) || !Number.isFinite(weekHi)) return null
  const span = Math.max(1, weekHi - weekLo)
  const x = (v: number) => Math.round(((Math.max(weekLo, Math.min(weekHi, v)) - weekLo) / span) * 1000) / 10
  return { left: x(lo), right: Math.round((100 - x(hi)) * 10) / 10, dot: now === null ? null : x(now) }
}

/** Where the wind blows to, degrees: the arrow's heading. */
export const blowsToward = (fromDeg: number): number => (fromDeg + 180) % 360

/** "easing to 10 mph by 3 PM", "building to 25 mph by 1 PM"; null when steady or not known. */
export function windTrend(nowMps: number | null, later: readonly { at: Date; mps: number | null }[], speed: (mps: number) => string, clock: (d: Date) => string): string | null {
  if (nowMps === null) return null
  for (const h of later) {
    if (h.mps === null) return null
    const d = h.mps - nowMps
    if (Math.abs(d) >= WIND_CHANGE_MPS && Math.abs(d) >= WIND_CHANGE_SHARE * Math.max(nowMps, 0.1)) return `${d < 0 ? 'easing' : 'building'} to ${speed(h.mps)} by ${clock(h.at)}`
  }
  return null
}

/** Why it feels other than the air: "Wind makes it feel 6° cooler."; null when within FEELS_SAY_C or not known. */
export function feelsWhy(tempC: number | null, feelsC: number | null, windMps: number | null, humidity: number | null, degDiff: (c: number) => string): string | null {
  if (tempC === null || feelsC === null) return null
  const d = feelsC - tempC
  if (Math.abs(d) < FEELS_SAY_C) return 'About the same as the air.'
  if (d < 0) return windMps !== null && windMps >= 2 ? `Wind makes it feel ${degDiff(-d)} cooler.` : `Feels ${degDiff(-d)} cooler.`
  return humidity !== null && humidity >= 50 ? `Humidity makes it feel ${degDiff(d)} warmer.` : `Feels ${degDiff(d)} warmer.`
}

/** Visibility, miles, in words (never "clear"). */
export function visibilityWords(mi: number | null): string | null {
  if (mi === null) return null
  if (mi >= 10) return 'A long view.'
  if (mi >= 5) return 'A good view.'
  if (mi >= 2) return 'Some haze.'
  return 'Low visibility.'
}

/** Days to the next full moon from suncalc's phase (0 new, 0.5 full); "Full tonight" under a day. */
export function fullMoonWords(phase: number): string {
  const days = (((0.5 - phase) % 1) + 1) % 1 * SYNODIC_DAYS
  if (days < 1 || days > SYNODIC_DAYS - 1) return 'Full tonight'
  const n = Math.round(days)
  return `Full in ${n} day${n === 1 ? '' : 's'}`
}

/** The sun's place on the day's arc, 0 at sunrise to 1 at sunset; null at night or when not known. */
export function sunArc(now: Date, rise: Date | null, set: Date | null): number | null {
  if (rise === null || set === null || Number.isNaN(rise.getTime()) || Number.isNaN(set.getTime())) return null
  const f = (now.getTime() - rise.getTime()) / (set.getTime() - rise.getTime())
  return f < 0 || f > 1 ? null : Math.round(f * 1000) / 1000
}

/** The tiles, in the mockup's order (two columns). */
export const GLASS_TILES = ['wind', 'feels', 'sunset', 'rain', 'uv', 'humidity', 'visibility', 'moon'] as const
export type GlassTile = (typeof GLASS_TILES)[number]
/**
 * Where each tile opens: its own existing page, never the planner. 'details'
 * is the one Weather page's hour chart behind src/config/flags.ts
 * WEATHER_GLASS; 'radar' the Weather map on Radar; 'wind' the Weather map on
 * Wind (the home's Wind tile's own door); 'sky' and 'sky-night' the Sky page.
 */
export const GLASS_TILE_OPENS: Record<GlassTile, 'wind' | 'sky' | 'sky-night' | 'radar' | 'details'> = {
  wind: 'wind',
  feels: 'details',
  sunset: 'sky',
  rain: 'radar',
  uv: 'details',
  humidity: 'details',
  visibility: 'details',
  moon: 'sky-night',
}
