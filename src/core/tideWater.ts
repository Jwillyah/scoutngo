import { distanceMeters, type LatLon } from './geo.ts'
import { nearestStations, openCoastFirst, STATION_LOCAL_KM, type NearestStation, type TideStation } from './tide.ts'

/*
 * THE STATION ON THE SAME WATER (SIMPLE-7b, item 4; SIMPLE-5 addendum D3,
 * "pick by nearest station on the same water body as the spot, and say which
 * water"). 8 Dec: "near Norfolk" read "Buchanan Creek entrance", a creek off
 * Lynnhaven Bay, when the harbour's own station is Sewells Point (8638610).
 *
 * WHICH WATER A STATION IS ON is NOAA's own answer, not a guess from its
 * name: every subordinate station in NOAA's list carries `reference_id`, the
 * reference station its tide is predicted from, and NOAA picks the reference
 * on the same water (Norfolk and Craney Island from Sewells Point; Buchanan
 * Creek, Little Creek and Lynnhaven from the Bay Bridge Tunnel; Virginia
 * Beach, Rudee Inlet entrance, Cape Henry and Sandbridge from Duck, on the
 * ocean). A reference station is its own water.
 *
 * WHAT EACH WATER IS CALLED, and whether its reference is the station a spot
 * on it reads, is the small table below: a fact about each reference station,
 * written once, never a case for one spot.
 *
 *   reads  true: the reference is the water's standard station and a spot
 *          on that water reads it when it is within STATION_LOCAL_KM
 *          (Sewells Point for Hampton Roads). false: the subordinates are
 *          creeks and inlets with their own published offsets, or the
 *          reference is far off (Duck, 100 km from Virginia Beach), and the
 *          nearest station on the water stays the one read.
 *
 * The rule, after the open coast first (src/core/tide.ts openCoastFirst):
 *   1. the spot's water is the nearest station's water;
 *   2. when that water's reference `reads`, and is local, it goes first;
 *   3. then the stations on the same water, nearest first, then the rest
 *      (the fallbacks when a station publishes nothing).
 * A station NOAA gave no reference for, on a water not in the table, keeps
 * the order it had: no water, no reordering, no word.
 */

export type TideWater = 'harbor' | 'bay' | 'ocean'

export interface WaterOfReference {
  water: TideWater
  /** The water's name, for the report and tests ("Hampton Roads"). */
  name: string
  /** The station's short name for the page ("Sewells Point", not "HAMPTON ROADS (Sewells Point)"). */
  label: string
  reads: boolean
}

/** NOAA reference stations by id: the water their tides are predicted on. */
export const REFERENCE_WATER: Readonly<Record<string, WaterOfReference>> = {
  '8638610': { water: 'harbor', name: 'Hampton Roads', label: 'Sewells Point', reads: true },
  '8638863': { water: 'bay', name: 'Chesapeake Bay', label: 'Chesapeake Bay Bridge Tunnel', reads: false },
  '8651370': { water: 'ocean', name: 'Atlantic', label: 'Duck', reads: false },
}

/** The reference a station's tide is predicted from: NOAA's reference_id, or the station itself. */
export const familyOf = (s: TideStation): string => s.referenceId ?? s.id

/** The water a station is on, or null when its reference is not in the table. */
export const waterOf = (s: TideStation): WaterOfReference | null => REFERENCE_WATER[familyOf(s)] ?? null

/** The station's name on the page: the table's short name for a reference in it, else NOAA's. */
export const stationLabel = (s: TideStation): string => REFERENCE_WATER[s.id]?.label ?? s.name

/**
 * The candidates (nearest first, open coast first) in the order to try them:
 * the water's reading station first when it `reads` and is local, then the
 * same water, then the rest. `all` is NOAA's whole list, so the reference is
 * found even when it is not among the few nearest.
 */
export function sameWaterOrder(spotDistanceKm: (s: TideStation) => number, candidates: readonly NearestStation[], all: readonly TideStation[]): NearestStation[] {
  const first = candidates[0]
  if (first === undefined) return []
  const water = waterOf(first.station)
  if (water === null) return [...candidates]
  const family = familyOf(first.station)
  const out: NearestStation[] = []
  if (water.reads && first.station.id !== family) {
    const ref = all.find((s) => s.id === family)
    if (ref !== undefined) {
      const distanceKm = spotDistanceKm(ref)
      if (distanceKm <= STATION_LOCAL_KM) out.push({ station: ref, distanceKm, proximity: 'local' })
    }
  }
  const taken = new Set(out.map((c) => c.station.id))
  const rest = candidates.filter((c) => !taken.has(c.station.id))
  return [...out, ...rest.filter((c) => familyOf(c.station) === family), ...rest.filter((c) => familyOf(c.station) !== family)]
}

/** How many of the nearest are looked at before the order is made (the reference is looked up in the whole list). */
export const ORDER_POOL = 6

/** The one station order for a spot, for every screen that reads a tide: nearest, open coast first, then the same water (above). */
export function tideStationOrder(from: LatLon, stations: readonly TideStation[], count: number): NearestStation[] {
  const near = openCoastFirst(nearestStations(from, [...stations], Math.max(count, ORDER_POOL)))
  return sameWaterOrder((s) => distanceMeters(from, s.at) / 1000, near, stations).slice(0, count)
}
