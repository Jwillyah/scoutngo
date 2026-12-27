/*
 * PICK THE SHOT (PLAN A SHOOT v2, 2, board PS_Pick; patch plan2-12): the
 * moments worth shooting at a spot over the next 7 days, ranked, each with
 * its day, time, direction, a why ("rises ENE over the ocean, 30 min before
 * sunset") and a weather risk word from the forecast already on the phone.
 *
 * ALL CODE. The sun's marks are the Day sheet's (src/core/daySheet.ts
 * lightEdges, through suncalc), last and first light are civil dusk and dawn
 * (src/core/lastLight.ts), the moon's rise and set are the venue's own day
 * (src/core/moonTimes.ts), every bearing is the one conversion (src/core/sun.ts
 * bodyPosition). The model is never asked for any of it.
 *
 * WHAT COUNTS. A full moon (95% lit or more, src/core/fullMoonHeadline.ts)
 * rising within 90 minutes of sunset or setting within 90 of sunrise; every
 * sunset; every sunrise; the evening's golden hour (the sun at +6°, the
 * morning's is the sunrise row). Ranked by that order, then by the weather
 * risk, then sooner first; a day picked on the Day sheet leads.
 */
import { getMoonIllumination, getTimes } from 'suncalc'
import { FLAT_CLOUD, RAIN_WARN, SOFT_CLOUD, WIND_WARN_MPS, lightEdges, shiftDate, type DayWx } from './daySheet.ts'
import { compassPoint } from './field.ts'
import { FULL_MOON_MIN_LIT, FULL_MOON_SUNSET_MIN } from './fullMoonHeadline.ts'
import { civilDawn, civilDusk } from './lastLight.ts'
import { localDate, moonTimesOnLocalDay } from './moonTimes.ts'
import { momentDate, type MomentKind, type PlanMoment } from './shootPlan.ts'
import { bodyPosition } from './sun.ts'
import { formatShortClock, zonedTimeToUtc } from './timezone.ts'

const MIN = 60_000
/** How near the ocean's facing a rise or set must be to be "over the ocean" (src/core/bestSky.ts SUN_FACE_DEG). */
export const OVER_WATER_DEG = 60
/** How many suggestions the page shows. */
export const SUGGEST_COUNT = 4

export interface DayEvents {
  date: string
  sunrise: Date | null
  sunset: Date | null
  /** Evening golden hour begins: the sun at +6°. */
  goldenStarts: Date | null
  firstLight: Date | null
  lastLight: Date | null
  moonrise: Date | null
  moonset: Date | null
}

export function dayEvents(date: string, lat: number, lon: number, timeZone: string): DayEvents {
  const e = lightEdges(date, lat, lon, timeZone)
  const noon = zonedTimeToUtc(date, '12:00', timeZone)
  const moon = noon === null ? null : moonTimesOnLocalDay(noon, lat, lon, timeZone)
  return {
    date,
    sunrise: e.sunrise,
    sunset: e.sunset,
    goldenStarts: e.goldenStarts,
    firstLight: noon === null ? null : civilDawn(noon, lat, lon),
    lastLight: noon === null ? null : civilDusk(noon, lat, lon),
    moonrise: moon?.rise ?? null,
    moonset: moon?.set ?? null,
  }
}

/** "Wed 23" for a yyyy-mm-dd. */
export function shortDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const day = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)))
  return `${day} ${d}`
}

export type RiskTone = 'low' | 'some' | 'high' | 'unknown'
export interface Risk {
  /** One word or two: "Rain", "Overcast", "Clouds", "Windy", "Fair"; a dash where the forecast did not say. */
  word: string
  tone: RiskTone
  /** Said in full, for the screen reader and the "i". */
  spoken: string
}

