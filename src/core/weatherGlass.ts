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
 *   precipitation  today's and tomorrow's totals, summed from the hours (SIMPLE-8, 4.3)
 *   pressure     the gauge's needle and the trend's arrow (SIMPLE-8, 4.3)
 *   compass      the ring's ticks (SIMPLE-8, 4.3)
 */
import { localDate } from './modelSkill.ts'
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
  /** SIMPLE-8d-1d 4: the NWS alert's own gust words in force here ("gusts up to 45 mph", nwsGustWords); null or absent when none says one. */
  nwsGust?: string | null
}

/*
 * SIMPLE-8d-1d 4 (found 14 Dec, 8): "Gusts to 46 kt around 3 PM" under an
 * NWS alert saying "gusts up to 45 mph" (39 kt). Not a unit slip: the page asks
 * Open-Meteo in m/s (src/lib/tideSheetData.ts, wind_speed_unit=ms) and writes
 * knots from it, and Open-Meteo's own knots for 14 Dec on the NC coast say the
 * same, 42 kt at noon (scratch probe, the house User-Agent). The model really
 * is higher than the NWS. So under an alert with a gust in it the summary
 * quotes the NWS first, as issued, and says whose our number is.
 */
const NWS_GUST = /\bgusts?\s+(?:up\s+to|to|as\s+high\s+as|of|around|near)\s+(\d{2,3})\s*(mph|kt|knots)\b/i
/** The first alert's gust as the NWS wrote it ("gusts up to 45 mph"); null when no alert in force here says one. */
/** A marine alert's numbers are for the open water, not the beach (SIMPLE-8d-2i, 3): said "at sea". */
export const MARINE_EVENT = /\b(small craft|gale|storm warning|hurricane force wind|special marine|hazardous seas|marine)\b/i
export function nwsGustWords(alerts: readonly { event?: string | null; headline?: string | null; description?: string | null }[] | null | undefined): string | null {
  for (const a of alerts ?? []) {
    const m = NWS_GUST.exec(`${a.headline ?? ''} ${a.description ?? ''}`)
    if (m !== null) return `gusts up to ${m[1]} ${/^k/i.test(m[2]) ? 'kt' : 'mph'}${MARINE_EVENT.test(a.event ?? '') ? ' at sea' : ''}`
  }
  return null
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
    if (s.nwsGust != null) out.push(`NWS: ${s.nwsGust}. Forecast model: ${s.speed(top.gustMps as number)} around ${s.clock(top.at)}.`)
    else if ((top.gustMps as number) >= GUST_SAY_MPS) out.push(`Gusts to ${s.speed(top.gustMps as number)} around ${s.clock(top.at)}.`)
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

/*
 * SIMPLE-8, 3.1: the Rain tile with a known zero says so ("Dry", "last 6 h"),
 * never "— · the forecast did not say"; with no data it is not drawn.
 */
export function rainTileBig(pastMm: number | null, imperial: boolean): string | null {
  if (pastMm === null) return null
  if (pastMm === 0) return 'Dry'
  return imperial ? `${(pastMm / 25.4).toFixed(2).replace(/^0/, '')}"` : `${pastMm.toFixed(1)} mm`
}

/**
 * SIMPLE-8, 4.3: a local day's precipitation, mm, summed from the hourly
 * series (each value is the hour before its time, as Open-Meteo gives it).
 * Null unless all 24 of the day's hours are in the series (a DST day: its
 * own count). `date` is the venue's YYYY-MM-DD.
 */
export function dayPrecipMm(series: readonly { at: number; mm: number | null }[], date: string, timeZone: string): number | null {
  /* The hours that END in the day: the hour 00:00-01:00 is the value at 01:00, the last the value at 24:00. */
  const inDay = series.filter((x) => localDate(new Date(x.at - 1), timeZone) === date)
  if (inDay.length < 23) return null
  let sum = 0
  for (const x of inDay) {
    if (x.mm === null) return null
    sum += x.mm
  }
  return Math.round(sum * 100) / 100
}

/** An amount said as Apple says it: '0"', '<0.05"', '0.2"', '1.25"'; '0 mm', '<0.5 mm', '4.2 mm'. */
export function precipWords(mm: number | null, imperial: boolean): string | null {
  if (mm === null) return null
  if (mm <= 0) return imperial ? '0"' : '0 mm'
  if (imperial) {
    const inch = mm / 25.4
    return inch < 0.05 ? '<0.05"' : `${String(Math.round(inch * 100) / 100)}"`
  }
  return mm < 0.5 ? '<0.5 mm' : `${String(Math.round(mm * 10) / 10)} mm`
}

/** The gauge's span, hPa: a deep low to a strong high. */
export const GAUGE_LO_HPA = 960
export const GAUGE_HI_HPA = 1050
/** The gauge's sweep, degrees, centred on straight up. */
export const GAUGE_SWEEP_DEG = 240
/** The needle's angle from straight up, degrees (negative: left), clamped to the gauge; null when not known. */
export function gaugeAngle(hpa: number | null): number | null {
  if (hpa === null) return null
  const f = (Math.max(GAUGE_LO_HPA, Math.min(GAUGE_HI_HPA, hpa)) - GAUGE_LO_HPA) / (GAUGE_HI_HPA - GAUGE_LO_HPA)
  return Math.round((f - 0.5) * GAUGE_SWEEP_DEG * 10) / 10
}
/** The trend's arrow: ↑ rising, ↓ falling, → steady. */
export function trendArrow(trend: 'rising' | 'falling' | 'steady' | null): string | null {
  return trend === null ? null : trend === 'rising' ? '↑' : trend === 'falling' ? '↓' : '→'
}

/** A point on a circle round (cx, cy), degrees clockwise from north. */
export function onRing(cx: number, cy: number, r: number, deg: number): { x: number; y: number } {
  const a = (deg * Math.PI) / 180
  return { x: Math.round((cx + r * Math.sin(a)) * 100) / 100, y: Math.round((cy - r * Math.cos(a)) * 100) / 100 }
}
/** The compass ring's ticks: every `step` degrees, the long ones on the quarters; none under the N, E, S, W letters. */
export function compassTicks(step = 5): { deg: number; long: boolean }[] {
  const out: { deg: number; long: boolean }[] = []
  for (let d = 0; d < 360; d += step) if (d % 90 !== 0) out.push({ deg: d, long: d % 30 === 0 })
  return out
}

/** The tiles, in the mockup's order (two columns; Wind across both, as Apple's). SIMPLE-8, 4.3: Precipitation and Pressure. */
export const GLASS_TILES = ['wind', 'feels', 'sunset', 'rain', 'precip', 'uv', 'humidity', 'pressure', 'visibility', 'moon'] as const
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
  precip: 'details',
  uv: 'details',
  humidity: 'details',
  pressure: 'details',
  visibility: 'details',
  moon: 'sky-night',
}
