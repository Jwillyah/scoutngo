/*
 * THE 30-QUERY SEARCH TEST, SHARED (SIMPLE-5, S4/B4).
 *
 * Used by tests/searchPlaces.test.ts against saved answers and by
 * scripts/measure-search-places.mjs against the live services (and to record
 * the saved answers). One definition of "found it" for both, so a live run
 * and the gate's run cannot mean different things.
 *
 * The search runs through the spot picker's own path (tests/searchAddressRun.ts).
 * The Census geocoder is reached the way the app reaches it: POST /api/census,
 * answered by the function itself (api/census.ts) with its upstream fetch
 * saved or live.
 */
import { distanceMeters, type LatLon } from '../src/core/geo.ts'
import { sameHouse, addressParts, type Result } from '../src/core/spotSearch.ts'
import * as census from '../api/census.ts'
import { runPicker, type PickerRun } from './searchAddressRun.ts'
import { hrefOf, requestKey } from './geocodeKey.ts'

export type Kind = 'business' | 'address' | 'park'

export interface PlacesCase {
  id: string
  kind: Kind
  /** As a person types it. */
  query: string
  /** A business or park: a result whose name matches this (a regex source), within `toleranceM` of `ref`. */
  name?: string
  ref?: LatLon
  /** Where `ref` came from, said plainly. */
  refSource: string
  /** An address: the county's own address point, and the house it is. */
  truth?: { number: string; street: string; at: LatLon; source: string }
  toleranceM: number
  /** URL or "POST /api/census …" asked → the JSON body that came back. */
  responses: Record<string, unknown>
}

export interface PlacesFixture {
  recorded: string
  note: string
  cases: PlacesCase[]
}

export interface Verdict {
  pass: boolean
  /** How the case was judged, and what was seen: one line, for the report and for a failing test. */
  why: string
  /** Address cases: right house and street, any distance (the "right street" bar). */
  rightStreet?: boolean
}

const TOP = 3

/** One case's verdict from what the picker returned. */
export function judge(c: Pick<PlacesCase, 'kind' | 'name' | 'ref' | 'truth' | 'toleranceM' | 'query'>, run: PickerRun): Verdict {
  const seen = run.results.slice(0, TOP).map((r) => `${r.name} (${r.where})`).join(' | ') || (run.status === 'failed' ? 'no answer' : 'nothing')
  if (c.kind === 'address' && c.truth !== undefined) {
    const top: Result | undefined = run.results.find((r) => r.group === 'address')
    if (top === undefined) return { pass: false, rightStreet: false, why: `no address row; saw ${seen}` }
    /* A named building shows its name and the street line under it ("Virginia Beach City Hall", "2401 Courthouse Drive, Virginia Beach"). */
    const line = /^\d/.test(top.name) ? top.name : top.where.split(',')[0]
    const m = /^(\d+[A-Za-z]?)\s+(.+)$/.exec(line)
    const typed = addressParts(`${c.truth.number} ${c.truth.street}, Virginia`)
    const right = m !== null && typed !== null && sameHouse(typed, m[1], m[2])
    const d = distanceMeters(top.at, c.truth.at)
    return { pass: right && d <= c.toleranceM, rightStreet: right, why: `${top.name}, ${top.where}: ${Math.round(d)} m from ${c.truth.source}${right ? '' : ' (not the house asked for)'}` }
  }
  const rx = new RegExp(c.name ?? '$^', 'i')
  const hit = run.results.slice(0, TOP).find((r) => rx.test(r.name) && (c.ref === undefined || distanceMeters(r.at, c.ref) <= c.toleranceM))
  if (hit !== undefined) return { pass: true, why: `${hit.name}, ${hit.where}${c.ref === undefined ? '' : `: ${Math.round(distanceMeters(hit.at, c.ref) / 100) / 10} km from the reference`}` }
  const near = run.results.find((r) => rx.test(r.name))
  return { pass: false, why: near !== undefined && c.ref !== undefined ? `name found but ${Math.round(distanceMeters(near.at, c.ref) / 100) / 10} km from the reference (${near.name}, ${near.where})` : `no result named like /${c.name}/; saw ${seen}` }
}

/* SIMPLE-8, 4.14: Photon and Nominatim are asked through /api/geocode; the key is the upstream URL the function asks (tests/geocodeKey.ts). */
const keyOf = (input: RequestInfo | URL, init?: RequestInit): string => {
  const href = hrefOf(input)
  return href.startsWith('/api/census') ? `POST /api/census ${String(init?.body ?? '')}` : requestKey(input, init)
}

/** fetch answered from saved bodies; /api/census runs the real function over its saved upstream. An unsaved question is a failure that names it. */
export function replayFetchPlaces(cases: readonly PlacesCase[], asked: string[] = []): typeof fetch {
  const all = new Map<string, unknown>()
  for (const c of cases) for (const [u, body] of Object.entries(c.responses)) all.set(u, body)
  const answer = (k: string): Response => {
    if (!all.has(k)) throw new TypeError(`no saved answer for ${k}`)
    return new Response(JSON.stringify(all.get(k)), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const k = keyOf(input, init)
    asked.push(k)
    if (k.startsWith('POST /api/census')) return census.POST(new Request('https://app.test/api/census', { method: 'POST', body: String(init?.body ?? ''), headers: { 'content-type': 'application/json' } }))
    return answer(k)
  }) as typeof fetch
}

/** The recording wrapper: asks the live services, keeps each answer under the same key replay looks up. */
export function recordingFetch(real: typeof fetch, into: Record<string, unknown>, ua: string): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const k = keyOf(input, init)
    if (k.startsWith('POST /api/census')) return census.POST(new Request('https://app.test/api/census', { method: 'POST', body: String(init?.body ?? ''), headers: { 'content-type': 'application/json' } }))
    if (!k.includes('nominatim')) await new Promise((res) => setTimeout(res, 800))
    /* The question the function would ask, asked from here the way it asks it (api/geocode.ts). */
    const r = await real(k, { signal: init?.signal, headers: { Accept: 'application/json', 'Accept-Language': 'en', 'User-Agent': ua } })
    if (r.ok) into[k] = await r.clone().json()
    return r
  }) as typeof fetch
}

export { runPicker }
