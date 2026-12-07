/*
 * THE 15 WORLD SPOTS, SHARED (SIMPLE-6, H11).
 *
 * Used by tests/worldSearch.test.ts against saved answers and by
 * scripts/live-world-search.mjs against the live services (and, with
 * --record, to save those answers). One definition of "found it" for both.
 * The search runs through the spot picker's own path (tests/searchAddressRun.ts):
 * first run, no location, no saved spots.
 *
 * Each spot is searched twice, the way people type it: the name alone
 * ("Raglan"), and the name with its country ("Raglan New Zealand").
 *
 * THE REFERENCE POINTS are typed in here by hand from a map: approximate,
 * which is why the tolerance is tens of kilometres, not a boundary. Lofoten is
 * an archipelago 150 km long, so its tolerance is 150 km.
 */
import { distanceMeters, type LatLon } from '../src/core/geo.ts'
import type { Result } from '../src/core/spotSearch.ts'
import type { PickerRun } from './searchAddressRun.ts'

export interface WorldSpot {
  /** What the search shows when it is right: a regex source, tested on the name and the place under it. */
  name: string
  /** The name alone, as typed. */
  bare: string
  /** The name with the country (or, for Hawaii, the state). */
  withCountry: string
  ref: LatLon
  toleranceKm: number
}

export const REF_SOURCE = 'a reference point read off a map by hand: approximate'

export const WORLD_SPOTS: readonly WorldSpot[] = [
  { name: 'zonte', bare: 'El Zonte', withCountry: 'El Zonte el salvador', ref: { lat: 13.49, lon: -89.44 }, toleranceKm: 25 },
  { name: 'uluwatu', bare: 'Uluwatu', withCountry: 'Uluwatu Bali', ref: { lat: -8.83, lon: 115.09 }, toleranceKm: 25 },
  { name: 'ericeira', bare: 'Ericeira', withCountry: 'Ericeira Portugal', ref: { lat: 38.96, lon: -9.42 }, toleranceKm: 25 },
  { name: 'hossegor', bare: 'Hossegor', withCountry: 'Hossegor France', ref: { lat: 43.66, lon: -1.42 }, toleranceKm: 25 },
  { name: 'pipeline', bare: 'Pipeline', withCountry: 'Pipeline Hawaii', ref: { lat: 21.665, lon: -158.053 }, toleranceKm: 25 },
  { name: 'jeffrey', bare: 'Jeffreys Bay', withCountry: 'Jeffreys Bay South Africa', ref: { lat: -34.05, lon: 24.92 }, toleranceKm: 25 },
  { name: 'tamarindo', bare: 'Tamarindo', withCountry: 'Tamarindo Costa Rica', ref: { lat: 10.3, lon: -85.84 }, toleranceKm: 25 },
  { name: 'puerto escondido', bare: 'Puerto Escondido', withCountry: 'Puerto Escondido Mexico', ref: { lat: 15.86, lon: -97.07 }, toleranceKm: 25 },
  { name: 'byron', bare: 'Byron Bay', withCountry: 'Byron Bay Australia', ref: { lat: -28.64, lon: 153.61 }, toleranceKm: 25 },
  { name: 'raglan', bare: 'Raglan', withCountry: 'Raglan New Zealand', ref: { lat: -37.8, lon: 174.87 }, toleranceKm: 25 },
  { name: 'taghazout', bare: 'Taghazout', withCountry: 'Taghazout Morocco', ref: { lat: 30.54, lon: -9.71 }, toleranceKm: 25 },
  /* Typed with the accent alone, without it with the country: both spellings are one word to the search. */
  { name: 'nazar[eé]', bare: 'Nazaré', withCountry: 'Nazare Portugal', ref: { lat: 39.6, lon: -9.07 }, toleranceKm: 25 },
  { name: 'lofoten', bare: 'Lofoten', withCountry: 'Lofoten Norway', ref: { lat: 68.2, lon: 14.0 }, toleranceKm: 150 },
  { name: 'bondi', bare: 'Bondi', withCountry: 'Bondi Australia', ref: { lat: -33.89, lon: 151.27 }, toleranceKm: 25 },
  { name: 'chicama', bare: 'Chicama', withCountry: 'Chicama Peru', ref: { lat: -7.7, lon: -79.44 }, toleranceKm: 60 },
]

/** How many of the first rows count: what the picker shows above the fold. */
export const TOP = 3

export interface WorldVerdict {
  pass: boolean
  /** 1-based position of the first right row, or null. */
  at: number | null
  why: string
}

const label = (r: Result) => `${r.name} (${r.where})`

export function judgeWorld(spot: WorldSpot, run: PickerRun): WorldVerdict {
  const rx = new RegExp(spot.name, 'i')
  const right = (r: Result) => rx.test(`${r.name} ${r.where}`) && distanceMeters(r.at, spot.ref) / 1000 <= spot.toleranceKm
  const i = run.results.findIndex(right)
  const seen = run.results.slice(0, TOP).map(label).join(' | ') || (run.status === 'failed' ? 'no answer' : 'nothing')
  if (i >= 0 && i < TOP) return { pass: true, at: i + 1, why: `#${i + 1} ${label(run.results[i])}, ${Math.round(distanceMeters(run.results[i].at, spot.ref) / 1000)} km from the reference` }
  return { pass: false, at: i >= 0 ? i + 1 : null, why: i >= 0 ? `only at #${i + 1} (${label(run.results[i])}); first ${TOP}: ${seen}` : `not in the list; first ${TOP}: ${seen}` }
}

export interface WorldCase {
  id: string
  query: string
  spot: number
  /** URL asked → the JSON body that came back. */
  responses: Record<string, unknown>
}

export interface WorldFixture {
  recorded: string
  userAgent: string
  note: string
  cases: WorldCase[]
}

export const worldQueries = (): { id: string; query: string; spot: number }[] =>
  WORLD_SPOTS.flatMap((s, i) => [
    { id: `w${i + 1}`, query: s.bare, spot: i },
    { id: `c${i + 1}`, query: s.withCountry, spot: i },
  ])
