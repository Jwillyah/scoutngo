/*
 * WHICH STATIONS "STATION NOW" ASKS, IN WHAT ORDER (Batch SIMPLE-8d-0,
 * Section 2; 12 Dec 4:06 PM, /api/metar → 502 and the Sky page said "no
 * report in the last 75 min" with KORF 8 km away). One station was asked and
 * its failure was the answer. Now: the nearest (within nearestKm, the
 * existing STATION_SKY_KM rule), then the next NEXT_COUNT nearest within
 * NEXT_KM (30 mi); after them, the model, and the screen says so.
 *
 * Arithmetic only: the distances are computed here, nearest first, never
 * taken from the order a service lists its stations in.
 */
import { distanceMeters, type LatLon } from './geo.ts'

export const NEXT_COUNT = 2
/** 30 statute miles, in km. */
export const NEXT_KM = 30 * 1.609344

export function stationChain(venue: LatLon, stations: readonly { id: string; at: LatLon | null }[], nearestKm: number): string[] {
  const seen = new Set<string>()
  const near = stations
    .flatMap((s) => (s.at === null || seen.has(s.id) ? [] : (seen.add(s.id), [{ id: s.id, km: distanceMeters(venue, s.at) / 1000 }])))
    .sort((a, b) => a.km - b.km)
  const first = near[0]
  if (first === undefined || first.km > nearestKm) return []
  return [first.id, ...near.slice(1).filter((s) => s.km <= NEXT_KM).slice(0, NEXT_COUNT).map((s) => s.id)]
}
