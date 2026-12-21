import { nwsCovers, parseNwsHourly } from '../core/nwsHourly.ts'
import type { LatLon } from '../core/geo.ts'
import { TIMEOUT_MS } from './forecast.ts'
import type { Hourly } from './tideSheetData.ts'
import { nwsPointsAsk, urlPoint } from '../core/locationGate.ts'
import { askNoaa } from './noaaAsk.ts'

/*
 * THE NWS HOURLY FORECAST, ASKED ONLY WHEN OPEN-METEO FAILS, IN THE US
 * (Batch SIMPLE-5, Section 0.5). Arithmetic is src/core/nwsHourly.ts.
 *
 * WHAT LEAVES THE PHONE: what the station lookup already sends weather.gov,
 * the spot to 2 decimals in /points/, then the grid's own forecast URL that
 * answer names. No header with anything about the phone (a browser cannot
 * set the User-Agent; nothing else is added). Each request 8 s.
 */
export const NWS = 'https://api.weather.gov'
const headers = { accept: 'application/geo+json' }

/** The grid's hourly forecast URL per spot, kept for the session: /points/ answers the same for a place. */
const gridFor = new Map<string, string>()

export async function fetchNwsHourly(at: LatLon, fetchImpl: typeof fetch = fetch): Promise<Hourly | null> {
  if (!nwsCovers(at.lat, at.lon)) return null
  /* SIMPLE-8d-1d, Section 5: the 0.02° cell centre from the location gate, never the pin; SIMPLE-8d-1e: through this app's NOAA function (api/noaa.ts). The grid square's hourly forecast is asked by its id, directly. */
  const key = urlPoint(at)
  try {
    let url = gridFor.get(key) ?? null
    if (url === null) {
      const p = await askNoaa(nwsPointsAsk(at), fetchImpl, AbortSignal.timeout(TIMEOUT_MS))
      if (!p.ok) return null
      const hourly = ((await p.json()) as { properties?: { forecastHourly?: unknown } })?.properties?.forecastHourly
      /* Only the NWS's own host: a URL from an answer is never followed elsewhere. */
      if (typeof hourly !== 'string' || !hourly.startsWith(`${NWS}/`)) return null
      url = hourly
      gridFor.set(key, url)
    }
    const r = await fetchImpl(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!r.ok) return null
    return parseNwsHourly(await r.json())
  } catch {
    return null
  }
}
