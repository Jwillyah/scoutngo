/*
 * SEARCH v2's GEOCODERS (Batch Map, Section 2). Only the typed words go out
 * (the region words left out, src/core/spotSearch.ts parseQuery). The only
 * position is the centre of a TOWN THE PERSON TYPED ("Virginia Beach", from
 * the table in src/core/placeQuery.ts, 2 decimals): never the venue and never
 * the map. More rows than are shown (20 from each), the US first (the world
 * when the US has no place by that name, or a country typed: H11), and
 * OpenStreetMap's own class and type kept, so the phone can group them
 * (beaches, towns, businesses) and sort them by distance itself.
 */
import { geoFetch } from './geoProxy.ts'
import { msUntilNominatim, markNominatim, NOMINATIM_URL, PHOTON_URL } from './search.ts'
import { exactName, minorRow, missing, sameHouse, type Address, type GeoAsk, type GeoRow } from '../core/spotSearch.ts'
import { askText, parsePlaceQuery, withoutState, type PlaceQuery } from '../core/placeQuery.ts'
import { biasBox } from '../core/geocode.ts'
import type { LatLon } from '../core/geo.ts'
import { distanceMeters } from '../core/geo.ts'
import type { KnownSpot } from '../core/knownSpots.ts'
import { camSpots } from '../core/curatedNames.ts'
import { COAST_CAMS } from '../data/coastCams.ts'
import { SURF_SPOTS, type SurfSpot } from '../data/surfSpots.ts'

/*
 * THE PICKER'S OWN LISTS, here rather than in the component (Batch SIMPLE-1,
 * Section 2) so tests/searchAddress.test.ts searches exactly what the picker
 * searches.
 */
/* One row a place: two cams at the same pier under one name were two rows (Batch QA, Section 1). */
export const PICKER_KNOWN: KnownSpot[] = COAST_CAMS.filter((c, i) => COAST_CAMS.findIndex((d) => d.name === c.name && Math.abs(d.at.lat - c.at.lat) < 0.003 && Math.abs(d.at.lon - c.at.lon) < 0.003) === i).map((c) => ({ id: c.id, name: c.name, at: c.at, facing: c.facing, state: c.state }))
/* Batch Map, Section 2: our own spots to search, the surf spots with their aliases first, then the cams' beaches and piers. */
export const PICKER_SPOTS: SurfSpot[] = [
  ...SURF_SPOTS,
  /* A cam within 500 m of one of our spots is that spot (Batch Beach, Section 1: "Rodanthe, S-Turns" and "S-Turns" were two rows); SIMPLE-8b, 1.12: so is one that names it, and no two spots share a name (src/core/curatedNames.ts). */
  ...camSpots(PICKER_KNOWN, SURF_SPOTS),
]

export const ROWS_ASKED = 20

const s = (v: unknown) => (typeof v === 'string' ? v : '')

/** `keep`: the one country's rows to keep (ISO, any case), or null for every country (H11). The US by default, as before. */
export function photonRows(payload: unknown, keep: string | null = 'us'): GeoRow[] {
  const features = (payload as { features?: unknown })?.features
  if (!Array.isArray(features)) return []
  return features.flatMap((f: { properties?: Record<string, unknown>; geometry?: { coordinates?: unknown } }) => {
    const c = f.geometry?.coordinates
    const p = f.properties ?? {}
    if (!Array.isArray(c) || c.length < 2 || s(p.name) === '') return []
    const cc = s(p.countrycode).toUpperCase()
    if (keep !== null && cc !== '' && cc !== keep.toUpperCase()) return []
    /* Outside the US the country is said: "La Libertad, El Salvador". */
    const where = [s(p.city) || s(p.county), s(p.state), cc !== '' && cc !== 'US' ? s(p.country) : ''].filter((x) => x !== '').join(', ')
    return [{ id: `p${s(p.osm_type)}${String(p.osm_id ?? '')}`, name: s(p.name), where, at: { lat: Number(c[1]), lon: Number(c[0]) }, osmKey: s(p.osm_key), osmValue: s(p.osm_value), country: cc }]
  })
}