/** The weather risk at an instant, from the forecast's hour: rain chance, then cloud, then wind. */
export function riskAt(wx: DayWx | null, at: Date): Risk {
  const rain = wx?.('precipitation_probability', at) ?? null
  const cloud = wx?.('cloud_cover', at) ?? null
  const wind = wx?.('wind_speed_10m', at) ?? null
  if (rain === null && cloud === null && wind === null) return { word: '–', tone: 'unknown', spoken: 'The forecast did not say' }
  if (rain !== null && rain >= RAIN_WARN) return { word: 'Rain', tone: 'high', spoken: `Rain chance ${Math.round(rain)}%` }
  if (cloud !== null && cloud >= FLAT_CLOUD) return { word: 'Overcast', tone: 'high', spoken: `Cloud ${Math.round(cloud)}%` }
  if (cloud !== null && cloud >= SOFT_CLOUD) return { word: 'Clouds', tone: 'some', spoken: `Cloud ${Math.round(cloud)}%` }
  if (wind !== null && wind >= WIND_WARN_MPS) return { word: 'Windy', tone: 'some', spoken: 'Wind 15 kt or more' }
  return { word: 'Fair', tone: 'low', spoken: `Cloud ${cloud === null ? 'not said' : `${Math.round(cloud)}%`}, rain chance ${rain === null ? 'not said' : `${Math.round(rain)}%`}` }
}

export interface Suggestion {
  moment: PlanMoment
  title: string
  /** "Wed 23" */
  day: string
  /** "4:22p", the venue's clock */
  time: string
  azimuth: number
  /** "ENE" */
  dir: string
  why: string
  /** % lit, for the moon rows; null for the sun's. */
  litPct: number | null
  risk: Risk
}

export interface SuggestInput {
  now: Date
  lat: number
  lon: number
  timeZone: string
  /** The ocean's facing at the spot, degrees (src/lib/waterNear.ts oceanFacing); null inland or unknown. */
  facing: number | null
  wx: DayWx | null
  /** A day picked on the Day sheet: its moments lead. */
  focusDate?: string | null
  days?: number
}

const KIND_WEIGHT: Record<Exclude<MomentKind, 'custom'>, number> = { 'full-moonrise': 40, 'full-moonset': 36, sunset: 20, sunrise: 16, golden: 12 }
const RISK_WEIGHT: Record<RiskTone, number> = { low: 6, unknown: 0, some: -6, high: -14 }
const TITLE: Record<MomentKind, string> = { 'full-moonrise': 'Full moonrise', 'full-moonset': 'Full moonset', sunset: 'Sunset', sunrise: 'Sunrise', golden: 'Golden hour', custom: 'Your time' }

const apart = (a: number, b: number) => {
  const d = Math.abs((((a - b) % 360) + 360) % 360)
  return d > 180 ? 360 - d : d
}

/** " over the ocean" when the bearing is out over the water, else nothing. */
export function overWater(facing: number | null, azimuth: number): string {
  return facing !== null && apart(facing, azimuth) <= OVER_WATER_DEG ? ' over the ocean' : ''
}

const minutesWords = (a: Date, b: Date, after: string): string => {
  const n = Math.round(Math.abs(a.getTime() - b.getTime()) / MIN)
  return n === 0 ? `at ${after}` : `${n} min ${a.getTime() < b.getTime() ? 'before' : 'after'} ${after}`
}

/** Every moment worth shooting from `now` for `days` days, ranked. */
export function suggestMoments(input: SuggestInput): Suggestion[] {
  const { now, lat, lon, timeZone, facing, wx } = input
  const today = localDate(now, timeZone)
  const clock = (d: Date) => formatShortClock(d, timeZone)
  const out: { s: Suggestion; score: number }[] = []
  for (let i = 0; i < (input.days ?? 7); i += 1) {
    const date = shiftDate(today, i)
    const ev = dayEvents(date, lat, lon, timeZone)
    const add = (kind: Exclude<MomentKind, 'custom'>, at: Date | null, body: 'sun' | 'moon', why: (dir: string, az: number) => string) => {
      if (at === null || at.getTime() <= now.getTime()) return
      const az = bodyPosition(body, at, lat, lon).azimuth
      const dir = compassPoint(az)
      const risk = riskAt(wx, at)
      const lit = body === 'moon' ? Math.round(getMoonIllumination(at).fraction * 1000) / 10 : null
      const focus = input.focusDate != null && input.focusDate === date ? 100 : 0
      out.push({
        s: { moment: { kind, at: at.getTime(), timeZone }, title: TITLE[kind], day: shortDay(date), time: clock(at), azimuth: az, dir, why: why(dir, az), litPct: lit, risk },
        score: focus + KIND_WEIGHT[kind] + RISK_WEIGHT[risk.tone] - i * 0.5,
      })
    }
    const full = (at: Date | null) => at !== null && getMoonIllumination(at).fraction >= FULL_MOON_MIN_LIT
    const near = (a: Date | null, b: Date | null): b is Date => a !== null && b !== null && Math.abs(a.getTime() - b.getTime()) <= FULL_MOON_SUNSET_MIN * MIN
    if (full(ev.moonrise) && near(ev.moonrise, ev.sunset)) {
      const sunset = ev.sunset
      add('full-moonrise', ev.moonrise, 'moon', (dir, az) => `rises ${dir}${overWater(facing, az)}, ${minutesWords(ev.moonrise as Date, sunset, 'sunset')}`)
    }
    if (full(ev.moonset) && near(ev.moonset, ev.sunrise)) {
      const sunrise = ev.sunrise
      add('full-moonset', ev.moonset, 'moon', (dir, az) => `sets ${dir}${overWater(facing, az)}, ${minutesWords(ev.moonset as Date, sunrise, 'sunrise')}`)
    }
    add('sunset', ev.sunset, 'sun', (dir, az) => `sets ${dir}${overWater(facing, az)}${ev.lastLight === null ? '' : `, last light ${clock(ev.lastLight)}`}`)
    add('sunrise', ev.sunrise, 'sun', (dir, az) => `rises ${dir}${overWater(facing, az)}${ev.firstLight === null ? '' : `, first light ${clock(ev.firstLight)}`}`)
    add('golden', ev.goldenStarts, 'sun', (dir) => `low warm sun in the ${dir}${ev.sunset === null || ev.goldenStarts === null ? '' : `, ${minutesWords(ev.goldenStarts, ev.sunset, 'sunset')}`}`)
  }
  return out.sort((a, b) => b.score - a.score || a.s.moment.at - b.s.moment.at).map((x) => x.s)
}

