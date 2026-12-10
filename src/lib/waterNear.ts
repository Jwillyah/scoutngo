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

/*
 * SIMPLE-8b, 1.9 BUG: the beach the wind's side is said against, on every
 * screen: an ocean beach's facing; a bay or a sound (side 'enclosed') has no
 * beach side (the Wind page says On the water there), nor has inland. The
 * Wind page (spotWater) and the map's readout and stat strip (src/components/
 * PlanMode.tsx) both read it here.
 */
export function oceanFacing(coast: Awaited<ReturnType<typeof coastFacing>>): number | null {
  return coast === 'unavailable' || coast === 'inland' || coast.side === 'enclosed' ? null : coast.facing
}

export async function spotWater(venue: LatLon): Promise<SpotWater> {
  const coast = await coastFacing(venue)
  if (coast === 'unavailable') return { kind: 'unknown' }
  if (coast !== 'inland') {
    const ocean = oceanFacing(coast)
    return ocean === null ? { kind: 'bay', facing: coast.facing } : { kind: 'ocean', facing: ocean }
  }
  const m = await metresToWater(venue, WATER_NEAR_M, INLAND)
  if (m === 'unavailable') return { kind: 'unknown' }
  return m === null ? { kind: 'none' } : { kind: 'lake', metres: m }
}
