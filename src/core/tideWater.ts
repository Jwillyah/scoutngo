import { distanceMeters, type LatLon } from './geo.ts'
import { shortStationName } from './weatherMapRoute.ts'
import { STARTER_SPOTS, type StarterSpot } from '../data/bestSkySpots.ts'
import { SURF_SPOTS } from '../data/surfSpots.ts'
import { inlandWaterName, nearestStations, stationProximity, openCoastFirst, STATION_LOCAL_KM, type NearestStation, type TideStation } from './tide.ts'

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

/*
 * AN OCEAN SPOT READS AN OPEN-COAST STATION (SIMPLE-8d-2f 4d; Jwilly, 8d-2e
 * section 0: "Ocean spots use an open-coast tide station. Harbor or inland
 * pins may use their harbor station, named"; measurements/2026-12-22-tide-
 * norfolk.md: the Buchanan Creek entrance's high is 2 h 45 min after NOAA's
 * Virginia Beach ocean station).
 *
 * AN OCEAN SPOT (SIMPLE-8d-2g 4d; Jwilly, 23 Dec: "a spot whose beach faces
 * open ocean, from the beach-facing data we already have (surf spots and
 * E-facing beaches). Spots inside a bay, inlet or river are harbor
 * spots."), decided on the phone from shipped data, no request:
 *   - within OCEAN_SPOT_M of a surf spot (src/data/surfSpots.ts: every one is
 *     an ocean beach, its facing the coastline's), or
 *   - within OCEAN_SPOT_M of a starter beach on the water (src/data/
 *     bestSkySpots.ts) whose view faces east, OCEAN_FACING_FROM to
 *     OCEAN_FACING_TO: VB Pier 100, Rudee Inlet 110, Sandbridge 100, Ft Story
 *     45. Lynnhaven Inlet 250, Lesner Bridge 270, Chic's Beach 330, First
 *     Landing 300, Crab Creek 220 and Back Bay 270 face the bay, the inlet or
 *     the sound: harbour spots.
 * Every other pin is a harbour spot and keeps the order above: its harbour or
 * creek station, named on the tile (homeTideStation) and the Tide page. (The
 * shipped beaches are the Virginia and North Carolina ocean coast, where the
 * open ocean is to the east.)
 *
 * AN OPEN-COAST STATION: on the open ocean's water (REFERENCE_WATER 'ocean',
 * Duck's family), or, on a water the table does not know, a name that says
 * no inland water (src/core/tide.ts inlandWaterName). Never one on a bay or
 * harbour family. For an ocean spot the nearest such station that is local
 * goes first, when it is within OCEAN_PULL_KM of the nearest station: an
 * ocean spot with a creek station much nearer than any ocean one is not sent
 * 12 km off.
 */
export const OCEAN_PULL_KM = 6
/** A spot this close to a shipped ocean beach is that beach (src/lib/coast.ts SPOT_SNAP_M, the surf spots' own snap). */
export const OCEAN_SPOT_M = 500
/** An east-facing starter beach: its view's bearing within 60° of due east. */
export const OCEAN_FACING_FROM = 30
export const OCEAN_FACING_TO = 150

/** The spot is an ocean spot (above): a surf spot, or an east-facing starter beach on the water. */
export function isOceanSpot(at: LatLon, surf: readonly { at: LatLon }[] = SURF_SPOTS, starters: readonly StarterSpot[] = STARTER_SPOTS): boolean {
  const near = (p: LatLon) => distanceMeters(at, p) <= OCEAN_SPOT_M
  return surf.some((s) => near(s.at)) || starters.some((s) => s.water && s.facing >= OCEAN_FACING_FROM && s.facing <= OCEAN_FACING_TO && near(s.at))
}

/** On the open ocean's water: Duck's family, or a water the table does not know with no inland word in its name. */
export function openCoastStation(s: TideStation): boolean {
  const w = waterOf(s)
  return w !== null ? w.water === 'ocean' : !inlandWaterName(s.name)
}

/** The order with the nearest local open-coast station first, for an ocean spot. */
export function oceanFirst(order: readonly NearestStation[]): NearestStation[] {
  const first = order[0]
  if (first === undefined || openCoastStation(first.station)) return [...order]
  const k = order.findIndex((c) => openCoastStation(c.station) && c.distanceKm <= STATION_LOCAL_KM && c.distanceKm <= first.distanceKm + OCEAN_PULL_KM)
  if (k < 0) return [...order]
  return [order[k], ...order.filter((_, j) => j !== k)]
}

