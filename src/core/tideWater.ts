import { distanceMeters, type LatLon } from './geo.ts'
import { shortStationName } from './weatherMapRoute.ts'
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
 *   4. a station at a water's mouth goes after the next local station on its
 *      water, unless the spot is at the mouth (MOUTH_STATIONS, below).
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

/*
 * A TIDE STATION'S NAME ON A NARROW LINE (SIMPLE-8d-1e 4; Jwilly, 20 Dec):
 * the plan strip's "Tide · Chesapeake Bay Bridge Tunnel" ran off at 390 px.
 * At most TIDE_STATION_MAX characters, by rules, each tried only while the
 * name is still too long: as it stands; then the readout card's short name
 * (src/core/weatherMapRoute.ts shortStationName: the bracket and what follows
 * a comma go, "Lynnhaven Inlet, Virginia Pilots Dock" is "Lynnhaven Inlet");
 * then leading words while two or more stay ("Chesapeake Bay Bridge Tunnel"
 * is "Bay Bridge Tunnel"); last a cut at a word with "…". The full name is a
 * tap away: the chip opens the Tide page, whose Station row is stationLabel's,
 * uncut, and the chip's spoken words keep it too.
 */
export const TIDE_STATION_MAX = 20
export function tideStationShort(name: string, max: number = TIDE_STATION_MAX): string {
  let n = name.replace(/\s+/g, ' ').trim()
  if (n.length <= max) return n
  n = shortStationName(n)
  if (n.length <= max) return n
  const words = n.split(' ')
  while (words.length > 2 && words.join(' ').length > max) words.shift()
  n = words.join(' ')
  if (n.length <= max) return n
  const cut = n.slice(0, max - 1)
  const at = cut.lastIndexOf(' ')
  return `${(at > 0 ? cut.slice(0, at) : cut).trim()}…`
}

/*
 * SIMPLE-8d-2c, 3 (truth log 21 Dec: the Home Tide tile said "High 7:40p" near Norfolk and did not say from
 * where). The Tide tile names its station in its head row, beside "TIDE", where a two-to-a-row tile at 375 px
 * leaves about 14 letters; the same rules as the plan chip, shorter. The whole name is on the Tide page the tile
 * opens, and in the tile's spoken words.
 */
export const HOME_TIDE_STATION_MAX = 14
/*
 * The chip's rule drops LEADING words ("Chesapeake Bay Bridge Tunnel" is "Bay Bridge Tunnel"); at 14 letters
 * that made "Buchanan Creek entrance" "Creek entrance", which names no place. The tile keeps the name's head:
 * a reference in the table says its own short name, else the readout's short name (the bracket and what
 * follows a comma go), then trailing words go while one stays ("Buchanan Creek", "Lynnhaven"), last a cut.
 */
const HOME_SHORT: Readonly<Record<string, string>> = { '8638863': 'Bay Bridge' }
export const homeTideStation = (s: TideStation): { short: string; full: string } => {
  const full = stationLabel(s)
  const own = HOME_SHORT[s.id]
  if (own !== undefined) return { short: own, full }
  const words = shortStationName(full.replace(/\s+/g, ' ').trim()).split(' ')
  while (words.length > 1 && words.join(' ').length > HOME_TIDE_STATION_MAX) words.pop()
  const n = words.join(' ')
  return { short: n.length <= HOME_TIDE_STATION_MAX ? n : `${n.slice(0, HOME_TIDE_STATION_MAX - 1)}…`, full }
}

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

/*
 * A STATION AT A WATER'S MOUTH (SIMPLE-8, 4.11). On 9 Dec Surfline's North
 * End said high 7:31a 4.1 ft, low 1:58p 0.4 ft; ours said 7:51a and 2:22p:
 * Cape Henry (8638999), the nearest station to North End at 3.9 km, sits on
 * the cape at the Chesapeake's mouth, where the tide comes about 20 min after
 * the ocean front. NOAA's own predictions that day (hilo, MLLW):
 *
 *   8638999 Cape Henry       H 7:51a 3.55   L 2:22p 0.18   3.9 km from North End
 *   8639168 Virginia Beach   H 7:35a 3.95   L 2:02p 0.21   6.3 km
 *   8639208 Rudee Inlet ent. H 7:22a 3.73   L 1:48p 0.17
 *
 * Virginia Beach is 4 min from Surfline's North End; Cape Henry 20. Both are
 * on the ocean's water (Duck's family), so the same-water rule kept the
 * nearest. A station at a mouth reads only for a spot within MOUTH_READS_KM of
 * it; further off, the next station on the same water that is local goes
 * first. A fact about the station, written once, never a case for one spot.
 */
export const MOUTH_STATIONS: Readonly<Record<string, string>> = {
  '8638999': 'Chesapeake Bay mouth',
}
export const MOUTH_READS_KM = 2

/** The order with a mouth station put after the first local same-water station that is not one, when the spot is not at the mouth itself. */
export function mouthLast(order: readonly NearestStation[]): NearestStation[] {
  const first = order[0]
  if (first === undefined || MOUTH_STATIONS[first.station.id] === undefined || first.distanceKm <= MOUTH_READS_KM) return [...order]
  const family = familyOf(first.station)
  const k = order.findIndex((c) => c !== first && familyOf(c.station) === family && MOUTH_STATIONS[c.station.id] === undefined && c.distanceKm <= STATION_LOCAL_KM)
  if (k < 0) return [...order]
  return [order[k], ...order.filter((_, j) => j !== k)]
}

/** How many of the nearest are looked at before the order is made (the reference is looked up in the whole list). */
export const ORDER_POOL = 6

/** The one station order for a spot, for every screen that reads a tide: nearest, open coast first, then the same water (above). */
export function tideStationOrder(from: LatLon, stations: readonly TideStation[], count: number): NearestStation[] {
  const near = openCoastFirst(nearestStations(from, [...stations], Math.max(count, ORDER_POOL)))
  return mouthLast(sameWaterOrder((s) => distanceMeters(from, s.at) / 1000, near, stations)).slice(0, count)
}
