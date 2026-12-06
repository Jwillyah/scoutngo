import { isUsOnlySourceAvailableAt } from './usOnly.ts'

/*
 * THE NWS HOURLY FORECAST, READ INTO THE HOME'S HOURLY SHAPE (Batch SIMPLE-5,
 * Section 0.5: a fallback source for US weather when Open-Meteo fails).
 *
 * api.weather.gov's /gridpoints/{office}/{x},{y}/forecast/hourly gives one
 * period an hour: temperature (°F or °C, with its unit), windSpeed as words
 * ("10 mph", "5 to 10 mph"), windDirection as a 16-point compass word, and
 * the chance of rain and the dew point as values. Arithmetic only, here: °F to
 * °C, mph to m/s (the upper figure of a range is NOT taken: the lower bound is
 * the steady wind NWS states for the hour; a range's top is closer to a gust,
 * which this forecast does not give, so gusts stay null), a compass word to
 * degrees. What NWS does not say (gusts, cloud by layer, the weather code,
 * wind at 400 ft) stays null: the tiles say "the forecast did not say", never
 * a zero.
 */
export const NWS_NAMES = ['temperature_2m', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'precipitation_probability', 'dew_point_2m'] as const

const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']

/** "NNE" → 22.5; anything else → null. */
export function compassWordToDeg(word: unknown): number | null {
  if (typeof word !== 'string') return null
  const i = POINTS.indexOf(word.trim().toUpperCase())
  return i < 0 ? null : i * 22.5
}

/** "10 mph", "5 to 10 mph", "15 km/h" → the stated (lower) speed in m/s; "Calm"/"0 mph" → 0; else null. */
export function nwsWindMps(words: unknown): number | null {
  if (typeof words !== 'string') return null
  if (/^\s*calm\s*$/i.test(words)) return 0
  const m = /^\s*(\d+(?:\.\d+)?)(?:\s*to\s*\d+(?:\.\d+)?)?\s*(mph|km\/h|kt|kn)\s*$/i.exec(words)
  if (m === null) return null
  const v = Number(m[1])
  const unit = m[2].toLowerCase()
  return unit === 'mph' ? v * 0.44704 : unit === 'km/h' ? v / 3.6 : v * 0.514444
}

const tempC = (v: unknown, unit: unknown): number | null => {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null
  return unit === 'C' ? v : ((v - 32) * 5) / 9
}
/** A value object { unitCode, value } in °C (wmoUnit:degC) or °F. */
const qtyC = (q: unknown): number | null => {
  const o = q as { value?: unknown; unitCode?: unknown } | null
  if (o === null || typeof o !== 'object' || typeof o.value !== 'number') return null
  return typeof o.unitCode === 'string' && /degF/.test(o.unitCode) ? ((o.value - 32) * 5) / 9 : o.value
}
const pct = (q: unknown): number | null => {
  const o = q as { value?: unknown } | null
  return o !== null && typeof o === 'object' && typeof o.value === 'number' ? o.value : null
}

/** The hourly periods as { times, values } (src/lib/tideSheetData.ts Hourly), every NWS_NAMES series filled or null; null when there are no periods. */
export function parseNwsHourly(payload: unknown): { times: number[]; values: Record<string, (number | null)[]> } | null {
  const periods = (payload as { properties?: { periods?: unknown } } | null)?.properties?.periods
  if (!Array.isArray(periods) || periods.length === 0) return null
  const times: number[] = []
  const values: Record<string, (number | null)[]> = Object.fromEntries(NWS_NAMES.map((n) => [n, [] as (number | null)[]]))
  for (const p of periods as Record<string, unknown>[]) {
    const start = typeof p.startTime === 'string' ? Date.parse(p.startTime) : NaN
    if (!Number.isFinite(start)) continue
    /* The hour's middle is the Open-Meteo hour's stamp convention (on the hour): periods start on the hour. */
    times.push(start)
    values.temperature_2m.push(tempC(p.temperature, p.temperatureUnit))
    const mps = nwsWindMps(p.windSpeed)
    values.wind_speed_10m.push(mps)
    /* Calm has no direction (src/lib/windNow.ts calmDirection). */
    values.wind_direction_10m.push(mps === 0 ? null : compassWordToDeg(p.windDirection))
    values.wind_gusts_10m.push(null)
    values.precipitation_probability.push(pct(p.probabilityOfPrecipitation))
    values.dew_point_2m.push(qtyC(p.dewpoint))
  }
  return times.length === 0 ? null : { times, values }
}

/** Where the NWS forecasts: the one US outline (src/core/usOnly.ts), never a second one; outside it, it is not asked. */
export function nwsCovers(lat: number, lon: number): boolean {
  return isUsOnlySourceAvailableAt('nws', lat, lon)
}
