import { describe, expect, it } from 'vitest'
import { askText, nameVariants, parsePlaceQuery, spellings, typeLabel } from './placeQuery.ts'
import { addressParts, geoAsk, rankResults, rowQuery, sameHouse, streetKind, parseQuery, type GeoRow } from './spotSearch.ts'

/*
 * SIMPLE-5, S4/B4. "Zekes restaurant Virginia beach" said "Nothing found by
 * that name": the town was stripped, "restaurant" was kept and sent, no
 * position told the geocoder where, and Zeke's has an apostrophe nobody typed.
 */
describe('parsePlaceQuery: the town, the category and the name come apart', () => {
  it('"Zekes restaurant Virginia beach" is the name "zekes", the category "restaurant", biased to Virginia Beach', () => {
    const p = parsePlaceQuery('Zekes restaurant Virginia beach')
    expect(p.nameWords).toEqual(['zekes'])
    expect(p.categories).toEqual(['restaurant'])
    expect(p.town?.name).toBe('Virginia Beach')
    expect(p.state).toBe('VA')
    expect(p.bias).toEqual({ lat: 36.85, lon: -75.98 })
    /* The name alone first, the spellings, the category put back last. */
    expect(p.variants).toEqual(['zekes', "zeke's", 'zeke', 'zekes restaurant'])
  })

  it('a state and a zip after the town are dropped too, and "va beach" is Virginia Beach', () => {
    expect(parsePlaceQuery("Chicho's Pizza Virginia Beach, VA 23451").nameWords).toEqual(['chichos'])
    const p = parsePlaceQuery('chichos pizza va beach')
    expect(p.town?.name).toBe('Virginia Beach')
    expect(p.nameWords).toEqual(['chichos'])
  })

  it('a town in FRONT of the words is part of the name: "Norfolk Botanical Garden" keeps Norfolk, and still biases to it', () => {
    const p = parsePlaceQuery('Norfolk Botanical Garden')
    expect(p.nameWords).toEqual(['norfolk', 'botanical', 'garden'])
    expect(p.town?.name).toBe('Norfolk')
    expect(p.bias).toEqual({ lat: 36.85, lon: -76.29 })
  })

  it('a category that is the name is not stripped away: "beach", "mount trashmore park"', () => {
    expect(parsePlaceQuery('beach').nameWords).toEqual(['beach'])
    expect(parsePlaceQuery('virginia beach').nameWords).toEqual(['virginia', 'beach'])
    const p = parsePlaceQuery('mount trashmore park virginia beach')
    expect(p.nameWords).toEqual(['mount', 'trashmore'])
    /* "park" goes back as the last variant, for a name that has it. */
    expect(p.variants.at(-1)).toBe('mount trashmore park')
  })

  it('no town typed: no position at all (the venue and the map are never the bias)', () => {
    const p = parsePlaceQuery('Zekes restaurant')
    expect(p.town).toBeNull()
    expect(p.bias).toBeNull()
  })

  it('askText puts the town back for the geocoder', () => {
    const p = parsePlaceQuery('Zekes restaurant Virginia beach')
    expect(askText(p, "zeke's")).toBe("zeke's Virginia Beach VA")
  })
})

describe('spellings: "Zekes" is "Zeke\'s" or "Zeke"', () => {
  it('a plural-looking name gets the possessive and the stem', () => {
    expect(spellings('zekes')).toEqual(['zekes', "zeke's", 'zeke'])
    expect(spellings("rudee's")).toEqual(["rudee's", 'rudees', 'rudee'])
  })
  it('no change for a word that is not a plural-looking name', () => {
    expect(spellings('beach')).toEqual(['beach'])
    expect(spellings('moss')).toEqual(['moss'])
  })
  it('nameVariants varies one word at a time and stops at five', () => {
    expect(nameVariants(['watermans', 'surf', 'grill'])).toEqual(['watermans surf grill', "waterman's surf grill", 'waterman surf grill'])
    expect(nameVariants(['a', 'bobs', 'cats', 'dads', 'eves']).length).toBeLessThanOrEqual(5)
  })
})

