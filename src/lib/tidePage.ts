import type { LatLon } from '../core/geo.ts'
import { glassMornings, type Morning } from '../core/glassMornings.ts'
import { localDate } from '../core/moonTimes.ts'
import { tideWeek } from '../core/moonTides.ts'
import { saneTide } from '../core/sanity.ts'
import { sunriseOn } from '../core/sunrise.ts'
import { directionAt, levelAt, type TideDirection, type TideExtreme } from '../core/tide.ts'
import { stationLabel, waterOf } from '../core/tideWater.ts'
import { dayRangeFeet, moonLitPercent, nextTurns, springOrNeap, tideHeight, typicalRangeFeet, untilWords } from '../core/tideWindow.ts'
import { nightSpans } from '../core/tideCurve.ts'
import { lightWords } from '../core/tideDay.ts'
import type { WaterState } from './waterTemp.ts'
import { formatTemperature } from './units.ts'
import { formatClock, formatShortClock } from '../core/timezone.ts'
import { hourlyAt } from './tideSheetData.ts'
import type { TideInfo } from './useTide.ts'
import type { TideSheetData } from './useTideSheet.ts'
import type { Units } from './units.ts'
import type { TapInRow } from '../components/TapInPage.tsx'

/*
 * THE TIDE PAGE'S WORDS, as the tap-in skeleton wants them (Batch SIMPLE-2,
 * Section 1; board Page_Tide). Every value is the station's own table or an
 * existing function over it; a dash where nothing was said. Nothing here is
 * asked of a model.
 */

/** Mirror mornings are looked for this far ahead; NOAA's month reaches it, the wind forecast stops sooner. */
export const MIRROR_DAYS = 30
/** The curve shows this long before now and after it: Addendum 3, D3's rolling window, so now is never at the edge. */
export const WINDOW_BEFORE_H = 6
export const WINDOW_AFTER_H = 18

/** The mirror mornings (src/core/glassMornings.ts) from the month's lows and the wind forecast: the Tide page's list and its row read one list. */
export function mirrorMornings(i: { today: string; data: TideSheetData; venue: LatLon; timeZone: string }): Morning[] {
  const facing = i.data.facing.value !== null && i.data.facing.value !== 'inland' ? i.data.facing.value.facing : null
  const days = Array.from({ length: MIRROR_DAYS }, (_, k) => {
    const d = new Date(Date.parse(`${i.today}T12:00:00Z`) + k * 86_400_000).toISOString().slice(0, 10)
    return { date: d, sunrise: sunriseOn(d, i.venue.lat, i.venue.lon, i.timeZone) }
  })
  const lows = (i.data.month.value ?? []).filter((e) => e.kind === 'low').map((e) => e.at)
  const wind = i.data.wind.value
  const windAt = (t: Date) => {
    if (wind === null) return null
    const s = hourlyAt(wind, 'wind_speed_10m', t)
    const f = hourlyAt(wind, 'wind_direction_10m', t)
    return s === null || f === null ? null : { speedMps: s, fromDeg: f }
  }
  return glassMornings(days, lows, windAt, facing)
}

