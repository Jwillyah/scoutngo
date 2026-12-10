/*
 * UV FROM THE OFFICIAL SOURCE (SIMPLE-8b, 1.7 + 1.8). 9 Dec at 12:09 PM in
 * Virginia Beach the UV tile said 3, "moderate till 1 PM"; Apple said 2 Low,
 * peak 2 at noon, low all day. December at 36.8°N under thick cloud is a 2
 * day. We read Open-Meteo's cloud-adjusted uv_index (not
 * uv_index_clear_sky: src/lib/tideSheetData.ts WEATHER_EXTRA_NAMES), one
 * model (best_match), rounded per hour; there was no second model to take a
 * median of.
 *
 * Now, for a US spot, the National Weather Service's UV forecast for the
 * spot's ZIP code, as the EPA publishes it (Envirofacts getEnvirofactsUVHOURLY
 * and getEnvirofactsUVDAILY; the NWS model: ozone, cloud, aerosols, height),
 * through this app's /api/uv. Elsewhere, or with no ZIP, Open-Meteo's
 * cloud-adjusted uv_index, said as an estimate. The tile says the band now,
 * the day's peak and its hour, and whose it is:
 *
 *   "Low · peak 2 at noon · NWS"
 *   "Low · peak 2 at noon · estimate"
 *
 * Parsing and arithmetic only; the fetching is src/lib/uvHere.ts and
 * api/uv.ts.
 */
import { zonedTimeToUtc } from './timezone.ts'
import { localDate } from './moonTimes.ts'
import { uvBand } from './weatherTiles.ts'

/** One hour of the EPA's hourly UV forecast, in the ZIP's own clock: "2026-12-10", 12, 2. */
export interface EpaUvHour {
  date: string
  hour: number
  uv: number
}

/** The EPA's daily UV forecast for a ZIP: the index at solar noon, and whether a UV alert is out. */
export interface EpaUvDay {
  date: string
  index: number
  alert: boolean
}

