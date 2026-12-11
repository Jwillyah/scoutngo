/*
 * THE TYPED PLACE, TAKEN APART ON THE PHONE (SIMPLE-5, S4/B4).
 *
 * "Zekes restaurant Virginia beach" said "Nothing found by that name"
 * (docs causes: s4). The town was stripped, the category word was kept and
 * sent ("zekes restaurant"), nothing told the geocoder WHERE, and Zeke's is
 * spelled with an apostrophe the typist left out. So the query is read here:
 *
 *   town      "Virginia Beach", "Va Beach", "Norfolk" ... at the END of the
 *             words (a town in front is part of a name: "Norfolk Botanical
 *             Garden"), with a state or zip after it. Stripped from the name
 *             and kept as a BIAS POINT: the town's own centre, from the table
 *             below. The bias is the town the person TYPED. It is never the
 *             venue or the map's centre, so nothing new leaves the phone.
 *   category  "restaurant", "bar", "cafe", "park", "beach" ... said, not
 *             matched: a name is "Zeke's", not "Zeke's restaurant". Kept in
 *             `categories`, left out of `nameWords`, and put back as the LAST
 *             variant, because "Mount Trashmore Park" needs its "park".
 *   variants  "Zekes" is "Zeke's" or "Zeke": the spellings sent in turn.
 *
 * Nothing here is a coordinate computed from a claim; the town centres are
 * fixed numbers in this file.
 */
import type { LatLon } from './geo.ts'
import { tailCountry, type Country } from './worldPlace.ts'

export interface Town {
  name: string
  state: string
  /** Lower-case words people type, longest matched first. */
  aliases: readonly string[]
  /** About the middle of the built-up area, to 2 decimals (that is all that is ever sent). */
  at: LatLon
}

export const TOWNS: readonly Town[] = [
  { name: 'Virginia Beach', state: 'VA', aliases: ['virginia beach', 'va beach', 'vb'], at: { lat: 36.85, lon: -75.98 } },
  { name: 'Norfolk', state: 'VA', aliases: ['norfolk'], at: { lat: 36.85, lon: -76.29 } },
  { name: 'Chesapeake', state: 'VA', aliases: ['chesapeake'], at: { lat: 36.77, lon: -76.29 } },
  { name: 'Portsmouth', state: 'VA', aliases: ['portsmouth'], at: { lat: 36.84, lon: -76.3 } },
  { name: 'Suffolk', state: 'VA', aliases: ['suffolk'], at: { lat: 36.73, lon: -76.58 } },
  { name: 'Hampton', state: 'VA', aliases: ['hampton'], at: { lat: 37.03, lon: -76.35 } },
  { name: 'Newport News', state: 'VA', aliases: ['newport news'], at: { lat: 37.09, lon: -76.47 } },
  { name: 'Poquoson', state: 'VA', aliases: ['poquoson'], at: { lat: 37.12, lon: -76.35 } },
  { name: 'Williamsburg', state: 'VA', aliases: ['williamsburg'], at: { lat: 37.27, lon: -76.71 } },
  { name: 'Yorktown', state: 'VA', aliases: ['yorktown'], at: { lat: 37.24, lon: -76.51 } },
  { name: 'Smithfield', state: 'VA', aliases: ['smithfield'], at: { lat: 36.98, lon: -76.63 } },
  { name: 'Cape Charles', state: 'VA', aliases: ['cape charles'], at: { lat: 37.26, lon: -76.02 } },
  { name: 'Chincoteague', state: 'VA', aliases: ['chincoteague'], at: { lat: 37.93, lon: -75.38 } },
  { name: 'Kitty Hawk', state: 'NC', aliases: ['kitty hawk'], at: { lat: 36.06, lon: -75.71 } },
  { name: 'Kill Devil Hills', state: 'NC', aliases: ['kill devil hills', 'kdh'], at: { lat: 36.03, lon: -75.67 } },
  { name: 'Nags Head', state: 'NC', aliases: ['nags head'], at: { lat: 35.96, lon: -75.62 } },
  { name: 'Corolla', state: 'NC', aliases: ['corolla'], at: { lat: 36.38, lon: -75.83 } },
  { name: 'Rodanthe', state: 'NC', aliases: ['rodanthe'], at: { lat: 35.6, lon: -75.47 } },
  { name: 'Wilmington', state: 'NC', aliases: ['wilmington'], at: { lat: 34.23, lon: -77.94 } },
  { name: 'Wrightsville Beach', state: 'NC', aliases: ['wrightsville beach'], at: { lat: 34.21, lon: -77.8 } },
  { name: 'Ocean City', state: 'MD', aliases: ['ocean city'], at: { lat: 38.34, lon: -75.08 } },
  { name: 'Salisbury', state: 'MD', aliases: ['salisbury'], at: { lat: 38.36, lon: -75.6 } },
]

