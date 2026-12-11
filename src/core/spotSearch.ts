/*
 * SEARCH v2 (Batch Map, Section 2; board docs/mockups/SearchV2.png). 9 Nov:
 * "First st outer banks" found "Outer Banks, Meridian Idaho", a restaurant
 * and a hospital, and never 1st Street, Kill Devil Hills.
 *
 *   normalise   "first" and "1st", "st" and "street", "ave" and "avenue",
 *               apostrophes dropped ("jennettes" is "Jennette's")
 *   region      "outer banks", "obx" and the like are a filter on where, not
 *               words to match ("first st outer banks" is "1st st" there)
 *   order       our own spots (src/data/surfSpots.ts) first; then beaches,
 *               beach accesses, surf spots and piers from OpenStreetMap; then
 *               towns; businesses only when the words look like one
 *   distance    sorted on the phone, from the current spot: only the typed
 *               words ever go to a geocoder
 *   typos       one letter off in a word of four or more, two in eight or more
 */
import { compassPoint } from './field.ts'
import { distanceMeters, type LatLon } from './geo.ts'
import { REGIONS, SURF_SPOTS, type SurfSpot } from '../data/surfSpots.ts'
import { STARTER_SPOTS } from '../data/bestSkySpots.ts'
import { EXTRA_SPOTS, STARTER_ALIASES } from '../data/searchSpots.ts'
import type { SpotIn } from './bestSky.ts'
import { findLocal, type Candidate, type Found } from './spotFind.ts'
import { parsePlaceQuery, typeLabel, type PlaceQuery } from './placeQuery.ts'
import { fold } from './worldPlace.ts'
import { nicknameOf } from './placeNicknames.ts'

const ORDINAL: Record<string, string> = { first: '1st', second: '2nd', third: '3rd', fourth: '4th', fifth: '5th', sixth: '6th', seventh: '7th', eighth: '8th', ninth: '9th', tenth: '10th' }
const SAME: Record<string, string> = { street: 'st', avenue: 'ave', road: 'rd', drive: 'dr', north: 'n', south: 's', east: 'e', west: 'w', beach: 'beach', saint: 'st', mount: 'mt', point: 'pt', fishing: 'fishing' }
/** Words that only say "a place": dropped from matching. */
const FILLER = new Set(['the', 'at', 'in', 'near', 'nc', 'va', 'sc', 'of'])
/** Words that make a query look like a business: only then are businesses shown. */
const BUSINESS = new Set(['restaurant', 'cafe', 'coffee', 'bar', 'grill', 'pizza', 'hotel', 'motel', 'inn', 'shop', 'store', 'surf shop', 'rentals', 'rental', 'market', 'pub', 'brewery', 'hospital', 'clinic', 'pharmacy', 'gas', 'station', 'bank', 'church', 'school', 'deli', 'bakery', 'diner', 'tavern', 'outfitters'])