/** What /api/uv answers: the ZIP's hours and its day, either possibly missing. */
export interface EpaUv {
  zip: string
  hours: EpaUvHour[]
  day: EpaUvDay | null
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Dec/10/2026" → "2026-12-10"; null when not that shape. */
export function epaDate(s: string): string | null {
  const m = /^([A-Z][a-z]{2})\/(\d{1,2})\/(\d{4})$/.exec(s.trim())
  const month = m === null ? -1 : MONTHS.indexOf(m[1])
  if (m === null || month < 0) return null
  return `${m[3]}-${String(month + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`
}

/** "Dec/10/2026 07 AM" → { date: "2026-12-10", hour: 7 }; null when not that shape. */
export function epaDateTime(s: string): { date: string; hour: number } | null {
  const m = /^(\S+)\s+(\d{1,2})\s*(AM|PM)$/i.exec(s.trim())
  const date = m === null ? null : epaDate(m[1])
  if (m === null || date === null) return null
  const h = Number(m[2])
  if (h < 1 || h > 12) return null
  const pm = m[3].toUpperCase() === 'PM'
  return { date, hour: (h % 12) + (pm ? 12 : 0) }
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : Number.NaN
  return Number.isFinite(n) && n >= 0 && n < 30 ? n : null
}

/** The EPA's hourly rows (getEnvirofactsUVHOURLY/ZIP/{zip}/JSON) as hours; a row without a time or a value is left out. */
export function parseEpaHourly(rows: unknown): EpaUvHour[] {
  if (!Array.isArray(rows)) return []
  return rows.flatMap((r) => {
    const row = r as { DATE_TIME?: unknown; UV_VALUE?: unknown }
    const when = typeof row.DATE_TIME === 'string' ? epaDateTime(row.DATE_TIME) : null
    const uv = num(row.UV_VALUE)
    return when === null || uv === null ? [] : [{ ...when, uv }]
  })
}

/** The EPA's daily row (getEnvirofactsUVDAILY/ZIP/{zip}/JSON); null without a date and an index. */
export function parseEpaDaily(rows: unknown): EpaUvDay | null {
  const row = (Array.isArray(rows) ? rows[0] : null) as { DATE?: unknown; UV_INDEX?: unknown; UV_ALERT?: unknown } | null
  if (row === null || typeof row !== 'object') return null
  const date = typeof row.DATE === 'string' ? epaDate(row.DATE) : null
  const index = num(row.UV_INDEX)
  if (date === null || index === null) return null
  return { date, index, alert: String(row.UV_ALERT ?? '0').trim() === '1' }
}

/** A ZIP for the EPA: five digits, from a postcode such as "23451" or "23451-1234"; null otherwise. */
export function zipOf(postcode: unknown): string | null {
  const m = typeof postcode === 'string' ? /^\s*(\d{5})(?:-\d{4})?\s*$/.exec(postcode) : null
  return m === null ? null : m[1]
}

/** The ZIP in a Nominatim reverse answer, only for a place in the US; null otherwise. */
export function usZipFromReverse(payload: unknown): string | null {
  const address = (payload as { address?: { postcode?: unknown; country_code?: unknown } } | null)?.address
  if (address === undefined || address === null || String(address.country_code ?? '').toLowerCase() !== 'us') return null
  return zipOf(address.postcode)
}

export interface UvToday {
  /** The index now, rounded; null when not said. */
  now: number | null
  /** The day's highest, rounded, and the hour it comes (null when the day is not known). */
  peak: number | null
  peakAt: Date | null
  /** Whose: the National Weather Service's forecast for the ZIP, or Open-Meteo's estimate. */
  source: 'NWS' | 'estimate'
  /** The EPA's UV alert is out for the ZIP today. */
  alert: boolean
}

/** The hour of a run of equal highest values to name: the middle of the run ("peak 1 at noon" for 11 AM to 2 PM). */
function peakOf(hours: readonly { at: Date; uv: number }[]): { peak: number; at: Date } | null {
  if (hours.length === 0) return null
  const peak = Math.max(...hours.map((h) => h.uv))
  const top = hours.filter((h) => h.uv === peak)
  return { peak, at: top[Math.floor((top.length - 1) / 2)].at }
}

/**
 * Today's UV at the spot. The NWS's when it has hours for today (the hour now
 * from them; with the sun down, 0, which is no guess), else the estimate's
 * hours (Open-Meteo's, by the hour); null when neither says anything today.
 */
export function uvToday(args: { nws: EpaUv | null; estimate: readonly { at: Date; uv: number | null }[]; now: Date; timeZone: string; sunDown: boolean }): UvToday | null {
  const { nws, estimate, now, timeZone, sunDown } = args
  const today = localDate(now, timeZone)
  const hourNow = (hours: readonly { at: Date; uv: number }[]) => hours.find((h) => h.at.getTime() <= now.getTime() && now.getTime() < h.at.getTime() + 3_600_000)?.uv ?? null
  const nwsHours = (nws?.hours ?? [])
    .filter((h) => h.date === today)
    .flatMap((h) => {
      const at = zonedTimeToUtc(h.date, `${String(h.hour).padStart(2, '0')}:00`, timeZone)
      return at === null ? [] : [{ at, uv: Math.round(h.uv) }]
    })
  const day = nws?.day !== null && nws?.day !== undefined && nws.day.date === today ? nws.day : null
  if (nwsHours.length > 0 || day !== null) {
    const p = peakOf(nwsHours)
    const at = hourNow(nwsHours)
    return { now: at ?? (sunDown ? 0 : null), peak: p?.peak ?? (day === null ? null : Math.round(day.index)), peakAt: p?.at ?? null, source: 'NWS', alert: day?.alert === true }
  }
  const est = estimate.filter((h): h is { at: Date; uv: number } => h.uv !== null && Number.isFinite(h.uv) && localDate(h.at, timeZone) === today).map((h) => ({ at: h.at, uv: Math.round(h.uv) }))
  if (est.length === 0) return null
  const p = peakOf(est)
  const at = hourNow(est)
  return { now: at ?? (sunDown ? 0 : null), peak: p?.peak ?? null, peakAt: p?.at ?? null, source: 'estimate', alert: false }
}

/**
 * The tile's line under the number: "Low · peak 2 at noon · NWS"; "Low all
 * day · estimate" for a day that never rises past 0; the peak alone when now
 * is not said. `hour` writes an hour ("noon", "1 PM").
 */
export function uvTileLine(u: UvToday, hour: (d: Date) => string): string {
  const band = u.now === null ? null : uvBand(u.now).word
  const head = band === null ? null : band.charAt(0).toUpperCase() + band.slice(1)
  const alert = u.alert ? ' · UV alert' : ''
  if (u.peak === 0) return `Low all day${alert} · ${u.source}`
  const peak = u.peak === null ? null : `peak ${u.peak}${u.peakAt === null ? '' : ` at ${hour(u.peakAt)}`}`
  return [head, peak].filter((s): s is string => s !== null).join(' · ') + `${alert} · ${u.source}`
}
