import { describe, expect, it } from 'vitest'
import { distanceMeters } from '../src/core/geo.ts'
import { geoAsk, localPool, ownSpots, parseQuery, rankResults, rowQuery, type GeoRow } from '../src/core/spotSearch.ts'
import { kindWord, matchRung, NEAR_FIRST_MI, oneList, ROWS_FIRST } from '../src/core/resultOrder.ts'
import { PICKER_SPOTS } from '../src/lib/spotSearchData.ts'

/*
 * SIMPLE-8b, 1.11 (9 Dec 5:58–6:01 PM phone check): "Zekes" put Zekes Island,
 * NC and three Latvian villages above Zeke's, the restaurant 8 mi away, in a
 * Businesses section at the bottom; "Taste" showed French hamlets. The rows
 * are the shapes the geocoders answer, written out by hand with places about
 * where they are; nothing is asked. The current spot is the oceanfront; its
 * miles are worked out here, on the phone, and never sent.
 */
const VB = { lat: 36.85, lon: -75.98 }
const COAST = PICKER_SPOTS.map((s) => s.at)
const row = (id: string, name: string, where: string, lat: number, lon: number, osmKey: string, osmValue: string, country = 'US'): GeoRow => ({ id, name, where, at: { lat, lon }, osmKey, osmValue, country })
const mi = (at: { lat: number; lon: number }) => distanceMeters(VB, at) / 1609.344

/* As the picker runs it (src/components/SpotPicker.tsx): our spots on the phone, the rows held against the name's words, then one list. */
const picker = (typed: string, rows: GeoRow[], from: typeof VB | null = VB) => {
  const q = parseQuery(typed)
  const own = ownSpots(q, from, PICKER_SPOTS, localPool([], []))
  const asked = geoAsk(typed, own.length > 0)
  const rq = asked === null ? q : rowQuery(q, asked.place)
  const ranked = rankResults(rq, own, rows, from, [], COAST)
  return { ranked, list: oneList(rq.words, ranked, from) }
}

const ZEKES = [
  row('zi', 'Zekes Island', 'New Hanover County, North Carolina', 33.955, -77.935, 'place', 'island'),
  row('lv1', 'Zeķes', 'Ķekava parish, Latvia', 56.83, 24.2, 'place', 'village', 'LV'),
  row('lv2', 'Zeķes', 'Ogre municipality, Latvia', 56.8, 24.6, 'place', 'village', 'LV'),
  row('lv3', 'Zeķes', 'Tukums municipality, Latvia', 56.97, 23.15, 'place', 'village', 'LV'),
  row('zr', "Zeke's", 'Virginia Beach, Virginia', 36.85, -76.125, 'amenity', 'restaurant'),
]
const TASTE = [
  row('fr1', 'Taste', 'Lot-et-Garonne, France', 44.35, 0.42, 'place', 'hamlet', 'FR'),
  row('fr2', 'La Taste', 'Landes, France', 43.75, -0.95, 'place', 'hamlet', 'FR'),
  row('fr3', 'Taste', 'Gers, France', 43.6, 0.2, 'place', 'hamlet', 'FR'),
  row('tu', 'Taste Unlimited', 'Virginia Beach, Virginia', 36.862, -76.02, 'shop', 'deli'),
]

describe('"Zekes" at the oceanfront: Zeke\'s, 8 mi away, first', () => {
  it('the fixture is the report: Zeke\'s about 8 mi from the spot, the island 200 mi, Latvia an ocean away', () => {
    expect(mi(ZEKES[4].at)).toBeGreaterThan(7)
    expect(mi(ZEKES[4].at)).toBeLessThan(9)
    expect(mi(ZEKES[0].at)).toBeGreaterThan(NEAR_FIRST_MI)
  })
  it('in sections (the order as it was), the restaurant came last, under the island and the villages', () => {
    const { ranked } = picker('Zekes', ZEKES)
    console.log('Zekes in sections:', ranked.map((r) => `${r.name} [${r.group}]`).join(' | '))
    expect(ranked.at(-1)?.name).toBe("Zeke's")
  })
  it('in one list, the restaurant first, then the rest', () => {
    const { list } = picker('Zekes', ZEKES)
    console.log('Zekes in one list:', list.map((r) => `${r.name} ${Math.round(mi(r.at))} mi`).join(' | '))
    expect(list[0].name).toBe("Zeke's")
    expect(list).toHaveLength(5)
  })
})

describe('"Taste" at the oceanfront: the Taste Unlimited down the road before French hamlets', () => {
  it('one list, nearest first, though a hamlet is named "Taste" exactly', () => {
    const { ranked, list } = picker('Taste', TASTE)
    console.log('Taste in sections:', ranked.map((r) => r.name).join(' | '), '· in one list:', list.map((r) => r.name).join(' | '))
    expect(ranked[0].name).not.toBe('Taste Unlimited')
    expect(list[0].name).toBe('Taste Unlimited')
    expect(list[0].group).toBe('business')
  })
})

describe('the rule', () => {
  it('anything within 50 mi first, whatever its kind; then how well the name holds the words; then the miles', () => {
    const rows = [
      row('far-exact', 'Rudee Point', 'Somewhere, Maine', 44.0, -69.0, 'place', 'village'),
      row('near-words', 'The Rudee Point Bar', 'Virginia Beach, Virginia', 36.83, -75.97, 'amenity', 'bar'),
      row('near-exact', 'Rudee Point', 'Virginia Beach, Virginia', 36.86, -76.2, 'place', 'hamlet'),
    ]
    const { list } = picker('Rudee Point', rows)
    const ids = list.map((r) => r.id)
    expect(ids.indexOf('near-exact')).toBeLessThan(ids.indexOf('near-words'))
    expect(ids.indexOf('near-words')).toBeLessThan(ids.indexOf('far-exact'))
  })
  it('a place known the world over, typed exactly, still leads (SIMPLE-8, 4.14: "Lisbon" is Lisbon, Portugal)', () => {
    const rows = [row('pt', 'Lisbon', 'Portugal', 38.72, -9.14, 'place', 'city', 'PT'), row('oh', 'Lisbon Diner', 'Norfolk, Virginia', 36.88, -76.25, 'amenity', 'restaurant')]
    rows[0].prominent = true
    expect(picker('Lisbon', rows).list[0].id).toBe('pt')
  })
  it('with no location: no miles, so the order as before: our own spots first (G4), the towns after', () => {
    const { list } = picker('beach', [row('nd', 'Beach Lake', 'Wayne County, Pennsylvania', 41.6, -75.15, 'place', 'village')], null)
    expect(list[0].match).toBeDefined()
    expect(list.at(-1)?.id).toBe('nd')
  })
  it('the match rungs, as src/core/spotFind.ts counts them', () => {
    const w = parseQuery('zekes').words
    expect(matchRung(w, { name: "Zeke's" })).toBe(0)
    expect(matchRung(w, { name: 'Zeķes' })).toBe(0)
    expect(matchRung(w, { name: 'Zekes Island' })).toBe(1)
    expect(matchRung(w, { name: 'Something else' })).toBe(5)
  })
  it('eight rows before "More"', () => {
    expect(ROWS_FIRST).toBe(8)
  })
  it('each row\'s kind is a word on it: the geocoder\'s own, else the group\'s', () => {
    expect(kindWord({ type: 'Restaurant', group: 'business' })).toBe('Restaurant')
    expect(kindWord({ type: null, group: 'town' })).toBe('Town')
    expect(kindWord({ group: 'spot' })).toBe('Spot')
  })
})