/** One word, as the search compares it. */
export function canonWord(w: string): string {
  /* H11: accents off for matching: "Nazaré" is "nazare" (src/core/worldPlace.ts). */
  const x = fold(w).toLowerCase().replace(/['’`.]/g, '')
  return ORDINAL[x] ?? SAME[x] ?? x
}

export const words = (s: string): string[] =>
  fold(s)
    .toLowerCase()
    .replace(/['’`]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w !== '')
    .map(canonWord)

export interface Query {
  words: string[]
  region: (typeof REGIONS)[number] | null
  business: boolean
  /** What goes to the geocoder: the typed words, the region's words left out. */
  geocoderText: string
}

export function parseQuery(raw: string): Query {
  /* H11: letters outside a-z are letters, not word breaks: "Nazaré" went to the geocoders as "nazar". */
  let text = ` ${raw.toLowerCase().replace(/['’`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `
  let region: Query['region'] = null
  for (const r of REGIONS) {
    for (const phrase of r.words) {
      const at = text.indexOf(` ${phrase} `)
      /* A region is a filter only beside other words: "virginia beach" alone is the town. */
      if (at >= 0 && text.trim() !== phrase) {
        region = r
        text = `${text.slice(0, at)} ${text.slice(at + phrase.length + 1)}`
      }
    }
  }
  const ws = words(text).filter((w) => !FILLER.has(w))
  const business = ws.some((w) => BUSINESS.has(w))
  return { words: ws, region, business, geocoderText: text.replace(/\s+/g, ' ').trim() }
}

/** Edit distance with a swapped pair counted as one ("peir" is "pier"), small words only. */
function editDistance(a: string, b: string): number {
  if (a === b) return 0
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j += 1) d[0][j] = j
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[a.length][b.length]
}

/** Does a query word match a name word: equal, a prefix (the last word, being typed), or a typo away. */
export function wordMatches(q: string, n: string, last: boolean): boolean {
  if (q === n) return true
  if (last && q.length >= 2 && n.startsWith(q)) return true
  /* "jennettes" is "Jennette's" said as people type it: a trailing s either way. */
  if (q.replace(/s$/, '') === n.replace(/s$/, '')) return true
  const allowed = q.length >= 8 ? 2 : q.length >= 4 ? 1 : 0
  return allowed > 0 && Math.abs(q.length - n.length) <= allowed && editDistance(q, n) <= allowed
}

/** 0 when every query word is in the name (in any order), else how many are missing. */
export function missing(query: readonly string[], name: string): number {
  const nw = words(name)
  return query.filter((q, i) => !nw.some((n) => wordMatches(q, n, i === query.length - 1))).length
}

const inBox = (at: LatLon, b: { south: number; west: number; north: number; east: number }) => at.lat >= b.south && at.lat <= b.north && at.lon >= b.west && at.lon <= b.east

/* Batch SIMPLE-1, Section 2: 'address' (a house the geocoder found by its number) and 'place' (a named park, garden or refuge). */
export type Group = 'address' | 'spot' | 'beach' | 'town' | 'place' | 'business' | 'other'

export interface Result {
  id: string
  name: string
  /** "Kill Devil Hills, NC" */
  where: string
  at: LatLon
  group: Group
  /** "faces ESE", "pier", or null. */
  note: string | null
  /** What kind of place a geocoder's row is ("Restaurant", "Beach"), or null when it says nothing. Not set for our own spots. */
  type?: string | null
  /** From the current spot, km; null with none. */
  km: number | null
  /** SIMPLE-8b, 1.11: one of our spots, how its words matched (src/core/spotFind.ts findLocal's score: 0 the name, 1 its start, 2 a typo, 3 the words); absent on a geocoder's row. */
  match?: number
  /** SIMPLE-8b, 1.11: a geocoder's row, rankResults' own tier (H11: -1 a place known the world over typed exactly, then 0 a city … 5 a hamlet or a business typed exactly, 10 the rest). */
  rank?: number
}

const faces = (deg: number) => `faces ${compassPoint(deg)}`

/** A surf spot as the fuzzy match reads it (Batch 3D, Section 2). */
export function surfCandidate(s: SurfSpot): Candidate {
  return { id: s.id, name: s.name, aliases: s.aliases, where: [s.town, s.state].filter((x) => x !== '').join(', '), at: s.at, note: s.kind === 'pier' ? 'pier' : faces(s.facing), source: 'spot' }
}

/**
 * Everything the phone knows by name besides the surf spots: your saved
 * spots, the starter list with its aliases, the places in no list, and the
 * map's spots already cached here (Batch 3D, Section 2).
 */
export function localPool(saved: readonly { id: string; name: string; at: LatLon }[], osm: readonly SpotIn[]): Candidate[] {
  return [
    ...saved.map((s): Candidate => ({ id: `saved-${s.id}`, name: s.name, aliases: [], where: '', at: s.at, note: 'your spot', source: 'saved' })),
    ...STARTER_SPOTS.map((s): Candidate => ({ id: s.id, name: s.name, aliases: STARTER_ALIASES[s.id] ?? [], where: 'Virginia Beach, VA', at: s.at, note: faces(s.facing), source: 'starter' })),
    ...EXTRA_SPOTS.map((s): Candidate => ({ id: s.id, name: s.name, aliases: s.aliases, where: s.where, at: s.at, note: s.facing === null ? null : faces(s.facing), source: 'starter' })),
    ...osm.map((s): Candidate => ({ id: s.id, name: s.name, aliases: [], where: '', at: s.at, note: s.kind ?? 'on the map', source: 'osm' })),
  ]
}

/**
 * Our own spots that match, best match first (src/core/spotFind.ts: fuzzy,
 * aliases, plurals, two typos), inside the region when one was said. `extra`
 * is the rest of what the phone has: the starter list, your saved spots and
 * the map's cached spots.
 */
export function ownSpots(q: Query, from: LatLon | null, spots: readonly SurfSpot[] = SURF_SPOTS, extra: readonly Candidate[] = []): Result[] {
  if (q.words.length === 0) return []
  const pool = [...extra, ...spots.map(surfCandidate)].filter((c) => q.region === null || inBox(c.at, q.region.box))
  return pickerOrder(findLocal(q.geocoderText, pool, from)).map((f) => ({ id: f.candidate.id, name: f.candidate.name, where: f.candidate.where, at: f.candidate.at, group: 'spot' as const, note: f.candidate.note, type: ownType(f.candidate), km: f.km, match: f.score }))
}

/** SIMPLE-8, 4.14: what one of our own spots is, in a word, for the row: a pier, a surf spot, yours, or a recent pick; null when the list does not say. */
export function ownType(c: Pick<Candidate, 'source' | 'note' | 'id'>): string | null {
  if (c.note === 'pier') return 'Pier'
  if (c.source === 'saved') return c.id.startsWith('recent-') ? 'Recent' : 'Your spot'
  return c.source === 'spot' ? 'Surf spot' : null
}

/*
 * THE PICKER'S ORDER (SIMPLE-5, addendum 6, G4). 6 Dec, a fresh install,
 * "beach" typed: every spot with Beach in its name matched on the same rung,
 * and the tie went to the alphabet, so "Atlantic Beach, NC" led the list for
 * a person at Virginia Beach. Within one rung of the match: nearest first
 * when a location was given (once, on the phone); with none, the app's own
 * hand-made spots (src/data/surfSpots.ts, the starter list) before the cams'
 * and the map's, then findLocal's own order. A better match still comes first.
 */
const HAND_MADE = new Set<string>([...SURF_SPOTS.map((s) => s.id), ...STARTER_SPOTS.map((s) => s.id)])
const handRank = (f: Found): number => (f.candidate.source === 'saved' ? 0 : HAND_MADE.has(f.candidate.id) ? 1 : f.candidate.source === 'osm' ? 3 : 2)
export function pickerOrder(found: readonly Found[]): Found[] {
  return found
    .map((f, i) => ({ f, i }))
    .sort((a, b) => Math.floor(a.f.score) - Math.floor(b.f.score) || (a.f.km !== null && b.f.km !== null ? a.f.km - b.f.km : handRank(a.f) - handRank(b.f)) || a.i - b.i)
    .map((x) => x.f)
}

/*
 * ONE WORD THAT ONLY SAYS A KIND OF PLACE (G4): "Beach, North Dakota" is a
 * town literally named Beach, and it was the first answer to "beach". A
 * geocoder's row whose whole name is one such word is hidden unless nothing
 * else matched.
 */
const GENERIC = new Set(['beach', 'beaches', 'park', 'lake', 'pier', 'bay', 'island', 'pt', 'harbor', 'harbour', 'inlet', 'river', 'creek', 'pond', 'shore', 'ocean', 'sea', 'sound', 'cove', 'marina', 'landing', 'dock', 'jetty', 'spring', 'springs', 'falls', 'mountain', 'hill', 'hills', 'valley', 'forest', 'woods', 'city', 'town', 'village', 'surf'])
export const genericOneWord = (name: string): boolean => {
  const w = words(name)
  return w.length === 1 && GENERIC.has(w[0])
}

/** How far a place is from the nearest of `coast`, km; Infinity with none. The US-coast bias when no location was given. */
export function coastKm(at: LatLon, coast: readonly LatLon[]): number {
  let best = Infinity
  for (const c of coast) best = Math.min(best, distanceMeters(at, c) / 1000)
  return best
}

/*
 * THE FILTER TABS (All · Spots · Beaches · Towns), behind PICKER_TABS in the
 * picker. "beach" showed an empty Beaches tab: our own spots, beaches every
 * one, sat in Spots and the tab only looked at OpenStreetMap's beach rows. A
 * spot of ours is a beach for the tab.
 */
export const inChip = (r: Pick<Result, 'group'>, chip: 'all' | Group): boolean => chip === 'all' || r.group === chip || (chip === 'beach' && r.group === 'spot')

/**
 * The query as a geocoder's ROWS are held against it: the name's words, with
 * the town and the category words ("restaurant") left out (src/core/placeQuery.ts).
 * "Zekes restaurant Virginia beach" is "zekes": the row "Zeke's" holds it, and
 * a row "holds" every word of "zekes restaurant" only if the name says "restaurant".
 */
export function rowQuery(q: Query, place: PlaceQuery): Query {
  const w = words(place.nameWords.join(' ')).filter((x) => !FILLER.has(x))
  return { ...q, words: w.length > 0 ? w : q.words, business: q.business || place.categories.length > 0 }
}

/** A geocoder's row, with OpenStreetMap's own class and type. */
export interface GeoRow {
  id: string
  name: string
  where: string
  at: LatLon
  osmKey: string
  osmValue: string
  /** ISO country code as the geocoder said it ("SV"), upper case; absent or "" when it did not say (H11). */
  country?: string
  /**
   * SIMPLE-8, 4.14: a place known the world over, by the gazetteer's own word: Nominatim's
   * importance of 0.6 or more, or the first row of Photon's worldwide answer when it is
   * abroad. "Lisbon" typed at Virginia Beach is Lisbon, Portugal, not Lisbon, Ohio.
   */
  prominent?: boolean
}

/*
 * THE NAME TYPED, EXACTLY (H11). "Raglan" is a town in New Zealand, a village
 * in Wales and a locality in Nevada; "Byron Bay" a town in Australia and a
 * bay in Alaska. A row whose whole name is the words typed (accents off, an
 * s either way) is the name; "Raglan Township" and "Nazareth" are not.
 */
export function exactName(nameWords: readonly string[], name: string): boolean {
  const want = words(nameWords.join(' ')).filter((w) => !FILLER.has(w))
  const got = words(name).filter((w) => !FILLER.has(w))
  return want.length > 0 && want.length === got.length && want.every((w, i) => w.replace(/s$/, '') === got[i].replace(/s$/, ''))
}

/** A row that names a small or a non-place thing: a hamlet, a locality, a street, a bay, a stream, a business. Not the town a person means by the name alone. */
export function minorRow(r: Pick<GeoRow, 'osmKey' | 'osmValue'>): boolean {
  const k = r.osmKey
  const v = r.osmValue
  if (k === 'place') return /^(locality|hamlet|isolated_dwelling|neighbourhood|quarter|farm|square|plot|city_block|allotments)$/.test(v)
  if (k === 'natural') return v !== 'beach'
  return /^(highway|waterway|landuse|building|railway|amenity|shop|office|craft|healthcare|club|power|man_made)$/.test(k) && !(k === 'man_made' && v === 'pier')
}

/** Among rows with the name typed exactly, the bigger place first: a city, a town or a municipality, then a village, then the rest. */
export function placeRank(r: Pick<GeoRow, 'osmKey' | 'osmValue'>): number {
  const k = r.osmKey
  const v = r.osmValue
  if (k === 'place' && v === 'city') return 0
  if ((k === 'place' && /^(town|municipality)$/.test(v)) || (k === 'boundary' && v === 'administrative') || (k === 'natural' && v === 'beach')) return 1
  if (k === 'place' && v === 'village') return 2
  if (k === 'place' && v === 'suburb') return 3
  return minorRow(r) ? 5 : 4
}

/** Which group an OpenStreetMap feature belongs in. */
export function groupOf(r: Pick<GeoRow, 'osmKey' | 'osmValue' | 'name'>): Group {
  const k = r.osmKey
  const v = r.osmValue
  const name = r.name.toLowerCase()
  /* H11: a shop, a club or a house with "surf" in its name is not a beach: "Ericeira Surf & Skate", four shops across Portugal, led the list for "ericeira" as beaches. */
  const trade = /^(amenity|shop|tourism|craft|office|healthcare|club|building)$/.test(k)
  if ((k === 'natural' && v === 'beach') || (k === 'leisure' && v === 'beach_resort') || (k === 'sport' && v === 'surfing') || (k === 'man_made' && v === 'pier') || (!trade && /beach access|surf/.test(name))) return 'beach'
  if ((k === 'place' && /^(city|town|village|hamlet|suburb|neighbourhood|locality|island)$/.test(v)) || (k === 'boundary' && v === 'administrative')) return 'town'
  if (/^(amenity|shop|tourism|craft|office|healthcare|club)$/.test(k)) return 'business'
  return 'other'
}

/**
 * The whole answer: the addresses the geocoder matched by house number (Batch
 * SIMPLE-1, Section 2), our spots, then the geocoders' rows that match every
 * word (inside the region when one was said), grouped, businesses only for a
 * business-like query, each group nearest first, duplicates of our own spots
 * (within 300 m) dropped.
 */
export function rankResults(q: Query, own: readonly Result[], rows: readonly GeoRow[], from: LatLon | null, addresses: readonly GeoRow[] = [], coast: readonly LatLon[] = []): Result[] {
  const km = (at: LatLon) => (from === null ? null : distanceMeters(from, at) / 1000)
  /* The geocoder's own order, the house it matched first: the whole address was typed, so no word or region filter. */
  const fromAddresses: Result[] = addresses.map((r) => ({ id: r.id, name: r.name, where: r.where, at: r.at, group: 'address' as const, note: null, type: 'Address', km: km(r.at) }))
  const fromRows: Result[] = []
  /* G4: rows named only "Beach", "Park": kept aside, shown only when nothing else matched. */
  const generic: Result[] = []
  /* H11: per row kept, 0 for the name typed exactly (then its place rank, a town before a hamlet), 10 otherwise. */
  const tier = new Map<Result, number>()
  for (const r of rows) {
    if (q.region !== null && !inBox(r.at, q.region.box)) continue
    let group = groupOf(r)
    /* Batch SIMPLE-1, Section 2: "Norfolk Botanical Garden" is a garden, no beach, town or business, and was dropped; a named place whose name holds every word is the place asked for. Not a road. */
    if (group === 'other' && r.osmKey !== 'highway' && missing(q.words, r.name) === 0) group = 'place'
    /* Batch 3D, Section 2: a name search is searching for the business: shown when the words are in its name, not only when they look like one. */
    if (group === 'business' && !q.business && missing(q.words, r.name) > 0) continue
    if (group === 'other') continue
    if (missing(q.words, `${r.name} ${group === 'beach' ? '' : r.where}`) > 0 && missing(q.words, r.name) > 0) continue
    /* One place once: a row within 300 m of one of ours, or with one of our names within 5 km (Sandbridge the spot and Sandbridge the village), is ours. */
    const sameName = (o: Result) => words(o.name).join(' ') === words(r.name).join(' ') && distanceMeters(o.at, r.at) < 5000
    /* SIMPLE-8, 4.14: two gazetteers' rows of one name within 1 km are one place (it was 300 m: Photon's and Nominatim's points for one beach sit further apart than that). */
    if (own.some((o) => distanceMeters(o.at, r.at) < 300 || sameName(o)) || fromRows.some((o) => words(o.name).join(' ') === words(r.name).join(' ') && distanceMeters(o.at, r.at) < 1000)) continue
    /* The address's own building, said again by the other gazetteer: once. */
    if (fromAddresses.some((o) => distanceMeters(o.at, r.at) < 50)) continue
    if (generic.some((o) => o.name === r.name && distanceMeters(o.at, r.at) < 300)) continue
    /* SIMPLE-8, 4.14: a place known the world over, with the name typed exactly, before every other row of that name. */
    const rank = exactName(q.words, r.name) ? (r.prominent === true && !minorRow(r) ? -1 : placeRank(r)) : 10
    const row: Result = { id: r.id, name: r.name, where: r.where, at: r.at, group, note: null, type: typeLabel(r.osmKey, r.osmValue), km: km(r.at), rank }
    tier.set(row, rank)
    ;(genericOneWord(r.name) ? generic : fromRows).push(row)
  }
  const order: Group[] = ['spot', 'beach', 'town', 'place', 'business']
  /* G4: nearest the location given once when there is one; with none, nearest the US coast (`coast`, the app's coastal spots); the geocoder's order with neither. */
  const far = (r: Result) => (r.km !== null ? r.km : coast.length > 0 ? coastKm(r.at, coast) : 0)
  /* H11: within a group, the name typed exactly first, the bigger place first among those; then nearest, as before. */
  const near = (a: Result, b: Result) => (tier.get(a) ?? 10) - (tier.get(b) ?? 10) || far(a) - far(b)
  const kept = fromAddresses.length === 0 && own.length === 0 && fromRows.length === 0 ? generic : fromRows
  /* Our own spots keep the match's order (best first); the map's rows go nearest first after them. */
  return [...fromAddresses, ...order.flatMap((g) => [...own.filter((r) => r.group === g), ...kept.filter((r) => r.group === g).sort(near)])]
}

export const GROUP_TITLE: Record<Exclude<Group, 'other'>, string> = { address: 'Addresses', spot: 'Spots', beach: 'Beach accesses', town: 'Towns', place: 'Places', business: 'Businesses' }

/*
 * AN ADDRESS, TYPED (Batch SIMPLE-1, Section 2). 18 Nov: "Pub, 425 E Pinner
 * St, Suffolk, VA 23434" and "425 E Pinner St, Suffolk" said "Nothing found
 * by that name". Both gazetteers were asked and both answered with the house;
 * the phone threw it away. Photon's unnamed building had no name to show,
 * Nominatim's was a building (no group), and the restaurant at the address did
 * not hold "425 e pinner st" in its name. Every test address failed the same
 * way, and so did "Norfolk Botanical Garden", a garden being in no group
 * (measurements/2026-11-18-search-address-before.md; after the change,
 * measurements/2026-11-18-search-address.md).
 *
 * An address is a part, between commas, that starts with a house number and
 * goes on with a street: "425 E Pinner St". Whatever comes before it is a name
 * typed in front ("Pub"), tried without when the whole string finds nothing.
 */
export interface Address {
  /** What was typed, spaces tidied: sent first. */
  full: string
  /** From the house number on, the name before it dropped; null when nothing came before it. */
  bare: string | null
  /** "425" */
  number: string
  /** The street's own words, its direction and kind left out: ["pinner"]. */
  street: string[]
  /** The house and street alone, as typed: "425 E Pinner St". */
  line: string
  /** What was typed after the street (town, state, zip), commas between; "" when nothing. */
  town: string
}

const STREET_KIND = new Set(['st', 'ave', 'rd', 'dr', 'blvd', 'boulevard', 'ln', 'lane', 'ct', 'court', 'pl', 'place', 'way', 'hwy', 'highway', 'pkwy', 'parkway', 'cir', 'circle', 'ter', 'terrace', 'trl', 'trail', 'n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'])
const HOUSE = /^(\d+[a-z]?)\s+(.*[a-z].*)$/i

/** The street words two spellings share: "E Pinner St" and "East Pinner Street" are both ["pinner"]. */
export const streetWords = (s: string): string[] => words(s).filter((w) => !STREET_KIND.has(w))

/** Words that end a street's name ("Atlantic Ave", "Shore Drive"): where the town starts when no comma says so. Not directions. */
const STREET_END = new Set(['st', 'street', 'ave', 'avenue', 'av', 'rd', 'road', 'dr', 'drive', 'blvd', 'boulevard', 'ln', 'lane', 'ct', 'court', 'pl', 'place', 'way', 'hwy', 'highway', 'pkwy', 'parkway', 'cir', 'circle', 'ter', 'terrace', 'trl', 'trail', 'sq', 'square', 'loop', 'pike', 'run', 'walk'])
const DIRECTION = new Set(['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw', 'north', 'south', 'east', 'west'])

/**
 * "2237 Pacific Ave Va Beach" is a street and a town with no comma between
 * them: the street ends at its kind word (never at the first word, "1 Court
 * St"), what follows is the town. Before this the town's words were counted as
 * the street's ("pacific", "va", "beach"), so a house on any street with
 * "beach" in it matched as the street asked for (docs causes: s4).
 */
function splitStreetLine(text: string): { street: string; rest: string } {
  const ws = text.split(' ')
  for (let k = 1; k < ws.length; k += 1) {
    const w = ws[k].toLowerCase().replace(/\./g, '')
    if (!STREET_END.has(w) || ws.slice(0, k).every((x) => DIRECTION.has(x.toLowerCase().replace(/\./g, '')))) continue
    return { street: ws.slice(0, k + 1).join(' '), rest: ws.slice(k + 1).join(' ') }
  }
  return { street: text, rest: '' }
}

export function addressParts(raw: string): Address | null {
  const parts = raw.split(',').map((p) => p.replace(/\s+/g, ' ').trim()).filter((p) => p !== '')
  const i = parts.findIndex((p) => HOUSE.test(p))
  const m = i < 0 ? null : HOUSE.exec(parts[i])
  if (m === null) return null
  /* A town said after the street with no comma: split it off, so the street's words are the street's. */
  const split = splitStreetLine(m[2])
  const street = streetWords(split.street)
  /* A number, then a street with a word of its own and its kind ("425 E Pinner St"), or a town after a comma: "7 Eleven" and "17th Street Park" are not addresses. */
  const kind = words(split.street).some((w) => STREET_KIND.has(w) && w.length > 1)
  if (street.length === 0 || (!kind && i === parts.length - 1)) return null
  const line = `${m[1]} ${split.street}`
  const tail = [...(split.rest === '' ? [] : [split.rest]), ...parts.slice(i + 1)]
  const full = [...parts.slice(0, i), line, ...tail].join(', ')
  return { full, bare: i === 0 ? null : [line, ...tail].join(', '), number: m[1].toLowerCase(), street, line, town: tail.join(', ') }
}

/** A street's kind, one spelling: "Avenue" and "Ave" are "ave". Null when the text names none. */
const KIND: Record<string, string> = { street: 'st', avenue: 'ave', av: 'ave', road: 'rd', drive: 'dr', boulevard: 'blvd', lane: 'ln', court: 'ct', place: 'pl', parkway: 'pkwy', highway: 'hwy', circle: 'cir', terrace: 'ter', trail: 'trl', square: 'sq' }
export function streetKind(street: string): string | null {
  const last = street.toLowerCase().replace(/[.,]/g, '').split(' ').filter((w) => STREET_END.has(w)).pop()
  return last === undefined ? null : (KIND[last] ?? last)
}

/**
 * Is a geocoder's house this address: the same number, every word of the typed
 * street in the geocoder's street (a typo or a short form allowed), and not a
 * different kind of street. "1200 Atlantic Ave" is not "1200 Atlantic Shores
 * Drive": one shared word was enough until 5 Dec (docs causes: s4).
 */
export function sameHouse(a: Address, number: string, street: string): boolean {
  if (number.trim().toLowerCase() !== a.number) return false
  const got = streetWords(street)
  const typedKind = streetKind(a.line)
  const gotKind = streetKind(street)
  if (typedKind !== null && gotKind !== null && typedKind !== gotKind) return false
  return a.street.every((w) => got.some((g) => wordMatches(w, g, true)))
}

/**
 * What the spot picker asks the geocoders, or null for nothing: an address
 * when the words are one and nothing on the phone matched them, the words
 * otherwise (the region left out, as before). Only the typed words, never a
 * position.
 */
export type GeoAsk = { kind: 'address'; address: Address; text: string; place: PlaceQuery } | { kind: 'words'; text: string; place: PlaceQuery }

export function geoAsk(raw: string, localMatched: boolean): GeoAsk | null {
  /* `text`, the words search (region left out), is also the address's fallback when no house matches. */
  const text = parseQuery(raw).geocoderText
  const address = localMatched ? null : addressParts(raw)
  const place = parsePlaceQuery(raw)
  if (address !== null) return { kind: 'address', address, text, place }
  return text === '' ? null : { kind: 'words', text, place }
}

/**
 * SIMPLE-8c, 7: the nickname typed ("LBI", "OBX", src/core/placeNicknames.ts),
 * as one row of its own, found on the phone before anything is asked: first
 * in the list (rank -1, src/core/resultOrder.ts oneList), so "Nothing found"
 * never shows for it. Empty when no nickname matched.
 */
export function nicknameResults(raw: string, from: LatLon | null): Result[] {
  const n = nicknameOf(raw)
  if (n === null) return []
  return [{ id: `nick-${n.words[0]}`, name: n.name, where: n.where, at: n.at, group: 'spot', note: null, type: n.type, km: from === null ? null : distanceMeters(from, n.at) / 1000, match: 0, rank: -1 }]
}

/** One key per question: an answer to another question is not shown (E7). */
export const askKey = (a: GeoAsk): string => (a.kind === 'address' ? `address:${a.address.full}` : `words:${a.place.raw.toLowerCase()}`)