/** A time typed by hand on a day, as a moment; null when the wall time does not exist there. */
export function customMoment(date: string, time: string, timeZone: string): PlanMoment | null {
  const at = zonedTimeToUtc(date, time, timeZone)
  return at === null ? null : { kind: 'custom', at: at.getTime(), timeZone }
}

export type ChipKind = 'when' | 'sun' | 'moon' | 'light'
export interface MomentChip {
  kind: ChipKind
  text: string
  /** The instant the chip is about: every chip of a plan is on the plan's day. */
  at: number
}

/**
 * The plan's chips: the moment itself ("Wed 23 · 4:22p"), then the moon and
 * the sun of that day as the moment calls for them ("Moonrise 4:22p ENE",
 * "Sunset 4:52p WSW", "Last light 5:21p"). All on the moment's day; none at now.
 */
export function momentChips(m: PlanMoment, lat: number, lon: number): MomentChip[] {
  const date = momentDate(m)
  const tz = m.timeZone
  const ev = dayEvents(date, lat, lon, tz)
  const clock = (d: Date) => formatShortClock(d, tz)
  const body = (word: string, kind: 'sun' | 'moon', at: Date | null): MomentChip[] =>
    at === null ? [] : [{ kind, text: `${word} ${clock(at)} ${compassPoint(bodyPosition(kind, at, lat, lon).azimuth)}`, at: at.getTime() }]
  const light = (word: string, at: Date | null): MomentChip[] => (at === null ? [] : [{ kind: 'light', text: `${word} ${clock(at)}`, at: at.getTime() }])
  const when: MomentChip = { kind: 'when', text: `${shortDay(date)} · ${clock(new Date(m.at))}`, at: m.at }
  const evening = (() => {
    const noon = getTimes(new Date(zonedTimeToUtc(date, '12:00', tz)?.getTime() ?? m.at), lat, lon).solarNoon
    return Number.isNaN(noon.getTime()) ? true : m.at >= noon.getTime()
  })()
  switch (m.kind) {
    case 'full-moonrise':
      return [when, ...body('Moonrise', 'moon', ev.moonrise), ...body('Sunset', 'sun', ev.sunset)]
    case 'full-moonset':
      return [when, ...body('Moonset', 'moon', ev.moonset), ...body('Sunrise', 'sun', ev.sunrise)]
    case 'sunrise':
      return [when, ...light('First light', ev.firstLight), ...body('Sunrise', 'sun', ev.sunrise)]
    case 'sunset':
    case 'golden':
      return [when, ...body('Sunset', 'sun', ev.sunset), ...light('Last light', ev.lastLight)]
    case 'custom':
      return evening ? [when, ...body('Sunset', 'sun', ev.sunset), ...light('Last light', ev.lastLight)] : [when, ...light('First light', ev.firstLight), ...body('Sunrise', 'sun', ev.sunrise)]
  }
}
