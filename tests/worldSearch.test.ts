import { existsSync, readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { markNominatim, NOMINATIM_URL, PHOTON_URL } from '../src/lib/search.ts'
import { replayFetchPlaces, type PlacesCase } from './searchPlacesRun.ts'
import { runPicker } from './searchAddressRun.ts'
import { judgeWorld, WORLD_SPOTS, type WorldFixture } from './worldSearchRun.ts'
import { exactName, groupOf, minorRow, parseQuery, words } from '../src/core/spotSearch.ts'
import { askText, parsePlaceQuery } from '../src/core/placeQuery.ts'
import { fold, tailCountry } from '../src/core/worldPlace.ts'
import { photonRows } from '../src/lib/spotSearchData.ts'

/*
 * SIMPLE-6, H11: SEARCH WORKS WORLDWIDE. 6 Dec, 4:57 PM: "El Zonte el
 * salvador" said "Nothing found by that name." Photon's first row was El
 * Zonte, El Salvador; the picker dropped every row outside the US. The 15
 * world spots, typed alone and with their country, replayed from the answers
 * the live services gave (scripts/live-world-search.mjs --record; table in
 * measurements/*-world-search.md). Bar: 14 of 15 in the first three rows.
 *
 * KNOWN MISSES, name alone: "Lofoten". OpenStreetMap's archipelago is not
 * found by its name in either gazetteer (Photon and Nominatim answer streets
 * in the Netherlands and a dwelling in Sweden); with "Norway" it finds a place
 * in the islands. Everything else is held here, so a change that loses a
 * spot fails.
 */
const KNOWN_MISSES = ['w13']
const FIXTURE = new URL('./fixtures/world-search.json', import.meta.url)
const recorded = existsSync(FIXTURE)
const fixture = (recorded ? JSON.parse(readFileSync(FIXTURE, 'utf8')) : { recorded: '', userAgent: '', note: '', cases: [] }) as WorldFixture
const asked: string[] = []
const realFetch = globalThis.fetch
beforeAll(() => {
  const asPlaces = fixture.cases.map((c): PlacesCase => ({ id: c.id, kind: 'park', query: c.query, refSource: '', toleranceM: 0, responses: c.responses }))
  globalThis.fetch = replayFetchPlaces(asPlaces, asked)
})
afterAll(() => {
  globalThis.fetch = realFetch
})

async function verdict(id: string) {
  const c = fixture.cases.find((x) => x.id === id)!
  markNominatim(0)
  const run = await runPicker(c.query)
  return { c, run, v: judgeWorld(WORLD_SPOTS[c.spot], run) }
}

describe.skipIf(!recorded)('the 15 world spots, from saved answers', () => {
  it('the saved run: 30 searches, each with answers, asked with the project identity', () => {
    expect(fixture.cases).toHaveLength(30)
    expect(fixture.userAgent).toBe('ScoutNGo (+https://github.com/Jwillyah/scoutngo)')
    for (const c of fixture.cases) expect(Object.keys(c.responses).length, c.query).toBeGreaterThan(0)
  })

  it('"El Zonte el salvador", the evidence: El Zonte, El Salvador, first', async () => {
    const { run, v } = await verdict('c1')
    console.log('El Zonte el salvador:', run.results.slice(0, 3).map((r) => `${r.name} (${r.where})`))
    expect(v.pass, v.why).toBe(true)
    expect(v.at).toBe(1)
  }, 20_000)

  it('typed with the country: 15 of 15 in the first three rows (bar 14)', async () => {
    const out: string[] = []
    let hits = 0
    for (const c of fixture.cases.filter((x) => x.id.startsWith('c'))) {
      const { v } = await verdict(c.id)
      out.push(`${v.pass ? 'HIT ' : 'MISS'} ${c.query}: ${v.why}`)
      if (v.pass) hits += 1
      else expect.soft(v.pass, `${c.query}: ${v.why}`).toBe(true)
    }
    console.log(out.join('\n'))
    expect(hits).toBeGreaterThanOrEqual(14)
  }, 120_000)

  it('typed alone: 14 of 15, the one miss named (Lofoten)', async () => {
    const out: string[] = []
    let hits = 0
    for (const c of fixture.cases.filter((x) => x.id.startsWith('w'))) {
      const { v } = await verdict(c.id)
      out.push(`${v.pass ? 'HIT ' : 'MISS'} ${c.query}: ${v.why}`)
      if (v.pass) hits += 1
      expect.soft(v.pass, `${c.query}: ${v.why}`).toBe(!KNOWN_MISSES.includes(c.id))
    }
    console.log(out.join('\n'))
    expect(hits).toBeGreaterThanOrEqual(14)
  }, 120_000)

  it('only the typed words went out: no position, nothing but Photon and Nominatim', () => {
    expect(asked.length).toBeGreaterThan(0)
    for (const u of asked) {
      expect(u.startsWith(PHOTON_URL) || u.startsWith(NOMINATIM_URL), u).toBe(true)
      const p = new URL(u).searchParams
      /* No town was typed in any of these, so no bias point either. */
      for (const k of ['lat', 'lon', 'viewbox']) expect(p.has(k), u).toBe(false)
    }
  })
})

describe('the words, read on the phone', () => {
  it('a country at the end is a bias, not part of the name', () => {
    const pq = parsePlaceQuery('El Zonte el salvador')
    expect(pq.nameWords).toEqual(['el', 'zonte'])
    expect(pq.country?.iso).toBe('sv')
    expect(askText(pq, pq.variants[0])).toBe('el zonte El Salvador')
    expect(parsePlaceQuery('Pipeline Hawaii').country?.iso).toBe('us')
    expect(parsePlaceQuery('Uluwatu Bali').country?.iso).toBe('id')
    expect(parsePlaceQuery('Raglan New Zealand').nameWords).toEqual(['raglan'])
    /* A country alone is a search for the country. */
    expect(parsePlaceQuery('peru').country).toBeNull()
    expect(tailCountry(['peru'])).toBeNull()
    /* A US town still reads as before. */
    expect(parsePlaceQuery('Zekes restaurant Virginia beach').town?.name).toBe('Virginia Beach')
    expect(parsePlaceQuery('Zekes restaurant Virginia beach').country).toBeNull()
  })

  it('accents: matched folded, sent as typed ("Nazaré" went out as "nazar")', () => {
    expect(fold('Nazaré')).toBe('Nazare')
    expect(fold('Lofoten Bø')).toBe('Lofoten Bo')
    expect(words('Nazaré')).toEqual(['nazare'])
    expect(exactName(['nazare'], 'Nazaré')).toBe(true)
    expect(exactName(words('Nazaré'), 'Nazare')).toBe(true)
    expect(exactName(['nazare'], 'Nazareth')).toBe(false)
    expect(parseQuery('Nazaré').geocoderText).toBe('nazaré')
    expect(parsePlaceQuery('Nazaré').variants[0]).toBe('nazaré')
    expect(parsePlaceQuery('Méxicali mexico').country?.iso).toBe('mx')
  })

  it('a row is the name typed only when its whole name is the words', () => {
    expect(exactName(['raglan'], 'Raglan')).toBe(true)
    expect(exactName(['raglan'], 'Raglan Township')).toBe(false)
    expect(exactName(['jeffreys', 'bay'], 'Jeffreys Bay')).toBe(true)
    expect(minorRow({ osmKey: 'place', osmValue: 'locality' })).toBe(true)
    expect(minorRow({ osmKey: 'natural', osmValue: 'bay' })).toBe(true)
    expect(minorRow({ osmKey: 'place', osmValue: 'town' })).toBe(false)
    expect(minorRow({ osmKey: 'leisure', osmValue: 'park' })).toBe(false)
  })

  it('a shop with "surf" in its name is a business, not a beach', () => {
    expect(groupOf({ osmKey: 'shop', osmValue: 'clothes', name: 'Ericeira Surf & Skate' })).toBe('business')
    expect(groupOf({ osmKey: 'sport', osmValue: 'surfing', name: 'Supertubos' })).toBe('beach')
    expect(groupOf({ osmKey: 'highway', osmValue: 'path', name: 'S-Turns surf access' })).toBe('beach')
  })

  it("Photon's rows keep the US by default, any one country, or all, with the country said under the name", () => {
    const body = { features: [
      { properties: { name: 'El Zonte', osm_key: 'place', osm_value: 'village', state: 'La Libertad', country: 'El Salvador', countrycode: 'SV', osm_type: 'N', osm_id: 1 }, geometry: { coordinates: [-89.44, 13.49] } },
      { properties: { name: 'Zonte Rd', osm_key: 'highway', osm_value: 'residential', state: 'Virginia', country: 'United States', countrycode: 'US', osm_type: 'W', osm_id: 2 }, geometry: { coordinates: [-76, 36.8] } },
    ] }
    expect(photonRows(body).map((r) => r.name)).toEqual(['Zonte Rd'])
    expect(photonRows(body, 'sv').map((r) => `${r.name}, ${r.where}`)).toEqual(['El Zonte, La Libertad, El Salvador'])
    expect(photonRows(body, null)).toHaveLength(2)
  })
})
