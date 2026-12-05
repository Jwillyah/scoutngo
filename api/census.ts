/*
 * ===========================================================================
 * THIS FUNCTION LOGS NOTHING. DELIBERATELY.
 *
 * THE ADDRESS IS IN THE BODY, NOT THE URL. Vercel keeps the request path of
 * every call, query string included; a typed street address is as personal as
 * the venue. A POST body is not logged.
 *
 * WHY IT EXISTS AT ALL. The US Census geocoder is the authoritative answer for
 * a US street address and it is free and keyless, but it sends no
 * Access-Control-Allow-Origin header (checked 5 Dec 2026: a request with an
 * Origin header got `Vary: Origin` and no allow header), so a page cannot read
 * it. This passes the one typed address on and hands back only what the app
 * uses: the matched address and its coordinate.
 *
 * WHAT IT SENDS: the typed address and `ScoutNGo (+https://github.com/Jwillyah/scoutngo)`.
 * No coordinate, no map position, nothing about the person.
 * ===========================================================================
 */

const CENSUS_URL = 'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress'
const UA = 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)'
const MAX_ADDRESS_CHARS = 200
const MAX_MATCHES = 3

interface CensusMatch {
  matchedAddress?: unknown
  coordinates?: { x?: unknown; y?: unknown }
}

export interface CensusAnswer {
  matched: string
  lat: number
  lon: number
}

/** The matches worth keeping from a Census answer: a matched address and a finite coordinate. Pure. */
export function readCensus(payload: unknown): CensusAnswer[] {
  const matches = (payload as { result?: { addressMatches?: unknown } } | null)?.result?.addressMatches
  if (!Array.isArray(matches)) return []
  const out: CensusAnswer[] = []
  for (const m of matches as CensusMatch[]) {
    const lon = Number(m.coordinates?.x)
    const lat = Number(m.coordinates?.y)
    if (typeof m.matchedAddress !== 'string' || !Number.isFinite(lat) || !Number.isFinite(lon)) continue
    out.push({ matched: m.matchedAddress, lat, lon })
    if (out.length === MAX_MATCHES) break
  }
  return out
}

export async function POST(request: Request): Promise<Response> {
  let body: { address?: unknown }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return Response.json({ status: 'error', message: 'Expected a JSON body.' }, { status: 400 })
  }
  const address = typeof body.address === 'string' ? body.address.replace(/\s+/g, ' ').trim() : ''
  if (address === '' || address.length > MAX_ADDRESS_CHARS) {
    return Response.json({ status: 'error', message: 'Missing or too long an address.' }, { status: 400 })
  }
  const target = new URL(CENSUS_URL)
  target.searchParams.set('address', address)
  target.searchParams.set('benchmark', 'Public_AR_Current')
  target.searchParams.set('format', 'json')
  try {
    const response = await fetch(target, { headers: { 'User-Agent': UA, Accept: 'application/json' } })
    if (!response.ok) return Response.json({ status: 'error', message: `The Census geocoder said ${response.status}.` })
    return Response.json({ status: 'ok', matches: readCensus(await response.json()) })
  } catch {
    return Response.json({ status: 'error', message: 'Could not reach the Census geocoder.' })
  }
}