/** state word → postal code, for the states the app is used in and those beside them. */
const STATES: Readonly<Record<string, string>> = {
  va: 'VA', virginia: 'VA', nc: 'NC', 'north carolina': 'NC', md: 'MD', maryland: 'MD', sc: 'SC', 'south carolina': 'SC', de: 'DE', delaware: 'DE', nj: 'NJ', 'new jersey': 'NJ',
}

/** Words that say what KIND of place, not which one. */
const CATEGORY = new Set([
  'restaurant', 'restaurants', 'bar', 'grill', 'cafe', 'coffee', 'pizza', 'pub', 'brewery', 'tavern', 'diner', 'deli', 'bakery', 'bistro', 'eatery', 'seafood', 'shop', 'store', 'market', 'hotel', 'motel', 'inn',
  'park', 'beach', 'pier', 'marina', 'trail', 'lake', 'museum', 'church', 'school', 'hospital', 'gym', 'bank', 'gas', 'station', 'fishing', 'access', 'boat', 'ramp', 'landing',
])

/* Letters kept as typed, accents and all (H11: "Nazaré" went out as "nazar"); matching folds them (src/core/worldPlace.ts). */
const norm = (s: string): string => s.toLowerCase().replace(/['’`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

export interface PlaceQuery {
  /** What was typed, tidied. */
  raw: string
  /** The name's words: the town, state, zip and category words left out ("zekes"). Never empty when something was typed. */
  nameWords: string[]
  /** The category words said ("restaurant"). */
  categories: string[]
  /** The town typed, and the state it is in. */
  town: Town | null
  /** A state said without a town ("va"). */
  state: string | null
  /** True when the town was at the END of the words and taken out of the name; false when it is part of the name ("Norfolk Botanical Garden"). */
  townStripped: boolean
  /** The town's centre to bias a geocoder toward, or null: only ever a town the person typed. */
  bias: LatLon | null
  /** Spellings to ask in order, the name alone first and the category put back last. */
  variants: string[]
  /** H11: a country said at the end ("el zonte el salvador"), out of the name and kept as a bias; null when none. */
  country: Country | null
  /** The name with its category words still in ("first landing state park"): a row named this is the name typed too. */
  allWords: string[]
}

/** "zekes" -> "zeke's", "zeke"; "zeke's" -> "zekes", "zeke". A word of four or more, not "-ss". */
export function spellings(word: string): string[] {
  const w = word.toLowerCase().replace(/’/g, "'")
  const bare = w.replace(/'/g, '')
  const out = [w]
  const stem = bare.replace(/s$/, '')
  if (bare.length >= 4 && bare.endsWith('s') && !bare.endsWith('ss')) {
    out.push(`${stem}'s`, bare, stem)
  } else if (w.includes("'")) {
    out.push(bare)
  }
  return [...new Set(out)]
}

/** Spellings of a whole name: one word at a time varied, the apostrophe forms first. */
export function nameVariants(words: readonly string[]): string[] {
  if (words.length === 0) return []
  const base = words.join(' ')
  const out = [base]
  words.forEach((w, i) => {
    for (const alt of spellings(w).slice(1)) out.push([...words.slice(0, i), alt, ...words.slice(i + 1)].join(' '))
  })
  return [...new Set(out)].slice(0, 5)
}

export function parsePlaceQuery(raw: string): PlaceQuery {
  const tidy = raw.replace(/\s+/g, ' ').trim()
  let words = norm(tidy).split(' ').filter((w) => w !== '')
  let state: string | null = null
  let town: Town | null = null

  /* A zip, then a state, then a town, from the end: "... virginia beach va 23451". */
  const last = () => words[words.length - 1] ?? ''
  if (words.length > 1 && /^\d{5}$/.test(last())) words = words.slice(0, -1)
  /* H11: a country at the end is the bias, and then no US town or state is read from the words. */
  const said = tailCountry(words)
  const country = said === null ? null : said.country
  if (said !== null) words = words.slice(0, -said.n)
  for (const n of country === null ? [2, 1] : []) {
    const tail = words.slice(-n).join(' ')
    if (words.length > n && tail in STATES) {
      state = STATES[tail]
      words = words.slice(0, -n)
      break
    }
  }
  const tailTown = (ws: readonly string[]): { town: Town; n: number } | null => {
    for (const t of TOWNS) {
      for (const a of [...t.aliases].sort((x, y) => y.length - x.length)) {
        const n = a.split(' ').length
        if (ws.length > n && ws.slice(-n).join(' ') === a) return { town: t, n }
      }
    }
    return null
  }
  const found = country === null ? tailTown(words) : null
  if (found !== null) {
    town = found.town
    words = words.slice(0, -found.n)
    state = found.town.state
  } else if (country === null) {
    /* A town anywhere else in the words is a bias only: "norfolk botanical garden" keeps its first word. */
    for (const t of TOWNS) {
      const hit = t.aliases.some((a) => a.length > 3 && ` ${words.join(' ')} `.includes(` ${a} `))
      if (hit) {
        town = t
        break
      }
    }
  }

  /* A query that is only a town ("virginia beach") has no category to strip: its "beach" is the town's. */
  const isTownAlone = town !== null && town.aliases.includes(words.join(' '))
  const categories = isTownAlone ? [] : words.filter((w) => CATEGORY.has(w))
  const stripped = words.filter((w) => !CATEGORY.has(w))
  const nameWords = stripped.length > 0 && !isTownAlone ? stripped : words
  const variants = nameVariants(nameWords)
  if (categories.length > 0 && stripped.length > 0) variants.push(words.join(' '))
  return { raw: tidy, nameWords, categories, town, townStripped: found !== null, state, bias: town === null ? null : town.at, variants: [...new Set(variants)], country, allWords: words }
}

/*
 * ONCE MORE WITHOUT THE STATE (SIMPLE-8c, 7; 10 Dec: "LBI new jersey" said
 * "Nothing found by that name"). A state typed narrows what a gazetteer
 * matches, and a name it does not file under that state is lost. When a
 * search with a state finds nothing, it is asked once more with the state
 * (and a zip after it) left off the end: "surf city new jersey" is "surf
 * city". Null when no state was typed at the end, or nothing would be left.
 */
export function withoutState(raw: string): string | null {
  let words = norm(raw.replace(/\s+/g, ' ').trim()).split(' ').filter((w) => w !== '')
  if (words.length > 1 && /^\d{5}$/.test(words[words.length - 1])) words = words.slice(0, -1)
  for (const n of [2, 1]) {
    if (words.length > n && words.slice(-n).join(' ') in STATES) return words.slice(0, -n).join(' ')
  }
  return null
}

/** The words a geocoder is asked for one variant: the name, with the town and state when they were typed. */
export function askText(pq: PlaceQuery, variant: string): string {
  /* A town that is part of the name is already in the variant: not said twice. */
  if (pq.country !== null) return `${variant} ${pq.country.name}`
  return pq.townStripped ? [variant, pq.town?.name, pq.state].filter((x): x is string => x !== null && x !== undefined && x !== '').join(' ') : variant
}

/**
 * What kind of place an OpenStreetMap feature is, in a word or two for the list.
 * Null when it says nothing a person would want ("yes", "unclassified").
 */
export function typeLabel(osmKey: string, osmValue: string): string | null {
  const v = osmValue.replace(/_/g, ' ')
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
  if (osmKey === 'amenity') {
    const named: Record<string, string> = { restaurant: 'Restaurant', bar: 'Bar', pub: 'Pub', cafe: 'Cafe', fast_food: 'Fast food', biergarten: 'Beer garden', nightclub: 'Nightclub', ice_cream: 'Ice cream', townhall: 'Town hall', parking: 'Parking', toilets: 'Restrooms', fuel: 'Gas station', boat_rental: 'Boat rental' }
    return named[osmValue] ?? cap(v)
  }
  if (osmKey === 'natural') return osmValue === 'beach' ? 'Beach' : osmValue === 'bay' ? 'Bay' : osmValue === 'water' ? 'Water' : cap(v)
  if (osmKey === 'leisure') return osmValue === 'park' ? 'Park' : osmValue === 'nature_reserve' ? 'Nature reserve' : osmValue === 'beach_resort' ? 'Beach' : osmValue === 'marina' ? 'Marina' : osmValue === 'garden' ? 'Garden' : cap(v)
  if (osmKey === 'tourism') return osmValue === 'hotel' ? 'Hotel' : osmValue === 'motel' ? 'Motel' : osmValue === 'attraction' ? 'Attraction' : cap(v)
  if (osmKey === 'shop') return osmValue === 'yes' ? 'Shop' : `${cap(v)} shop`
  if (osmKey === 'man_made') return osmValue === 'pier' ? 'Pier' : cap(v)
  if (osmKey === 'boundary') return osmValue === 'protected_area' || osmValue === 'national_park' ? 'Protected area' : null
  if (osmKey === 'place') return /^(city|town|village|hamlet)$/.test(osmValue) ? cap(osmValue) : osmValue === 'suburb' || osmValue === 'neighbourhood' || osmValue === 'quarter' ? 'Neighborhood' : osmValue === 'island' ? 'Island' : null
  if (osmKey === 'highway') return 'Street'
  if (osmKey === 'building') return null
  if (osmKey === 'craft' || osmKey === 'office' || osmKey === 'club' || osmKey === 'healthcare') return osmValue === 'yes' ? null : cap(v)
  return null
}