describe('the row filter holds the NAME, not the category', () => {
  const zekes: GeoRow = { id: 'p1', name: "Zeke's", where: 'Virginia Beach, VA', at: { lat: 36.85, lon: -75.98 }, osmKey: 'amenity', osmValue: 'restaurant' }
  it('"zekes restaurant" matched nothing before: the row has no "restaurant" in its name', () => {
    const q = parseQuery('Zekes restaurant Virginia beach')
    expect(rankResults(q, [], [zekes], null)).toEqual([])
  })
  it('with the category left out, Zeke\'s is the first result, typed "Restaurant", with its distance', () => {
    const q = parseQuery('Zekes restaurant Virginia beach')
    const p = parsePlaceQuery('Zekes restaurant Virginia beach')
    const out = rankResults(rowQuery(q, p), [], [zekes], { lat: 36.9, lon: -75.98 })
    expect(out.map((r) => r.name)).toEqual(["Zeke's"])
    expect(out[0].type).toBe('Restaurant')
    expect(out[0].km).toBeGreaterThan(5)
    expect(out[0].km).toBeLessThan(6)
  })
  it('a small typo still matches (one letter in a long name)', () => {
    const q = parseQuery('Watermns Virginia Beach')
    const p = parsePlaceQuery('Watermns Virginia Beach')
    const row: GeoRow = { ...zekes, name: "Waterman's Surf Grill" }
    expect(rankResults(rowQuery(q, p), [], [row], null).map((r) => r.name)).toEqual(["Waterman's Surf Grill"])
  })
})

describe('typeLabel: what kind of place, in words', () => {
  it('names the usual ones and says nothing for the rest', () => {
    expect(typeLabel('amenity', 'restaurant')).toBe('Restaurant')
    expect(typeLabel('natural', 'beach')).toBe('Beach')
    expect(typeLabel('leisure', 'park')).toBe('Park')
    expect(typeLabel('man_made', 'pier')).toBe('Pier')
    expect(typeLabel('place', 'suburb')).toBe('Neighborhood')
    expect(typeLabel('building', 'yes')).toBeNull()
    expect(typeLabel('', '')).toBeNull()
  })
})

describe('an address typed the way people type it', () => {
  it('splits the town off the street when no comma does: the street is the street', () => {
    const a = addressParts('2237 Pacific Ave Va Beach')
    expect(a?.line).toBe('2237 Pacific Ave')
    expect(a?.street).toEqual(['pacific'])
    expect(a?.town).toBe('Va Beach')
    expect(a?.full).toBe('2237 Pacific Ave, Va Beach')
  })
  it('a direction is not the end of a street', () => {
    expect(addressParts('117 W Main Street Norfolk')?.line).toBe('117 W Main Street')
  })
  it('a typed comma form is untouched', () => {
    const a = addressParts('425 E Pinner St, Suffolk, VA 23434')
    expect(a?.full).toBe('425 E Pinner St, Suffolk, VA 23434')
    expect(a?.town).toBe('Suffolk, VA 23434')
  })
  it('streetKind reads "Avenue" and "Ave" as one', () => {
    expect(streetKind('1200 Atlantic Avenue')).toBe('ave')
    expect(streetKind('1200 Atlantic Ave')).toBe('ave')
    expect(streetKind('Atlantic Shores Drive')).toBe('dr')
    expect(streetKind('Atlantic')).toBeNull()
  })
  it('"1200 Atlantic Ave" is not "1200 Atlantic Shores Drive" (one shared word used to be enough)', () => {
    const a = addressParts('1200 Atlantic Ave Virginia Beach')
    expect(a).not.toBeNull()
    expect(sameHouse(a!, '1200', 'Atlantic Shores Drive')).toBe(false)
    expect(sameHouse(a!, '1200', 'Atlantic Avenue')).toBe(true)
  })
  it('a short form or a typo of the street still matches the house', () => {
    const gb = addressParts('717 Gen Booth Blvd Virginia Beach')
    expect(sameHouse(gb!, '717', 'General Booth Boulevard')).toBe(true)
    const warwick = addressParts('2506 Warwik Blvd Newport News')
    expect(sameHouse(warwick!, '2506', 'Warwick Boulevard')).toBe(true)
  })
  it('geoAsk sends the place query with it, so the words path knows the town', () => {
    const a = geoAsk('Zekes restaurant Virginia beach', false)
    expect(a?.kind).toBe('words')
    expect(a?.place.town?.name).toBe('Virginia Beach')
    expect(geoAsk('2237 Pacific Ave Va Beach', false)?.kind).toBe('address')
  })
})
