/*
 * THE 15-PLACE SEARCH LIST, SHARED (SIMPLE-8, 4.14).
 *
 * Used by tests/searchList.test.ts against saved answers and by
 * scripts/record-search.mjs against the live services (and to record the
 * saved answers). One definition of the search and of "found it" for both.
 *
 * The search is the picker's own (src/components/SpotPicker.tsx), as typed,
 * without Enter: a pasted position read on the phone first; then our spots on
 * the phone; then the question through /api/geocode (Photon; Nominatim only
 * when Photon has not the name), ranked on the phone from the current spot.
 * Found it: a row in the first three named like the place, within the
 * tolerance of a reference point read off a map by hand (approximate, which
 * is why the tolerances are kilometres).
 */
import { distanceMeters, type LatLon } from '../src/core/geo.ts'
import { geoAsk, localPool, ownSpots, parseQuery, rankResults, rowQuery, type Result } from '../src/core/spotSearch.ts'
import { parsePasted } from '../src/core/pastedPlace.ts'
import { oneList } from '../src/core/resultOrder.ts'
import { geocodeAsk, PICKER_SPOTS } from '../src/lib/spotSearchData.ts'

export interface ListCase {
  id: string
  query: string
  /** A regex source a right row's name matches (any case). */
  name: string
  ref: LatLon
  toleranceM: number
  refSource: string
  /** An address: the house line may be under a building's name, so the row's place line counts too. */
  matchWhere?: boolean
}

/** The current spot the list is searched from: a home at Virginia Beach, the app's own coast. Distances are worked out on the phone; it is never sent. */
export const FROM: LatLon = { lat: 36.85, lon: -75.98 }
const MAP = 'read off a map by hand: approximate'

export const LIST: readonly ListCase[] = [
  { id: 'l1', query: 'Rudee Inlet', name: 'rudee inlet', ref: { lat: 36.8312, lon: -75.9696 }, toleranceM: 3000, refSource: MAP },
  { id: 'l2', query: 'First Landing State Park', name: 'first landing', ref: { lat: 36.915, lon: -76.05 }, toleranceM: 6000, refSource: MAP },
  { id: 'l3', query: 'Croatan Beach', name: 'croatan', ref: { lat: 36.817, lon: -75.968 }, toleranceM: 3000, refSource: MAP },
  { id: 'l4', query: '1st Street Jetty', name: '(1st|first) st(reet)? jetty', ref: { lat: 36.8335, lon: -75.9697 }, toleranceM: 3000, refSource: MAP },
  { id: 'l5', query: 'sandbrige', name: 'sandbridge', ref: { lat: 36.73, lon: -75.94 }, toleranceM: 6000, refSource: MAP },
  { id: 'l6', query: 'Kitty Hawk Pier', name: 'kitty hawk (fishing )?pier', ref: { lat: 36.098, lon: -75.712 }, toleranceM: 2000, refSource: MAP },
  { id: 'l7', query: 'Outer Banks', name: 'outer banks', ref: { lat: 35.6, lon: -75.6 }, toleranceM: 150_000, refSource: `${MAP}; the islands run 300 km, so 150 km of their middle` },
  { id: 'l8', query: 'Brew River Salisbury MD', name: 'brew river', ref: { lat: 38.365, lon: -75.605 }, toleranceM: 5000, refSource: MAP },
  { id: 'l9', query: '23451', name: '23451|virginia beach', ref: { lat: 36.85, lon: -75.98 }, toleranceM: 10_000, refSource: `${MAP}: the 23451 zip is the Virginia Beach oceanfront` },
  { id: 'l10', query: '2101 Atlantic Ave Virginia Beach', name: '2101 atlantic', ref: { lat: 36.849218, lon: -75.975235 }, toleranceM: 300, refSource: 'the US Census geocoder\'s point for "2101 Atlantic Ave, Virginia Beach, VA" (interpolated along the street), asked 9 Dec', matchWhere: true },
  { id: 'l11', query: 'New Smyrna Beach', name: 'new smyrna', ref: { lat: 29.03, lon: -80.93 }, toleranceM: 12_000, refSource: MAP },
  { id: 'l12', query: 'Lisbon', name: 'lisbo', ref: { lat: 38.72, lon: -9.14 }, toleranceM: 20_000, refSource: `${MAP}: Lisbon, Portugal` },
  { id: 'l13', query: 'Uluwatu', name: 'uluwatu', ref: { lat: -8.83, lon: 115.09 }, toleranceM: 15_000, refSource: `${MAP}: Uluwatu, Bali` },
  { id: 'l14', query: '36.85, -75.97', name: 'dropped pin', ref: { lat: 36.85, lon: -75.97 }, toleranceM: 1, refSource: 'the numbers typed' },
  { id: 'l15', query: 'https://www.google.com/maps/place/Rudee+Inlet/@36.8312,-75.9696,15z', name: 'rudee inlet', ref: { lat: 36.8312, lon: -75.9696 }, toleranceM: 1, refSource: 'the numbers in the link' },
]

