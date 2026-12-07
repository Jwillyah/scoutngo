/*
 * ===========================================================================
 * THE HOME IN ONE REQUEST (Batch SIMPLE-6, H7.3). THIS FUNCTION LOGS NOTHING
 * AND KEEPS NOTHING BUT THE CDN'S OWN HTTP CACHE OF ITS ANSWER.
 *
 * WHY. A cold open asked Open-Meteo for the home's forecast and its sea one
 * request at a time from the phone, each a round trip on a slow network,
 * and only after the app's code had come down. The page's first lines now
 * ask here once, before the code: this function asks Open-Meteo for both in
 * parallel and answers with both in one small JSON. The phone puts them in
 * its weather store (src/lib/homeBoot.ts) under its own requests, so the
 * home's stores find them there; if this fails, nothing is put and the
 * phone asks as before.
 *
 * WHAT IT RECEIVES: `lat` and `lon` already snapped by the phone to the
 * forecast cache's 0.05° grid (about 5 km, src/lib/weatherStore.ts
 * EDGE_GRID_DEG; anything off it is refused here, so a precise coordinate
 * is never cached or passed on) and `hr`, the UTC hour, so each hour is a
 * new cache entry. Nothing about the user. The requests it makes are the
 * phone's own (src/lib/tideSheetData.ts briefWindUrl, marineUrl) at that
 * grid point: public weather, the same for everyone in the square.
 *
 * KEY. OPEN_METEO_API_KEY as in api/forecast.ts.
 *
 * RUNTIME: NODE, NOT EDGE (Batch SIMPLE-7, S2.1). It imports the phone's own
 * request builders, and Vercel's edge bundler refuses an import that ends in
 * .ts ("The Edge Function is referencing unsupported modules: ../src/lib/
 * tideSheetData.ts, ./forecast.ts"): every deploy from b5ccf3a to ff345d0
 * failed on it and the phones kept the 11:54 build. The Node runtime takes
 * them, as api/calendar.ts does. tests/apiRuntime.test.ts refuses an Edge
 * Function with a relative import.
 * ===========================================================================
 */
import { briefWindUrl, marineUrl } from '../src/lib/tideSheetData.ts'
import { HOUR_SLACK_H, onGrid, upstreamFor } from './forecast.ts'


/** Kept at the CDN for 10 min (H7.3: 5 to 10), a stale copy served for 5 more while the next is fetched. */
export const HOME_S_MAXAGE = 600
export const HOME_SWR = 300
export const HOME_PARTS = ['wind', 'marine'] as const
export type HomePartName = (typeof HOME_PARTS)[number]

/** The Open-Meteo requests the home's first draw needs, at a grid point: the phone's own builders. */
export function homeRequests(lat: number, lon: number): Record<HomePartName, string> {
  const at = { lat, lon }
  return { wind: briefWindUrl(at), marine: marineUrl(at) }
}

export type HomeChecked = { ok: true; lat: number; lon: number; cacheable: boolean } | { ok: false; status: number; message: string }

/** The cell asked for, or why not. Pure: no network, no clock but `now`. */
export function homeCell(href: string, now: Date): HomeChecked {
  const u = new URL(href)
  const lat = u.searchParams.get('lat') ?? ''
  const lon = u.searchParams.get('lon') ?? ''
  if (!onGrid(lat) || !onGrid(lon) || Math.abs(Number(lat)) > 90 || Math.abs(Number(lon)) > 180) return { ok: false, status: 400, message: 'Expected lat and lon on the 0.05° grid.' }
  for (const k of u.searchParams.keys()) if (k !== 'lat' && k !== 'lon' && k !== 'hr') return { ok: false, status: 400, message: `Not a question this function takes: ${k}.` }
  const hr = u.searchParams.get('hr') ?? ''
  const hrAt = /^\d{4}-\d{2}-\d{2}T\d{2}$/.test(hr) ? Date.parse(`${hr}:00:00Z`) : Number.NaN
  const cacheable = Number.isFinite(hrAt) && Math.abs(hrAt - now.getTime()) <= HOUR_SLACK_H * 3_600_000
  return { ok: true, lat: Number(lat), lon: Number(lon), cacheable }
}

const json = (status: number, body: unknown, headers: Record<string, string>) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })

export async function GET(request: Request): Promise<Response> {
  const now = new Date()
  const cell = homeCell(request.url, now)
  if (!cell.ok) return json(cell.status, { error: true, reason: cell.message }, { 'cache-control': 'no-store' })
  const key = typeof process !== 'undefined' ? (process.env.OPEN_METEO_API_KEY ?? null) : null
  const hr = now.toISOString().slice(0, 13)
  const asks = homeRequests(cell.lat, cell.lon)
  const answers = await Promise.all(
    HOME_PARTS.map(async (name): Promise<[HomePartName, unknown]> => {
      const u = new URL(asks[name])
      const checked = upstreamFor(`https://x/api/forecast?om=${u.host}${u.pathname}&${u.search.slice(1)}&hr=${hr}`, now, key)
      if (!checked.ok) return [name, null]
      try {
        const r = await fetch(checked.upstream, { signal: AbortSignal.timeout(8000) })
        return [name, r.ok ? ((await r.json()) as unknown) : null]
      } catch {
        return [name, null]
      }
    }),
  )
  const body = { v: 1, lat: cell.lat, lon: cell.lon, at: now.getTime(), answers: Object.fromEntries(answers) }
  /* Cached only when every part answered: a half answer is never what the next phone in the square gets. */
  const keep = cell.cacheable && answers.every(([, a]) => a !== null)
  const headers: Record<string, string> = { 'cache-control': keep ? 'public, max-age=0, must-revalidate' : 'no-store' }
  if (keep) headers['vercel-cdn-cache-control'] = `max-age=${HOME_S_MAXAGE}, stale-while-revalidate=${HOME_SWR}`
  return json(200, body, headers)
}
