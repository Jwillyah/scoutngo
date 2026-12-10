/*
 * ===========================================================================
 * THE UV FORECAST FOR ONE ZIP CODE. THIS FUNCTION LOGS NOTHING.
 *
 * WHY (SIMPLE-8b, 1.8). The UV tile said 3 on a 2 day, from a forecast model
 * that was not made for UV. The National Weather Service makes a UV forecast
 * for every US ZIP code (ozone, cloud, aerosols, height), published free and
 * keyless by the EPA's Envirofacts service: the hours of today and the
 * day's index at solar noon with its UV alert. This asks both and hands back
 * only what the app uses (src/core/uvNws.ts parses them).
 *
 * WHAT IT RECEIVES: a five-digit ZIP code in a POST body ({"zip": "23451"}).
 * No coordinate, nothing about the user. The phone found the ZIP from its
 * reverse geocode of the spot to 2 decimals (src/lib/uvHere.ts).
 *
 * WHAT IT SENDS: the ZIP, in the EPA's own URL, with
 * `ScoutNGo (+https://github.com/Jwillyah/scoutngo)`.
 *
 * WHAT IS KEPT: the EPA's answer for a ZIP, by the ZIP alone, in this
 * instance's memory, for an hour (CACHE_MS), at most CACHE_MAX ZIPs. Nothing
 * about who asked. A cold instance starts empty; that is all it promises.
 * ===========================================================================
 */
import { parseEpaDaily, parseEpaHourly, zipOf, type EpaUv } from '../src/core/uvNws.ts'

const UA = 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)'
export const EPA_HOURLY = 'https://data.epa.gov/efservice/getEnvirofactsUVHOURLY/ZIP'
export const EPA_DAILY = 'https://data.epa.gov/efservice/getEnvirofactsUVDAILY/ZIP'
export const TIMEOUT_MS = 8000

/* ------------------------------------------------------------- the cache */
export const CACHE_MS = 3_600_000
const CACHE_MAX = 2000
const cache = new Map<string, { at: number; answer: EpaUv }>()

export function cachedUv(zip: string, now: number = Date.now()): EpaUv | null {
  const hit = cache.get(zip)
  if (hit === undefined) return null
  cache.delete(zip)
  if (now - hit.at > CACHE_MS) return null
  cache.set(zip, hit)
  return hit.answer
}

/** For the tests: an empty cache. */
export function resetUv(): void {
  cache.clear()
}

/** The ZIP a body asks for, or null. */
export function zipOfBody(body: unknown): string | null {
  const zip = (body as { zip?: unknown } | null)?.zip
  return typeof zip === 'string' && /^\d{5}$/.test(zip) ? zipOf(zip) : null
}

async function ask(url: string): Promise<unknown> {
  const r = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'User-Agent': UA, Accept: 'application/json' } })
  if (!r.ok) throw new Error(`EPA said ${r.status}`)
  return r.json()
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ status: 'error', message: 'Expected a JSON body.' }, { status: 400 })
  }
  const zip = zipOfBody(body)
  if (zip === null) return Response.json({ status: 'error', message: 'Expected a five-digit ZIP code.' }, { status: 400 })
  const hit = cachedUv(zip)
  if (hit !== null) return Response.json({ status: 'ok', ...hit }, { headers: { 'cache-control': 'no-store' } })
  /* Either may fail alone: the hours without the day, or the day without the hours, is still the NWS's. */
  const [hourly, daily] = await Promise.allSettled([ask(`${EPA_HOURLY}/${zip}/JSON`), ask(`${EPA_DAILY}/${zip}/JSON`)])
  const answer: EpaUv = {
    zip,
    hours: hourly.status === 'fulfilled' ? parseEpaHourly(hourly.value) : [],
    day: daily.status === 'fulfilled' ? parseEpaDaily(daily.value) : null,
  }
  if (answer.hours.length === 0 && answer.day === null) return Response.json({ status: 'none', zip }, { status: hourly.status === 'rejected' && daily.status === 'rejected' ? 502 : 404, headers: { 'cache-control': 'no-store' } })
  cache.set(zip, { at: Date.now(), answer })
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string)
  return Response.json({ status: 'ok', ...answer }, { headers: { 'cache-control': 'no-store' } })
}
