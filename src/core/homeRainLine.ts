/*
 * THE WEATHER TILE'S ONE RAIN LINE (Batch SIMPLE-5, addendum B5). Pure.
 *
 * "Raining · stops ~7:15 PM", "Rain starts ~6:40 PM", "Dry next 6 h": said
 * from the rain nowcast the home already reads (src/core/rainNow.ts rainNow:
 * the stations, the radar, the next 2 hours in 15 minutes), and, only for the
 * dry case's reach past those two hours, the forecast's own hourly rain.
 * Times are written by formatClock, with the nowcast's "~".
 *
 * Never "clear", never "safe". "Dry" is said only for hours the forecast gave
 * an answer for, every one of them: a missing hour, a missing nowcast or a
 * nowcast that read nothing says nothing (null), never "Dry". Showers nearby
 * and "unknown" say nothing here either (the line under the temperature is
 * the sky's words then).
 */
import { formatClock } from './timezone.ts'
import { rainWord } from './rainIntensity.ts'
import type { Intensity } from './rainNow.ts'

const MIN = 60_000
const HOUR = 3_600_000
/** How far the dry claim reaches when the hourly forecast covers it. */
export const DRY_HOURS = 6
/** The nowcast's own reach: 8 quarter hours. */
export const NOWCAST_MS = 2 * HOUR
/** Open-Meteo's resolution: 0.1 mm in the hour is wet. */
export const WET_HOUR_MM = 0.1

export interface RainLineIn {
  state: string
  startsAt: number | null
  /** Present on a part kept before SIMPLE-5: absent reads as not known. */
  endsAt?: number | null
  endsBy?: boolean
  /** SIMPLE-8d-2i, 9: how hard it rains now (src/core/rainNow.ts, radar first); absent or null: "Raining". */
  intensity?: Intensity | null
  /** SIMPLE-8d-2i, 9: heavier rain due at the spot, ms; absent or null: none said. */
  heavierAt?: number | null
  /** The nowcast's quarter hours (from, mm); null mm: the forecast said nothing. */
  bars: readonly { from: number; mm: number | null }[]
}

/** The forecast's hourly rain: `at` is the END of the hour it sums (Open-Meteo's hourly time), mm null where not said. */
export interface RainHour {
  at: number
  mm: number | null
  /** SIMPLE-8d-2i, 5: the forecast's chance of rain for the hour, 0 to 1; absent or null where not said. */
  chance?: number | null
}

/*
 * ONE RAIN STORY (SIMPLE-8d-2i, 5). 24 Dec 8:18 AM: "Raining · stops by
 * ~8:45 AM" while the hourly row under it said 38% to 69% for 9a to 1p, and
 * it rained again by noon. When the nowcast ends the rain but the forecast's
 * chance comes back to likely (RAIN_AGAIN, the summary's RAIN_LIKELY) within
 * RAIN_AGAIN_MS of that end, both are said: "Rain easing ~8:45 AM, more
 * likely after 10 AM". The hour is the forecast's own; nothing is invented.
 */
export const RAIN_AGAIN = 0.5
export const RAIN_AGAIN_MS = 4 * HOUR

export type RainLineKind = 'raining' | 'starting' | 'dry'

export interface RainLine {
  kind: RainLineKind
  text: string
}

/**
 * SIMPLE-8d-1d 4 (found 14 Dec, 15): the rain card said "Rain in 51 min ·
 * from 10:15 AM" and the weather tile under it "Rain starts ~10:15 AM". Said
 * once: while the home's rain card is up, the tile leaves its "starts" line to
 * the card (raining now and dry are the tile's alone, never a card's).
 */
export function rainLineOnTile(line: RainLine | null, rainCardShown: boolean): RainLine | null {
  return line !== null && line.kind === 'starting' && rainCardShown ? null : line
}

export function rainLine(r: RainLineIn | null, hours: readonly RainHour[] | null | undefined, now: Date, timeZone: string): RainLine | null {
  if (r === null) return null
  const t = now.getTime()
  const clock = (ms: number) => formatClock(new Date(ms), timeZone)

  if (r.state === 'raining') {
    const ends = r.endsAt ?? null
    /* SIMPLE-8d-2i, 9: the intensity in the one word every screen says (src/core/rainIntensity.ts rainWord), and heavier rain coming. */
    const head = r.intensity == null ? 'Raining' : `${rainWord(r.intensity)} now`
    const more = r.heavierAt == null || r.heavierAt <= t ? '' : ` · Heavier rain arriving ~${clock(r.heavierAt)}`
    if (ends === null || ends <= t) return { kind: 'raining', text: `${head}${more}` }
    /* SIMPLE-8d-2i, 5: one rain story. The nowcast ends the rain, but an hour within RAIN_AGAIN_MS of that end is likely again: both are said. */
    const again = [...(hours ?? [])]
      .filter((h) => h.chance != null && Number.isFinite(h.chance) && h.at - HOUR >= ends - 15 * MIN && h.at - HOUR <= ends + RAIN_AGAIN_MS)
      .sort((a, b) => a.at - b.at)
      .find((h) => (h.chance as number) >= RAIN_AGAIN)
    if (again !== undefined) return { kind: 'raining', text: `${r.intensity == null ? 'Rain' : rainWord(r.intensity)} easing ~${clock(ends)}, more likely after ${clock(again.at - HOUR).replace(/:00 /, ' ')}${more}` }
    return { kind: 'raining', text: `${head} · stops ${r.endsBy === true ? 'by ' : ''}~${clock(ends)}${more}` }
  }
  if (r.state === 'starting') {
    if (r.startsAt === null || r.startsAt < t - 5 * MIN) return null
    return { kind: 'starting', text: `Rain starts ~${clock(r.startsAt)}` }
  }
  if (r.state !== 'dry') return null

  /* Dry: the nowcast's two hours, when it read all eight quarters; then the hourly forecast out to six hours. */
  const quarters = r.bars.filter((b) => b.from + 15 * MIN > t)
  const nowcastKnown = quarters.length >= NOWCAST_MS / (15 * MIN) && quarters.every((b) => b.mm !== null)
  const from = nowcastKnown ? t + NOWCAST_MS : t
  const to = t + DRY_HOURS * HOUR
  const ahead = [...(hours ?? [])].filter((h) => h.at > from && h.at - HOUR < to).sort((a, b) => a.at - b.at)
  const hourlyKnown = ahead.length > 0 && ahead.every((h) => h.mm !== null) && ahead[0].at - HOUR <= from && ahead[ahead.length - 1].at >= to
  if (hourlyKnown) {
    const wet = ahead.find((h) => (h.mm as number) >= WET_HOUR_MM)
    if (wet !== undefined) return { kind: 'starting', text: `Rain starts ~${clock(Math.max(wet.at - HOUR, from))}` }
    return { kind: 'dry', text: `Dry next ${DRY_HOURS} h` }
  }
  /* No hourly answer: only what the nowcast read, and it says how far. */
  return nowcastKnown ? { kind: 'dry', text: 'Dry next 2 h' } : null
}
