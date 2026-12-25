/*
 * THE MODEL TIDE (SIMPLE-8d-1e 4; Jwilly, 20 Dec): only where no NOAA tide
 * station is within MODEL_TIDE_KM of the spot, the turns come from Open-Meteo
 * Marine's sea_level_height_msl (asked through this app's forecast function,
 * src/lib/tideSheetData.ts fetchModelTide), and every screen that shows them
 * says MODEL_TIDE_LABEL. A station within MODEL_TIDE_KM is always NOAA's,
 * never the model, whatever the model says.
 *
 * The turns are worked out here from the hourly series (a three-point
 * parabola through each hourly peak or trough), not asked for. The heights
 * are the model's metres above mean sea level, in feet: not NOAA's MLLW
 * datum, so they are drawn as a shape and never written as a depth.
 */
import type { LatLon } from './geo.ts'
import { nearestStations, type TideExtreme, type TideStation } from './tide.ts'

export const MODEL_TIDE_KM = 50
/**
 * OFF (SIMPLE-8d-2, 0.2; Jwilly, 21 Dec): the model tide is not asked for and
 * not shown. Past MODEL_TIDE_KM the spot has no tide station nearby, and says
 * so (src/lib/useTide.ts tideNoneWords). Kept, not deleted: true asks again.
 */
export const MODEL_TIDE_ON: boolean = false
/** TIDES-1 2: the model is EOT20 summed on the phone (src/lib/eot20Tide.ts); the label every screen shows with its turns, never a station's name. */
export const MODEL_TIDE_LABEL = 'Model tide · EOT20 · ±15 min'
/** The home tile's line: the label without the error, which the Tide page says. */
export const MODEL_TIDE_SHORT = 'Model tide · EOT20'
export const MODEL_TIDE_NAME = 'sea_level_height_msl'
const FT_PER_M = 3.28084
/** Two turns closer than this are a wiggle in the model, not a high and a low. */
export const MODEL_TURN_GAP_MS = 4 * 3_600_000

/** True only when no NOAA station is within MODEL_TIDE_KM (none listed, or the nearest further). */
export function modelTideWanted(nearestStationKm: number | null): boolean {
  return nearestStationKm === null || !Number.isFinite(nearestStationKm) || nearestStationKm > MODEL_TIDE_KM
}

/** The highs and lows of an hourly sea level (metres above MSL): each hourly peak or trough, its time and height from a parabola through it and its neighbours. */
export function modelTideTurns(times: readonly number[], metres: readonly (number | null)[]): TideExtreme[] {
  const out: TideExtreme[] = []
  for (let i = 1; i + 1 < times.length && i + 1 < metres.length; i += 1) {
    const a = metres[i - 1]
    const b = metres[i]
    const c = metres[i + 1]
    if (a === null || b === null || c === null || !Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c)) continue
    const high = b > a && b >= c
    const low = b < a && b <= c
    if (!high && !low) continue
    const curve = a - 2 * b + c
    const step = times[i + 1] - times[i]
    const shift = curve === 0 ? 0 : Math.max(-0.5, Math.min(0.5, (a - c) / (2 * curve)))
    const peak = b - ((a - c) * shift) / 4
    const turn: TideExtreme = { at: new Date(times[i] + shift * step), feet: Math.round(peak * FT_PER_M * 100) / 100, kind: high ? 'high' : 'low' }
    /* A wiggle is not a tide: a turn within MODEL_TURN_GAP_MS of the last takes that one with it (a semidiurnal turn is about 6 h from the next). */
    const last = out[out.length - 1]
    if (last !== undefined && turn.at.getTime() - last.at.getTime() < MODEL_TURN_GAP_MS) out.pop()
    else out.push(turn)
  }
  return out
}

/** How far the nearest NOAA station is from the spot itself, km; null when NOAA listed none. */
export function nearestStationKm(spot: LatLon, stations: readonly TideStation[]): number | null {
  return nearestStations(spot, [...stations], 1)[0]?.distanceKm ?? null
}

/** The Tide page's line where the turns are the model's: why, the label, and the next turn when there is one. Never a height (the model's datum is not NOAA's). */
export function modelTideWords(extremes: readonly TideExtreme[], now: Date, clock: (at: Date) => string): string {
  const next = extremes.find((x) => x.at.getTime() > now.getTime()) ?? null
  return `No NOAA tide station within ${MODEL_TIDE_KM} km. ${MODEL_TIDE_LABEL}${next === null ? '.' : `, next ${next.kind} ${clock(next.at)}.`}`
}
