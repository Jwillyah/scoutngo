/*
 * ONE LIST, NEAREST FIRST (SIMPLE-8b, 1.11 and 1.12; 9 Dec 5:58 PM phone check).
 *
 * "Zekes" typed at Virginia Beach put Zekes Island, NC and three Latvian
 * villages above Zeke's, the restaurant 8 mi away: the picker showed the rows
 * in sections, Spots, Beach accesses, Towns, Places, Businesses, in that
 * order, so a business came last however near and however exactly named.
 * "Taste" showed French hamlets above the Taste Unlimited down the road.
 *
 * Now one list, computed here on the phone from the rows already found
 * (src/core/spotSearch.ts rankResults); the position is never sent:
 *
 *   1  an address the geocoder matched by its house number (the whole
 *      address was typed), then a place known the world over typed exactly
 *      ("Lisbon" is Lisbon, Portugal: SIMPLE-8, 4.14)
 *   2  anything within 50 mi of the current spot whose name holds the words,
 *      before anything further, in one list whatever its kind: how well the
 *      name matches (the name itself, its start, a typo, the words in any
 *      order), on one rung our own spots first, then the bigger place among
 *      names typed exactly (H11: a city before a hamlet), then nearest
 *   3  everything further, and everything when there is no current spot (a
 *      first run with no location), in rankResults' own order, as before:
 *      our spots, then beaches, towns, places, businesses, each the name
 *      typed exactly first, then nearest (or nearest the US coast, G4).
 *      Far away a place is likelier meant than a shop of that name: with
 *      the rungs out there, "Uluwatu" in the 15-place list (tests/
 *      searchList.test.ts) fell from the first three to row 9.
 *
 * What kind of place a row is becomes a small word on the row (kindWord).
 */
import type { LatLon } from './geo.ts'
import { matchName } from './spotFind.ts'
import { words, type Group, type Result } from './spotSearch.ts'

/** Rows this near the current spot come first. */
export const NEAR_FIRST_MI = 50
const NEAR_FIRST_KM = NEAR_FIRST_MI * 1.609344
/** Rows shown before "More". */
export const ROWS_FIRST = 8

/** How well a row's name holds the words typed, in findLocal's rungs: 0 the name, 1 its start, 2 a typo, 3 the words, 4 inside a word, 5 only in the town line. */
export function matchRung(typed: readonly string[], r: Pick<Result, 'name' | 'match'>): number {
  if (r.match !== undefined) return Math.floor(r.match)
  const m = typed.length === 0 ? null : matchName(typed.join(' '), words(r.name).join(' '))
  return m === null ? 5 : Math.floor(m)
}

/** The rows in one list (see the head of this file). `typed`: the words the rows were held against (src/core/spotSearch.ts rowQuery). */
export function oneList(typed: readonly string[], results: readonly Result[], from: LatLon | null): Result[] {
  const lead = (r: Result) => (r.group === 'address' ? 0 : r.rank === -1 ? 1 : 2)
  /* A row near but held only by its town line ("Ocean View, Norfolk" for "norfolk") is not a near match. */
  const band = (r: Result, rung: number) => (from !== null && r.km !== null && r.km <= NEAR_FIRST_KM && rung < 5 ? 0 : 1)
  const ours = (r: Result) => (r.match !== undefined ? 0 : 1)
  const far = (r: Result) => r.km ?? 0
  return results
    .map((r, i) => ({ r, i, rung: matchRung(typed, r) }))
    .map(({ r, i, rung }) => ({ r, i, rung, lead: lead(r), band: band(r, rung), ours: ours(r), rank: r.rank ?? 0, far: far(r) }))
    .sort((a, b) => a.lead - b.lead || a.band - b.band || (a.band === 0 ? a.rung - b.rung || a.ours - b.ours || a.rank - b.rank || a.far - b.far : 0) || a.i - b.i)
    .map((x) => x.r)
}

const KIND: Record<Group, string> = { address: 'Address', spot: 'Spot', beach: 'Beach', town: 'Town', place: 'Place', business: 'Business', other: 'Place' }
/** The small word on a row saying what it is: the geocoder's own ("Restaurant", "Village"), ours ("Surf spot", "Pier"), else the group's ("Town"). */
export const kindWord = (r: Pick<Result, 'type' | 'group'>): string => (r.type !== undefined && r.type !== null && r.type !== '' ? r.type : KIND[r.group])