export const PROMINENT_IMPORTANCE = 0.6

export function nominatimRows(payload: unknown): GeoRow[] {
  if (!Array.isArray(payload)) return []
  return payload.flatMap((r: Record<string, unknown>) => {
    const lat = Number(r.lat)
    const lon = Number(r.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return []
    const parts = s(r.display_name).split(',').map((x) => x.trim())
    const name = s(r.name) || parts[0] || ''
    if (name === '') return []
    const near = parts.slice(1, 4).filter((x) => !/county|united states|^\d/i.test(x)).slice(0, 2)
    /* H11: outside the US the country is said, so Raglan, New Zealand and Raglan, Australia read apart. */
    const land = parts.length > 2 ? parts[parts.length - 1] : ''
    const where = [...near, ...(land === '' || /united states/i.test(land) || near.includes(land) ? [] : [land])].join(', ')
    /* SIMPLE-8, 4.14: Nominatim's own importance (0 to 1): 0.6 and up is a place known the world over (Lisbon, Portugal 0.76; Lisbon, Iowa 0.46, 9 Dec). */
    return [{ id: `n${String(r.osm_type ?? '')}${String(r.osm_id ?? '')}`, name, where, at: { lat, lon }, osmKey: s(r.class), osmValue: s(r.type), ...(Number(r.importance) >= PROMINENT_IMPORTANCE ? { prominent: true } : {}) }]
  })
}

/** `addresses`: the houses matched by number (Batch SIMPLE-1, Section 2), shown first; empty for a search by name. */
export type GeoAnswer = { status: 'ok'; rows: GeoRow[]; addresses: GeoRow[] } | { status: 'failed' } | { status: 'aborted' }

/** One request, its rows, or null when it did not answer. */
async function ask<T>(url: string, parse: (b: unknown) => T[], signal?: AbortSignal): Promise<T[] | null> {
  try {
    /* SIMPLE-8, 4.14: Photon and Nominatim through this app's function (api/geocode.ts): they see the app's server, not the phone. */
    const r = await geoFetch(url, { signal })
    return r.ok ? parse(await r.json()) : null
  } catch {
    return null
  }
}

/** Nominatim, after its one-a-second clock (src/lib/search.ts). `country`: ISO code to keep to, the US by default; null for anywhere (H11). */
async function askNominatim<T>(params: Record<string, string>, parse: (b: unknown) => T[], signal?: AbortSignal, country: string | null = 'us'): Promise<T[] | null> {
  const gap = msUntilNominatim()
  if (gap > 0) await new Promise((r) => setTimeout(r, gap))
  if (signal?.aborted === true) return null
  markNominatim()
  return ask(`${NOMINATIM_URL}?${new URLSearchParams({ format: 'json', limit: String(ROWS_ASKED), ...(country === null ? {} : { countrycodes: country }), ...params })}`, parse, signal)
}

/** `bias`: a town the person typed, to 2 decimals. Absent: no position at all. */
export const photonUrlFor = (text: string, bias?: LatLon | null): string => {
  const params = new URLSearchParams({ q: text, limit: String(ROWS_ASKED) })
  if (bias !== undefined && bias !== null) {
    params.set('lat', bias.lat.toFixed(2))
    params.set('lon', bias.lon.toFixed(2))
  }
  return `${PHOTON_URL}?${params}`
}

/** How far round a typed town to prefer, metres: a bias, not a filter (bounded=0), so a place outside is still found. */
export const TOWN_BIAS_METERS = 20_000
const nominatimBias = (bias: LatLon | null | undefined): Record<string, string> => {
  if (bias === undefined || bias === null) return {}
  const [w, so, e, n] = biasBox(bias, TOWN_BIAS_METERS).map((v) => v.toFixed(2))
  return { viewbox: `${w},${so},${e},${n}`, bounded: '0' }
}

/** A row that is the place typed: a named place (not a road) holding every word of the name, a typo allowed. */
export const isTheName = (nameWords: readonly string[], r: GeoRow): boolean => r.osmKey !== 'highway' && nameWords.length > 0 && missing(nameWords, r.name) === 0

/*
 * A PLACE BY NAME, THE WAY A PERSON TYPES IT (SIMPLE-5, S4/B4). The name with
 * its town ("Zekes Virginia Beach"), biased to the town typed. Photon and
 * Nominatim first on the first spelling; if neither row is the name, the other
 * spellings ("Zeke's", "Zeke", then the category put back) go to Photon one at
 * a time, and last a second Nominatim question with the second spelling.
 * Nominatim keeps its one-a-second clock (src/lib/search.ts).
 */
/*
 * H11, WORLDWIDE. A country typed ("el zonte el salvador") is the bias: Nominatim
 * keeps to it (countrycodes) and Photon's rows are kept to it. With no
 * country, no US town and no state typed, the US is asked first as before; when
 * no US row is the name typed exactly as a real place (a town, a beach, a park:
 * not a hamlet, a street or a bay), Photon's rows from other countries are
 * kept and Nominatim is asked once more, anywhere. Still only the typed words.
 */
/** A row that IS the name typed, as a place a person would mean: the whole name, not a street or a locality. */
export const isStrongName = (pq: Pick<PlaceQuery, 'nameWords' | 'allWords'>, r: GeoRow): boolean => !minorRow(r) && (exactName(pq.nameWords, r.name) || exactName(pq.allWords, r.name))

/** A row that holds every word of the name, in its name or its place line (rankResults' own test, src/core/spotSearch.ts): what the list would show. */
export const holdsName = (nameWords: readonly string[], r: GeoRow): boolean => r.osmKey !== 'highway' && nameWords.length > 0 && (missing(nameWords, r.name) === 0 || missing(nameWords, `${r.name} ${r.where}`) === 0)

/** `enter`: the person pressed Enter (search), so Nominatim is asked even when Photon has the name. `retried`: this is the one ask again without the state (SIMPLE-8c, 7). */
export async function geocodePlace(pq: PlaceQuery, signal?: AbortSignal, enter = false, retried = false): Promise<GeoAnswer> {
  const stopped = () => signal?.aborted === true
  const variants = pq.variants.length > 0 ? pq.variants : [pq.raw]
  const text0 = askText(pq, variants[0])
  const iso = pq.country?.iso ?? 'us'
  /* Photon answers the world either way: its rows from other countries are kept aside, for the step below. */
  const world: GeoRow[] = []
  const photon = (b: unknown): GeoRow[] => {
    const all = photonRows(b, null)
    /* SIMPLE-8, 4.14: Photon ranks by how known a place is; asked with no position, its first row abroad is the place the world means by the name. */
    if (pq.bias === null && all.length > 0 && all[0].country !== '' && all[0].country !== iso.toUpperCase()) all[0] = { ...all[0], prominent: true }
    world.push(...all.filter((r) => r.country !== '' && r.country !== iso.toUpperCase()))
    return all.filter((r) => r.country === '' || r.country === iso.toUpperCase())
  }
  /*
   * SIMPLE-8, 4.14: PHOTON AS YOU TYPE, NOMINATIM ONLY WHEN IT IS NEEDED. Both
   * were asked on every pause in the typing; Nominatim's policy says no
   * autocomplete. Photon first; Nominatim on Enter, or when no Photon row is
   * the name (nothing useful came back). Its rows go first, as before, when asked.
   */
  const b = await ask(photonUrlFor(text0, pq.bias), photon, signal)
  if (stopped()) return { status: 'aborted' }
  /* A row in the country asked that is the name, or a row abroad that is exactly the name (the world step below asks Nominatim for it anyway). */
  const photonHasName = (b ?? []).some((r) => isTheName(pq.nameWords, r)) || world.some((r) => isStrongName(pq, r))
  const a = enter || !photonHasName ? await askNominatim({ q: text0, ...nominatimBias(pq.bias) }, nominatimRows, signal, iso) : null
  if (stopped()) return { status: 'aborted' }
  let answered = a !== null || b !== null
  const rows: GeoRow[] = [...(a ?? []), ...(b ?? [])]
  for (const v of variants.slice(1)) {
    if (rows.some((r) => isTheName(pq.nameWords, r))) break
    const more = await ask(photonUrlFor(askText(pq, v), pq.bias), photon, signal)
    if (stopped()) return { status: 'aborted' }
    if (more !== null) {
      answered = true
      rows.push(...more)
    }
  }
  if (variants.length > 1 && !rows.some((r) => isTheName(pq.nameWords, r))) {
    const more = await askNominatim({ q: askText(pq, variants[1]), ...nominatimBias(pq.bias) }, nominatimRows, signal, iso)
    if (stopped()) return { status: 'aborted' }
    if (more !== null) {
      answered = true
      rows.push(...more)
    }
  }
  /* H11: nothing in the US is the name, and no country, town or state was typed: the world. SIMPLE-8, 4.14: and when Photon did not answer, Nominatim asked worldwide stands in for Photon's worldwide answer. */
  const anywhere = pq.country === null && pq.town === null && pq.state === null
  if (anywhere && (b === null || !rows.some((r) => isStrongName(pq, r)))) {
    const more = await askNominatim({ q: text0 }, nominatimRows, signal, null)
    if (stopped()) return { status: 'aborted' }
    if (more !== null) answered = true
    /* Nominatim's rows first: where both have a place, its row is the canonical one (a municipality, not Photon's neighbourhood of it), and the second within 300 m is dropped. */
    rows.push(...(more ?? []), ...world)
  } else if (anywhere) {
    /* SIMPLE-8, 4.14: the US has the name, but a place abroad known the world over is the name too: it is kept, and ranked first (src/core/spotSearch.ts rankResults). */
    rows.push(...world.filter((r) => r.prominent === true && isStrongName(pq, r)))
  }
  /*
   * SIMPLE-8c, 7: a state typed and nothing found by the name: asked once more without the state
   * (src/core/placeQuery.ts withoutState), and only when both find nothing does the list say so.
   */
  const bare = retried || rows.some((r) => holdsName(pq.nameWords, r)) ? null : withoutState(pq.raw)
  const pq2 = bare === null ? null : parsePlaceQuery(bare)
  /* Not the same question twice: a town typed keeps its state ("zekes virginia beach va" is asked as "zekes Virginia Beach VA" either way). */
  const same = pq2 !== null && askText(pq2, pq2.variants[0] ?? pq2.raw) === text0 && pq2.state !== null
  if (pq2 !== null && !same) {
    const again = await geocodePlace(pq2, signal, enter, true)
    if (again.status === 'aborted') return again
    if (again.status === 'ok') {
      answered = true
      rows.push(...again.rows)
    }
  }
  return answered ? { status: 'ok', rows, addresses: [] } : { status: 'failed' }
}

export async function geocodeWords(text: string, signal?: AbortSignal, enter = false): Promise<GeoAnswer> {
  if (text.trim() === '') return { status: 'ok', rows: [], addresses: [] }
  /* SIMPLE-8, 4.14: Photon first; Nominatim on Enter or when Photon had nothing. */
  const stopped = () => signal?.aborted === true
  const b = await ask(photonUrlFor(text), photonRows, signal)
  if (stopped()) return { status: 'aborted' }
  const a = enter || b === null || b.length === 0 ? await askNominatim({ q: text }, nominatimRows, signal) : null
  if (stopped()) return { status: 'aborted' }
  if (a === null && b === null) return { status: 'failed' }
  return { status: 'ok', rows: [...(a ?? []), ...(b ?? [])], addresses: [] }
}

/*
 * AN ADDRESS (Batch SIMPLE-1, Section 2). The typed string as it was typed,
 * commas and all, and nothing else: no position, no bias, no box. Photon
 * first; Nominatim only when Photon has not got the house; then the same two
 * with the name in front dropped ("Pub, 425 E Pinner St" is "425 E Pinner
 * St"). A house is the one asked for when its number is the typed number and
 * its street shares a word with the typed street; nothing else is shown as
 * the address. When no house matches, the words are searched as before, so
 * "2 Mile Beach, NC" still finds the beach.
 */
interface House {
  row: GeoRow
  number: string
  street: string
}

const STATE: Record<string, string> = { Virginia: 'VA', 'North Carolina': 'NC', Maryland: 'MD', 'South Carolina': 'SC', Delaware: 'DE' }
const place = (town: string, state: string) => [town, STATE[state] ?? state].filter((x) => x !== '').join(', ')

/** A house the way the picker shows it: a name when it has one, the street address under it. */
function houseRow(id: string, at: GeoRow['at'], name: string, number: string, street: string, town: string, state: string, osmKey: string, osmValue: string): House {
  const line = [number, street].filter((x) => x !== '').join(' ')
  return { row: { id, name: name || line, where: name === '' ? place(town, state) : [line, town].filter((x) => x !== '').join(', '), at, osmKey, osmValue }, number, street }
}

export function photonHouses(payload: unknown): House[] {
  const features = (payload as { features?: unknown })?.features
  if (!Array.isArray(features)) return []
  return features.flatMap((f: { properties?: Record<string, unknown>; geometry?: { coordinates?: unknown } }) => {
    const c = f.geometry?.coordinates
    const p = f.properties ?? {}
    if (!Array.isArray(c) || c.length < 2 || !Number.isFinite(Number(c[0])) || !Number.isFinite(Number(c[1]))) return []
    if (s(p.countrycode).toUpperCase() !== 'US' || s(p.housenumber) === '') return []
    return [houseRow(`pa${s(p.osm_type)}${String(p.osm_id ?? '')}`, { lat: Number(c[1]), lon: Number(c[0]) }, s(p.name), s(p.housenumber), s(p.street), s(p.city) || s(p.town) || s(p.county), s(p.state), s(p.osm_key), s(p.osm_value))]
  })
}

export function nominatimHouses(payload: unknown): House[] {
  if (!Array.isArray(payload)) return []
  return payload.flatMap((r: Record<string, unknown>) => {
    const lat = Number(r.lat)
    const lon = Number(r.lon)
    const a = typeof r.address === 'object' && r.address !== null ? (r.address as Record<string, unknown>) : {}
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || s(a.house_number) === '') return []
    return [houseRow(`na${String(r.osm_type ?? '')}${String(r.osm_id ?? '')}`, { lat, lon }, s(r.name), s(a.house_number), s(a.road), s(a.city) || s(a.town) || s(a.village) || s(a.hamlet), s(a.state), s(r.class), s(r.type))]
  })
}