export interface ListRun {
  results: Pick<Result, 'name' | 'where' | 'at' | 'type' | 'group'>[]
  /** Where the first row came from: the phone (a pasted position, our spots) or the network. */
  firstFrom: 'phone' | 'network' | 'none'
  status: string
  /** How long the phone's own part took (the pasted position read, our spots searched and ranked), ms. */
  localMs: number
}

/** One search, as the picker runs it while typing (no Enter), from FROM. */
export async function runList(raw: string, from: LatLon = FROM): Promise<ListRun> {
  const t0 = performance.now()
  const pasted = parsePasted(raw)
  if (pasted !== null && !('short' in pasted)) return { results: [{ name: pasted.label ?? 'Dropped pin', where: '', at: pasted.at, type: 'Dropped pin', group: 'place' }], firstFrom: 'phone', status: 'pasted', localMs: Math.round(performance.now() - t0) }
  const q = parseQuery(raw)
  const own = ownSpots(q, from, PICKER_SPOTS, localPool([], []))
  const a = geoAsk(raw, own.length > 0)
  const coast = PICKER_SPOTS.map((s) => s.at)
  const localMs = Math.round(performance.now() - t0)
  /* SIMPLE-8b, 1.11: the picker's one list (src/core/resultOrder.ts). */
  if (a === null) return { results: oneList(q.words, rankResults(q, own, [], from, [], coast), from), firstFrom: own.length > 0 ? 'phone' : 'none', status: 'not asked', localMs }
  const answer = await geocodeAsk(a)
  const ok = answer.status === 'ok' ? answer : null
  const rq = rowQuery(q, a.place)
  const results = oneList(rq.words, rankResults(rq, own, ok?.rows ?? [], from, ok?.addresses ?? [], coast), from)
  return { results, firstFrom: own.length > 0 ? 'phone' : results.length > 0 ? 'network' : 'none', status: answer.status, localMs }
}

export const TOP = 3

/** In the first three, named like the place and near enough its reference. */
export function judgeList(c: ListCase, run: ListRun): { pass: boolean; at: number; why: string; top: string[] } {
  const top = run.results.slice(0, TOP).map((r) => `${r.name}${r.where === '' ? '' : ` (${r.where})`}${r.type ? ` [${r.type}]` : ''}`)
  const rx = new RegExp(c.name, 'i')
  const right = (r: ListRun['results'][number]) => (rx.test(r.name) || (c.matchWhere === true && rx.test(r.where))) && distanceMeters(r.at, c.ref) <= c.toleranceM
  const i = run.results.slice(0, TOP).findIndex(right)
  if (i >= 0) return { pass: true, at: i + 1, top, why: `row ${i + 1}: ${top[i]}, ${Math.round(distanceMeters(run.results[i].at, c.ref))} m from the reference` }
  const later = run.results.findIndex(right)
  return { pass: false, at: later < 0 ? 0 : later + 1, top, why: later < 0 ? `not found; saw ${top.join(' | ') || 'nothing'}` : `found at row ${later + 1}, not in the first three` }
}