const DIRECTION_WORD: Record<TideDirection, string> = { rising: 'Rising', falling: 'Falling', slack: 'Turning' }
/** "Sat Dec 12": the mirror morning's full date, so a Saturday a week out never reads as this one. */
export const fullDay = (date: string) => new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`)).replace(',', '')
/**
 * SIMPLE-7b, item 4: ONE FORMAT for a mirror morning, everywhere it is said:
 * "Sat Dec 12 · low 6:23 AM" (never "Sat, Sun +1"). `day` and `low` are its
 * two halves, for a row that sets the date in bold; joined with " · " they
 * are `words`.
 */
export function mirrorWords(m: Pick<Morning, 'date' | 'low'>, timeZone: string): { day: string; low: string; words: string } {
  const day = fullDay(m.date)
  const low = `low ${m.low === null ? '—' : formatClock(m.low, timeZone)}`
  return { day, low, words: `${day} · ${low}` }
}

export interface TidePageModel {
  eyebrow: string
  /** "Falling · 1.5 ft": which way the water is going and how high it is now. */
  value: string
  shared: { key: string; value: string } | null
  /** "Low 0.0 ft at 2:31 AM · in 5 h 47 min": the next turn and how long until it. */
  sub: string
  /** SIMPLE-8, 4.10: the Now line's second half: "Low 0.2 ft at 2:22 PM, in full light" (the next turn and the light it comes in). */
  line: string
  /** The same line for a finger on the curve at `at`: "1.6 ft at 7:10 PM". */
  subAt: (at: Date) => string
  next: TideExtreme | null
  following: TideExtreme | null
  window: { from: Date; to: Date }
  /** Every high and low in the window, each with its time and height. */
  marks: { at: Date; kind: 'high' | 'low'; label: string }[]
  nights: { from: Date; to: Date }[]
  rows: TapInRow[]
}

/**
 * THE ONE TIDE PAGE (SIMPLE-5 addendum 3, D3: "merge, don't add"). The home's
 * Tide tile and the Surf · Tide · Wind · Buoys tabs open this one page, from
 * the one tide (useTide: the station the home, the map and the page share).
 *
 *   headline  "Falling · 1.5 ft", then "Low 0.0 ft at 2:31 AM · in 5 h 47 min"
 *   chart     6 h back to 18 h ahead, every high and low with its time and
 *             height, night shaded, four time ticks
 *   rows      Next low · Next high · Range (+ moon %) · Mirror morning with its
 *             full date · Station, and Water only when a station measured it
 */
export function tidePageModel(i: { now: Date; tide: Extract<TideInfo, { status: 'ok' }>; data: TideSheetData; venue: LatLon; timeZone: string; units: Units; water?: WaterState | null }): TidePageModel {
  const { now, tide, data, venue, timeZone, units } = i
  const { extremes, curve } = tide.predictions
  const all = [...extremes, ...(data.month.value ?? [])]
  const turns = nextTurns(all, now)
  const ahead = [...all].filter((e) => e.at.getTime() > now.getTime()).sort((a, b) => a.at.getTime() - b.at.getTime())
  const next = turns.next
  const following = ahead.find((e) => next !== null && e.at.getTime() > next.at.getTime()) ?? null
  const today = localDate(now, timeZone)
  const range = dayRangeFeet(extremes, today, timeZone)
  const week = tideWeek(now)
  const typical = typicalRangeFeet(all, timeZone)
  const kind = springOrNeap(week?.kind ?? null, range, typical)
  const word = (e: TideExtreme) => (e.kind === 'high' ? 'High' : 'Low')
  const mornings = mirrorMornings({ today, data, venue, timeZone }).filter((m) => (m.mark === 'glass' || m.mark === 'surf-glass') && m.sunrise !== null && m.sunrise.getTime() > now.getTime() - 3_600_000)
  const mirror = mornings[0] ?? null
  const loadingMirror = data.month.status === 'loading' || data.wind.status === 'loading'
  const direction = directionAt(extremes, now)
  const lo = Math.min(...extremes.map((e) => e.feet))
  const hi = Math.max(...extremes.map((e) => e.feet))
  /* Sanity (Batch QA, Section 4): a level outside the station's own lows and highs is a dash (src/core/sanity.ts). */
  const levelNow = (at: Date) => {
    const f = levelAt(curve, at)
    return f === null || extremes.length === 0 ? f : saneTide(f, lo, hi)
  }
  const feetNow = levelNow(now)
  const until = next === null ? null : untilWords(now, next.at)
  const turnRow = (label: string, e: TideExtreme | null): TapInRow => ({ label, value: e === null ? '—' : formatClock(e.at, timeZone), detail: e === null ? 'not in NOAA’s table yet' : tideHeight(e.feet, units.distance) })
  const water = i.water ?? null
  /* Water only when a station measured it (NOAA, a buoy, USGS); the model's sea temperature, or nothing, is no row, never an empty dash. */
  const measuredWater = water !== null && water.status === 'ok' && water.reading.site.kind !== 'model' ? water.reading : null
  const rows: TapInRow[] = [
    turnRow('Next low', turns.low),
    turnRow('Next high', turns.high),
    { label: 'Range', value: tideHeight(range, units.distance), detail: `moon ${moonLitPercent(now)}%${kind === null ? '' : ` · ${kind} tides`}` },
    mirror === null
      ? { label: 'Mirror morning', value: '—', detail: loadingMirror ? 'reading the month…' : 'none forecast' }
      : { label: 'Mirror morning', value: mirrorWords(mirror, timeZone).day, detail: `· ${mirrorWords(mirror, timeZone).low}` },
    /* SIMPLE-7b, item 4: the station on the spot's water (src/core/tideWater.ts), and which water it is ("Sewells Point · NOAA · harbor"). */
    { label: 'Station', value: stationLabel(tide.station), detail: waterOf(tide.station) === null ? 'NOAA' : `NOAA · ${waterOf(tide.station)?.water}` },
    ...(measuredWater === null ? [] : [{ label: 'Water', value: formatTemperature(measuredWater.c, units.temperature), detail: measuredWater.site.name }]),
  ]
  const from = new Date(now.getTime() - WINDOW_BEFORE_H * 3_600_000)
  const to = new Date(now.getTime() + WINDOW_AFTER_H * 3_600_000)
  const inWindow = [...new Map(all.map((e) => [e.at.getTime(), e])).values()].filter((e) => e.at.getTime() >= from.getTime() && e.at.getTime() <= to.getTime()).sort((a, b) => a.at.getTime() - b.at.getTime())
  return {
    eyebrow: 'Now',
    value: feetNow === null ? DIRECTION_WORD[direction] : `${DIRECTION_WORD[direction]} · ${tideHeight(feetNow, units.distance)}`,
    shared: next === null ? null : { key: 'tide', value: `${next.kind} ${formatClock(next.at, timeZone)}`.toLowerCase() },
    sub: next === null ? 'next turn not in NOAA’s table yet' : `${word(next)} ${tideHeight(next.feet, units.distance)} at ${formatClock(next.at, timeZone)}${until === null ? '' : ` · in ${until}`}`,
    line: next === null ? 'next turn not in NOAA’s table yet' : `${word(next)} ${tideHeight(next.feet, units.distance)} at ${formatClock(next.at, timeZone)}, ${lightWords(next.at, venue.lat, venue.lon)}`,
    subAt: (at: Date) => `${tideHeight(levelNow(at), units.distance)} at ${formatClock(at, timeZone)}`,
    next,
    following,
    window: { from, to },
    marks: inWindow.map((e) => ({ at: e.at, kind: e.kind, label: `${formatShortClock(e.at, timeZone)} · ${tideHeight(e.feet, units.distance)}` })),
    nights: nightSpans(from, to, venue.lat, venue.lon),
    rows,
  }
}
