/*
 * IS THIS SPOT ONE OF YOURS (Batch SIMPLE-5, Section 5.2: saved spots, the ☆
 * on the home). A saved spot within SAVED_HERE_M of the home's spot is this
 * one: the ☆ shows ★ and a tap takes that one out. Nothing leaves the phone.
 */
import { distanceMeters, type LatLon } from './geo.ts'

export const SAVED_HERE_M = 150

/** The id of the saved spot at `at`, the nearest within SAVED_HERE_M; null when none (or no spot). */
export function savedHere(spots: readonly { id: string; venue: { latitude: string; longitude: string } }[], at: LatLon | null): string | null {
  if (at === null) return null
  let best: { id: string; m: number } | null = null
  for (const s of spots) {
    const p = { lat: Number(s.venue.latitude), lon: Number(s.venue.longitude) }
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue
    const m = distanceMeters(at, p)
    if (m <= SAVED_HERE_M && (best === null || m < best.m)) best = { id: s.id, m }
  }
  return best?.id ?? null
}
