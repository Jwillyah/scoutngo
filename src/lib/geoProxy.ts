/*
 * EVERY PLACE-SEARCH QUESTION THROUGH THIS APP'S OWN FUNCTION (SIMPLE-8, 4.14).
 *
 * The URL builders stay as they were (src/lib/search.ts, src/lib/spotSearchData.ts):
 * they say WHAT is asked. This sends it: not to Photon or Nominatim from the
 * phone, which showed them the phone's IP address, but as a POST to
 * /api/geocode (api/geocode.ts), the parameters in the body, so Photon and
 * Nominatim see this app's server and Vercel's log sees a bare path. Only the
 * parameters the builder put in go: the typed words, and where the code
 * already sent one, a typed town's centre or a pin to 2 decimals.
 */

export const GEOCODE_ENDPOINT = '/api/geocode'

const SERVICE_OF: Readonly<Record<string, 'photon' | 'search' | 'reverse'>> = {
  'https://photon.komoot.io/api/': 'photon',
  'https://nominatim.openstreetmap.org/search': 'search',
  'https://nominatim.openstreetmap.org/reverse': 'reverse',
}

/** The body /api/geocode takes for an upstream URL, or null when the URL is not a place-search question. Pure. */
export function geocodeBody(upstream: string): { service: 'photon' | 'search' | 'reverse'; params: Record<string, string> } | null {
  let u: URL
  try {
    u = new URL(upstream)
  } catch {
    return null
  }
  const service = SERVICE_OF[`${u.origin}${u.pathname}`]
  if (service === undefined) return null
  const params: Record<string, string> = {}
  for (const [k, v] of u.searchParams) params[k] = v
  return { service, params }
}

/** fetch for a place-search URL, through the function. Answers as the service would (its JSON), or not ok. */
export function geoFetch(upstream: string, init: { signal?: AbortSignal } = {}): Promise<Response> {
  const body = geocodeBody(upstream)
  if (body === null) return Promise.reject(new TypeError(`not a place-search question: ${upstream.slice(0, 60)}`))
  return fetch(GEOCODE_ENDPOINT, { method: 'POST', signal: init.signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) })
}
