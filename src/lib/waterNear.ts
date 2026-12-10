import { destinationPoint, type LatLon } from '../core/geo.ts'
import { COAST_ZOOM, coastFacing, waterTestAround } from './coast.ts'

/*
 * WHICH WATER THE WIND PAGE'S CARD IS ABOUT (SIMPLE-8, 4.12). An ocean beach
 * gets "At the beach" (the side of the wind to it); a bay or a sound
 * (src/lib/coast.ts coastFacing, side 'enclosed'), a lake or a river within
 * WATER_NEAR_M gets "On the water" (glassy, ripples, choppy); nowhere near
 * water, no card. Everything from the map's own vector tiles (OpenFreeMap's
 * `water` layer, cached on the phone, the tiles the beach facing already
 * reads): no new host, and the spot never leaves the phone.
 */
export const WATER_NEAR_M = 1000
/** OpenMapTiles water classes that are not the sea. */
const INLAND: ReadonlySet<string> = new Set(['lake', 'river', 'pond', 'dock'])

export type SpotWater = { kind: 'ocean'; facing: number } | { kind: 'bay'; facing: number } | { kind: 'lake'; metres: number } | { kind: 'none' } | { kind: 'unknown' }

/** Metres to the nearest water of `classes` within `withinM`, 0 on it; null with none; 'unavailable' without the tiles. */
export async function metresToWater(venue: LatLon, withinM: number, classes: ReadonlySet<string>): Promise<number | null | 'unavailable'> {
  const test = await waterTestAround(venue, withinM + 200, COAST_ZOOM, classes)
  if (test === null) return 'unavailable'
  if (test(venue)) return 0
  let best: number | null = null
  for (let b = 0; b < 360; b += 6) {
    for (let m = 50; m <= withinM && (best === null || m < best); m += 50) {
      if (test(destinationPoint(venue, b, m))) {
        best = m
        break
      }
    }
  }
  return best
}

export async function spotWater(venue: LatLon): Promise<SpotWater> {
  const coast = await coastFacing(venue)
  if (coast === 'unavailable') return { kind: 'unknown' }
  if (coast !== 'inland') return coast.side === 'enclosed' ? { kind: 'bay', facing: coast.facing } : { kind: 'ocean', facing: coast.facing }
  const m = await metresToWater(venue, WATER_NEAR_M, INLAND)
  if (m === 'unavailable') return { kind: 'unknown' }
  return m === null ? { kind: 'none' } : { kind: 'lake', metres: m }
}