/*
 * THE CENSUS GEOCODER, for a house OpenStreetMap does not have (SIMPLE-5, S4).
 * It sends no CORS header, so the page asks this app's own function
 * (api/census.ts, POST, the address in the body, logs nothing), which asks the
 * Census. ASKED SECOND, after Photon and Nominatim: where OpenStreetMap has the
 * house its point is the building, where the Census interpolates along the
 * street (194 m off the county's own point at 2401 Courthouse Dr,
 * measurements/2026-11-18-search-address.md); where OpenStreetMap does not, the
 * Census is what finds it.
 */
const titleCase = (s: string) => s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(Nw|Ne|Sw|Se)\b/g, (m) => m.toUpperCase())

export function censusRows(payload: unknown, address: Address): GeoRow[] {
  const matches = (payload as { status?: unknown; matches?: unknown } | null)?.matches
  if (!Array.isArray(matches)) return []
  const out: GeoRow[] = []
  for (const m of matches as { matched?: unknown; lat?: unknown; lon?: unknown }[]) {
    const lat = Number(m.lat)
    const lon = Number(m.lon)
    if (typeof m.matched !== 'string' || !Number.isFinite(lat) || !Number.isFinite(lon)) continue
    const [line, ...rest] = m.matched.split(',').map((x) => x.trim())
    const house = /^(\d+[A-Za-z]?)\s+(.+)$/.exec(line ?? '')
    if (house === null || !sameHouse(address, house[1], house[2])) continue
    const where = rest.filter((x) => !/^\d{5}/.test(x)).map((x, i) => (i === 0 ? titleCase(x) : x)).join(', ')
    out.push({ id: `c${lat.toFixed(5)},${lon.toFixed(5)}`, name: titleCase(line), where, at: { lat, lon }, osmKey: '', osmValue: '' })
  }
  return out
}