/*
 * RUDEE INLET AND BACK BAY (SIMPLE-8d-2h step 1; Jwilly, run 23 Dec):
 *   - Rudee Inlet reads its own CO-OPS prediction station, Rudee Inlet
 *     entrance (8639208), when NOAA's station list has it; else the Virginia
 *     Beach station (8639168), said as "using Virginia Beach tide".
 *   - Back Bay has no tide card: "Back Bay: almost no tide, water level
 *     follows the wind." (a sound behind the barrier, wind-driven).
 * The spot is the starter beach (src/data/bestSkySpots.ts) within OCEAN_SPOT_M.
 */
export const RUDEE_OWN_STATION = '8639208'
export const VB_STATION = '8639168'
export const RUDEE_BORROWED_WORDS = 'using Virginia Beach tide'
export const BACK_BAY_TIDE_LINE = 'Back Bay: almost no tide, water level follows the wind.'
const starterNear = (id: string, at: LatLon, starters: readonly StarterSpot[] = STARTER_SPOTS) => {
  const s = starters.find((x) => x.id === id)
  return s !== undefined && distanceMeters(at, s.at) <= OCEAN_SPOT_M
}
/** Back Bay's one line in the tide card's place; null for every other spot. */
export const noTideLine = (at: LatLon): string | null => (starterNear('back-bay', at) ? BACK_BAY_TIDE_LINE : null)
/** "using Virginia Beach tide" when Rudee Inlet reads the Virginia Beach station (its own was not in the list); else null. */
export const borrowedTideWords = (at: LatLon, stationId: string): string | null => (starterNear('rudee-inlet', at) && stationId === VB_STATION ? RUDEE_BORROWED_WORDS : null)
/** Rudee Inlet's station first: its own when listed, else Virginia Beach's; every other spot's order as it is. */
export function rudeeFirst(at: LatLon, order: readonly NearestStation[], stations: readonly TideStation[]): NearestStation[] {
  if (!starterNear('rudee-inlet', at)) return [...order]
  const pick = stations.find((s) => s.id === RUDEE_OWN_STATION) ?? stations.find((s) => s.id === VB_STATION)
  if (pick === undefined) return [...order]
  const first = order.find((c) => c.station.id === pick.id) ?? ((km: number) => ({ station: pick, distanceKm: km, proximity: stationProximity(km) }))(distanceMeters(at, pick.at) / 1000)
  return [first, ...order.filter((c) => c.station.id !== pick.id)]
}

/**
 * The one station order for a spot, for every screen that reads a tide: nearest, open coast first, then the same
 * water (above). `ocean`: the spot is an ocean spot (above, isOceanSpot of `from` unless said); its first station is an
 * open-coast one when one is near. Every caller (useTide, the saved month, the venue pack, special light) gets the same order.
 */
export function tideStationOrder(from: LatLon, stations: readonly TideStation[], count: number, ocean = isOceanSpot(from)): NearestStation[] {
  const near = openCoastFirst(nearestStations(from, [...stations], Math.max(count, ORDER_POOL)))
  const order = mouthLast(sameWaterOrder((s) => distanceMeters(from, s.at) / 1000, near, stations))
  return rudeeFirst(from, ocean ? oceanFirst(order) : order, stations).slice(0, count)
}

/*
 * THE SURF SPOT'S OWN OPEN-COAST STATION (POLISH-3b, 4; 25 Dec 11:40, a pin
 * near Norfolk: the Surf page for Virginia Beach said the Buchanan Creek
 * entrance's times, because it asked the tide at the pin). The Surf page,
 * and a Surf home's Tide tile, read the surf beach's open-coast station and
 * nothing else: the order above with every station that is not on the open
 * coast taken out (openCoastStation). None in the pool of the nearest: the
 * nearest open-coast stations in the whole list. Never a creek, a bay or a
 * harbour, whatever is nearer.
 */
export function openCoastOrder(from: LatLon, stations: readonly TideStation[], count: number): NearestStation[] {
  const own = tideStationOrder(from, stations, ORDER_POOL, true).filter((c) => openCoastStation(c.station))
  if (own.length > 0) return own.slice(0, count)
  return nearestStations(from, stations.filter(openCoastStation), count)
}
