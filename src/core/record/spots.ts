/*
 * THE PUBLIC RECORD'S SPOTS (LEDGER-0, docs/batches/batch-ledger0.md). Six
 * public places, fixed by the batch, never a user's pin. Five come from the
 * app's own lists (src/data/surfSpots.ts, src/data/bestSkySpots.ts), looked up
 * by id so the record and the app can never disagree about where a spot is.
 *
 * LBI is in neither app list. It is a record-only entry, here and nowhere in
 * the app: Ship Bottom on Long Beach Island, NJ, at the coordinate and facing
 * of the public Ship Bottom surf cam in src/data/coastCams.ts
 * (nj-long-beach-island-ship-bottom), rounded to 2 decimals.
 */
import type { LatLon } from '../geo.ts'
import { STARTER_SPOTS } from '../../data/bestSkySpots.ts'
import { SURF_SPOTS } from '../../data/surfSpots.ts'

export interface RecordSpot {
  /** The record's own short id, used in file names. */
  id: string
  name: string
  at: LatLon
  /** Which way the spot looks, degrees true. */
  facing: number
  /** Surf is frozen and graded here. */
  surf: boolean
  /** Where the spot came from: an app list id, or "record-only". */
  from: string
}

const surf = (id: string, recordId: string, name: string): RecordSpot => {
  const s = SURF_SPOTS.find((x) => x.id === id)
  if (s === undefined) throw new Error(`record spot ${recordId}: ${id} is not in the app's surf spots`)
  return { id: recordId, name, at: s.at, facing: s.facing, surf: true, from: `surfSpots:${id}` }
}

const sky = (id: string, recordId: string, name: string): RecordSpot => {
  const s = STARTER_SPOTS.find((x) => x.id === id)
  if (s === undefined) throw new Error(`record spot ${recordId}: ${id} is not in the app's sky spots`)
  return { id: recordId, name, at: s.at, facing: s.facing, surf: false, from: `bestSkySpots:${id}` }
}

export const RECORD_SPOTS: readonly RecordSpot[] = [
  surf('vb-1st-street-jetty', '1st-st-jetty', '1st St Jetty'),
  surf('sandbridge', 'sandbridge', 'Sandbridge'),
  sky('lynnhaven-inlet', 'lynnhaven', 'Lynnhaven'),
  surf('kitty-hawk-pier', 'kitty-hawk', 'Kitty Hawk'),
  surf('outer-banks-pier', 'obx-pier', 'Outer Banks Pier'),
  { id: 'lbi', name: 'LBI', at: { lat: 39.64, lon: -74.18 }, facing: 120, surf: true, from: 'record-only' },
]

export const recordSpot = (id: string): RecordSpot | null => RECORD_SPOTS.find((s) => s.id === id) ?? null

/** A sky call is frozen only where the spot's view faces the sun: within this of its azimuth (SIMPLE-8d-2c 1). */
export const SKY_FACING_DEG = 60

export function facesSun(facing: number, sunAzimuthDeg: number): boolean {
  const d = Math.abs((((facing - sunAzimuthDeg) % 360) + 540) % 360 - 180)
  return d <= SKY_FACING_DEG
}
