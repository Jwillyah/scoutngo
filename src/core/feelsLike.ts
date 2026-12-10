/*
 * FEELS LIKE, BY THE NATIONAL WEATHER SERVICE'S RULES (SIMPLE-8b, 1.7). 9 Dec
 * at 12:09 PM in Virginia Beach the Weather page said "Feels like 46°" at 51°
 * air with a 5 kt wind; Apple said 52°. Ours was Open-Meteo's
 * apparent_temperature (Steadman's formula, which runs cold in any breeze),
 * moved by the station's miss (src/core/tempNow.ts feelsNow). A US user
 * expects the NWS's number, and the NWS says 51° there: no wind chill above
 * 50 °F.
 *
 * Now, computed here from the temperature, wind and humidity the screen shows:
 *
 *   wind chill   only at or below 50 °F with a wind of at least 3 mph (the
 *                NWS 2001 formula, wind at 10 m in mph)
 *   heat index   only at or above 80 °F (the NWS procedure: the simple
 *                formula, then Rothfusz's regression with its two
 *                adjustments when that averages 80 °F or more)
 *   otherwise    the air temperature itself
 *
 * Arithmetic only, never asked of anyone.
 */

/** Wind chill only at or below this (°F) ... */
export const WIND_CHILL_MAX_F = 50
/** ... and with at least this wind (mph). */
export const WIND_CHILL_MIN_MPH = 3
/** Heat index only at or above this (°F). */
export const HEAT_INDEX_MIN_F = 80

const MPS_TO_MPH = 2.2369362920544
const cToF = (c: number) => (c * 9) / 5 + 32
const fToC = (f: number) => ((f - 32) * 5) / 9

/** The NWS 2001 wind chill, °F, from °F and mph. Null outside where the NWS uses it. */
export function windChillF(tF: number, mph: number): number | null {
  if (tF > WIND_CHILL_MAX_F || mph < WIND_CHILL_MIN_MPH) return null
  const v = mph ** 0.16
  return 35.74 + 0.6215 * tF - 35.75 * v + 0.4275 * tF * v
}

/** The NWS heat index, °F, from °F and relative humidity (%). Null below HEAT_INDEX_MIN_F. */
export function heatIndexF(tF: number, rh: number): number | null {
  if (tF < HEAT_INDEX_MIN_F) return null
  const simple = 0.5 * (tF + 61 + (tF - 68) * 1.2 + rh * 0.094)
  if ((simple + tF) / 2 < 80) return simple
  let hi =
    -42.379 +
    2.04901523 * tF +
    10.14333127 * rh -
    0.22475541 * tF * rh -
    0.00683783 * tF * tF -
    0.05481717 * rh * rh +
    0.00122874 * tF * tF * rh +
    0.00085282 * tF * rh * rh -
    0.00000199 * tF * tF * rh * rh
  if (rh < 13 && tF <= 112) hi -= ((13 - rh) / 4) * Math.sqrt((17 - Math.abs(tF - 95)) / 17)
  if (rh > 85 && tF <= 87) hi += ((rh - 85) / 10) * ((87 - tF) / 5)
  return hi
}

export interface FeelsLike {
  c: number
  /** Which rule said it: wind chill, heat index, or the air itself. */
  by: 'wind chill' | 'heat index' | 'air'
}

/**
 * Feels like now, °C, from the air (°C), the wind (m/s, at 10 m) and the
 * relative humidity (%). Null without the air. A wind not known is no wind
 * chill; a humidity not known above 80 °F is no heat index (the air, never a
 * guess at the damp).
 */
export function feelsLike(tempC: number | null, windMps: number | null, rh: number | null): FeelsLike | null {
  if (tempC === null || !Number.isFinite(tempC)) return null
  const tF = cToF(tempC)
  const chill = windMps === null || !Number.isFinite(windMps) ? null : windChillF(tF, windMps * MPS_TO_MPH)
  if (chill !== null) return { c: fToC(chill), by: 'wind chill' }
  const heat = rh === null || !Number.isFinite(rh) ? null : heatIndexF(tF, rh)
  if (heat !== null) return { c: fToC(heat), by: 'heat index' }
  return { c: tempC, by: 'air' }
}