/** "425 E Pinner St, Suffolk, VA": the line and the town the Census wants, or null when it was told neither a state nor a zip (it needs one). */
export function censusAddress(address: Address): string | null {
  const place = parsePlaceQuery(address.town)
  const town = place.town === null ? address.town : `${place.town.name}, ${place.town.state}`
  const hasState = place.state !== null || /\b[A-Za-z]{2}\b\s*\d{0,5}\s*$/.test(address.town) || /\b\d{5}\b/.test(address.town)
  return town === '' || !hasState ? null : `${address.line}, ${town}`
}

async function askCensus(address: Address, signal?: AbortSignal): Promise<GeoRow[] | null> {
  const line = censusAddress(address)
  if (line === null) return null
  try {
    const r = await fetch('/api/census', { method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address: line }) })
    if (!r.ok) return null
    const body = (await r.json()) as { status?: unknown }
    return body.status === 'ok' ? censusRows(body, address) : null
  } catch {
    return null
  }
}

/** `words`: what the search by words would send (parseQuery's geocoderText), asked when no house matches. */
export async function geocodeAddress(address: Address, words: string, signal?: AbortSignal, enter = false): Promise<GeoAnswer> {
  let answered = false
  /* A function, so the check after each await is read afresh. */
  const stopped = () => signal?.aborted === true
  const houses = (got: House[] | null): GeoRow[] => {
    if (got !== null) answered = true
    const out: GeoRow[] = []
    /* One house once: the building and the pub in it are one pin, and three rows of one name and line are one row. */
    for (const h of got ?? []) if (sameHouse(address, h.number, h.street) && !out.some((o) => distanceMeters(o.at, h.row.at) < 30 || (o.name === h.row.name && o.where === h.row.where))) out.push(h.row)
    return out
  }
  for (const text of [address.full, ...(address.bare === null ? [] : [address.bare])]) {
    const photon = houses(await ask(photonUrlFor(text), photonHouses, signal))
    if (stopped()) return { status: 'aborted' }
    if (photon.length > 0) return { status: 'ok', rows: [], addresses: photon }
    const osm = houses(await askNominatim({ q: text, addressdetails: '1' }, nominatimHouses, signal))
    if (stopped()) return { status: 'aborted' }
    if (osm.length > 0) return { status: 'ok', rows: [], addresses: osm }
  }
  /* Neither OpenStreetMap gazetteer has the house: the Census geocoder, through this app's function. */
  const census = (await askCensus(address, signal)) ?? []
  if (stopped()) return { status: 'aborted' }
  if (census.length > 0) return { status: 'ok', rows: [], addresses: census }
  /* No house by that number: the words, as any other search. */
  const byWords = await geocodeWords(words, signal, enter)
  return byWords.status === 'failed' && answered ? { status: 'ok', rows: [], addresses: [] } : byWords
}

/** The spot picker's question, asked (src/core/spotSearch.ts geoAsk). */
export function geocodeAsk(a: GeoAsk, signal?: AbortSignal, enter = false): Promise<GeoAnswer> {
  return a.kind === 'address' ? geocodeAddress(a.address, a.text, signal, enter) : geocodePlace(a.place, signal, enter)
}
