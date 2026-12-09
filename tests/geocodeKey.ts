/*
 * THE SAVED ANSWERS' KEY FOR A QUESTION SENT THROUGH /api/geocode (SIMPLE-8, 4.14).
 *
 * The app now asks Photon and Nominatim by POSTing to its own function
 * (src/lib/geoProxy.ts). The saved answers are keyed by the upstream URL the
 * function asks, so a stubbed fetch turns the POST back into that URL with
 * the function's own code (api/geocode.ts upstreamFor): a question the
 * function would refuse fails here too, rather than being answered.
 */
import { upstreamFor } from '../api/geocode.ts'

export const hrefOf = (input: RequestInfo | URL): string => (typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)

/** The upstream URL a request stands for: the function's question for POST /api/geocode, the URL itself otherwise. */
export function requestKey(input: RequestInfo | URL, init?: RequestInit): string {
  const href = hrefOf(input)
  if (!/(^|\/\/[^/]+)\/api\/geocode$/.test(href)) return href
  let body: unknown = null
  try {
    body = JSON.parse(String(init?.body ?? ''))
  } catch {
    /* refused below */
  }
  const up = upstreamFor(body)
  if (up === null) throw new TypeError(`/api/geocode would refuse ${String(init?.body ?? '').slice(0, 120)}`)
  return up
}
