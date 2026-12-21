/*
 * ONE QUESTION TO THIS APP'S NOAA FUNCTION (api/noaa.ts; SIMPLE-8d-1e,
 * Section 5): weather.gov or nowCOAST for a place, built by the location
 * gate (src/core/locationGate.ts), POSTed to the bare endpoint with the
 * question in the body.
 */
import { NOAA_FN, type NoaaAsk } from '../core/locationGate.ts'

export function askNoaa(q: NoaaAsk, fetchImpl: typeof fetch, signal?: AbortSignal): Promise<Response> {
  return fetchImpl(NOAA_FN, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(q), signal })
}
