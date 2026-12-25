/*
 * HOW HARD IT IS RAINING, ONE ANSWER (SIMPLE-8d-2i, 9; 24 Dec 12:49 PM at
 * Virginia Beach: Home said "Raining" over "Now 47%", the Rain map "Light
 * rain · 0.04 in/h", and at 1:07 it was raining hard at the beach). The
 * intensity now is read in this order of trust:
 *
 *   radar    the composite the app already reads (Iowa State's NEXRAD N0Q
 *            mosaic, src/lib/stormData.ts) at the spot, by Marshall-Palmer
 *            (src/core/rainNow.ts dbzIntensity)
 *   model    the forecast's rate for this quarter hour (Open-Meteo
 *            minutely_15, mm in 15 minutes times 4), by the AMS bands
 *            (src/core/rainNow.ts mmhIntensity)
 *   station  a nearby METAR's "-" or "+" (the airport is often inland)
 *
 * and said in one set of words on Home, the Weather page and the map's
 * tooltip (rainWord). Arithmetic and words only.
 */
import type { Intensity } from './rainNow.ts'

const RANK: Record<Intensity, number> = { light: 0, moderate: 1, heavy: 2 }

/** The one word for each intensity, on every screen. */
export function rainWord(i: Intensity): 'Light rain' | 'Moderate rain' | 'Heavy rain' {
  return i === 'light' ? 'Light rain' : i === 'moderate' ? 'Moderate rain' : 'Heavy rain'
}

/** Radar first, the model second, a station's report last; null when none says. */
export function intensityNow(radar: Intensity | null, model: Intensity | null, station: Intensity | null): { intensity: Intensity; from: 'radar' | 'model' | 'station' } | null {
  if (radar !== null) return { intensity: radar, from: 'radar' }
  if (model !== null) return { intensity: model, from: 'model' }
  if (station !== null) return { intensity: station, from: 'station' }
  return null
}

/** How far up the rain's motion the radar is read for heavier rain coming, km. */
export const HEAVIER_KM = 30

/** Whether `a` is heavier than `b` (null `b`: the model says no rain, so any rain is heavier). */
export function heavier(a: Intensity, b: Intensity | null): boolean {
  return b === null ? true : RANK[a] > RANK[b]
}
