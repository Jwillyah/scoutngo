import { describe, expect, it } from 'vitest'
import { coastKm, genericOneWord, inChip, localPool, ownSpots, parseQuery, rankResults, type GeoRow } from '../src/core/spotSearch.ts'
import { NEAREST_PICKS, nearSpots, savedByDistance } from '../src/core/knownSpots.ts'
import { PICKER_SPOTS } from '../src/lib/spotSearchData.ts'
import { LIVE_LINE_MAX_AGE_MS, spotLiveLine, type HomeLine } from '../src/core/spotLiveLine.ts'

/*
 * SIMPLE-5, addendum 6, G4 (6 Dec 9:16 AM, a fresh install on scoutngo.com):
 * "beach" typed in "Where do you go?" answered "Beach, North Dakota" towns,
 * an empty Beaches tab, and a national A–Z spot list with Atlantic Beach, NC
 * first. The geocoder rows are the shapes Photon answers, written out; nothing
 * is asked.
 */
const VB = { lat: 36.85, lon: -75.98 }
const row = (id: string, name: string, where: string, lat: number, lon: number, osmKey: string, osmValue: string): GeoRow => ({ id, name, where, at: { lat, lon }, osmKey, osmValue })
const BEACH_ND = row('nd', 'Beach', 'Golden Valley County, North Dakota', 46.918, -104.005, 'place', 'city')
const BEACH_GA = row('ga', 'Beach', 'Ware County, Georgia', 31.3, -82.6, 'place', 'hamlet')
const VB_TOWN = row('vbt', 'Virginia Beach', 'Virginia', 36.85, -75.98, 'place', 'city')
const BEACH_CITY_TX = row('bct', 'Beach City', 'Chambers County, Texas', 29.66, -94.88, 'place', 'city')
const LONG_BEACH_NY = row('lbn', 'Long Beach', 'Nassau County, New York', 40.588, -73.658, 'place', 'city')
const PINE_BEACH_NJ = row('pbn', 'Pine Beach', 'Ocean County, New Jersey', 39.936, -74.17, 'place', 'town')
/* Inland, two words: shown, but after the coast's. */
const BEACH_LAKE_PA = row('blp', 'Beach Lake', 'Wayne County, Pennsylvania', 41.6, -75.15, 'place', 'village')
const ROWS = [BEACH_ND, BEACH_GA, BEACH_LAKE_PA, BEACH_CITY_TX, PINE_BEACH_NJ, LONG_BEACH_NY, VB_TOWN]
const COAST = PICKER_SPOTS.map((s) => s.at)
const VB_SPOTS = new Set(['Sandbridge', 'Croatan', 'Virginia Beach Pier', 'North End', '1st Street Jetty'])

const search = (text: string, from: typeof VB | null, rows: GeoRow[] = ROWS) => {
  const q = parseQuery(text)
  return rankResults(q, ownSpots(q, from, PICKER_SPOTS, localPool([], [])), rows, from, [], COAST)
}

describe('"beach" in Where do you go?', () => {
  it('with a location near Virginia Beach: our spots first, Virginia Beach spots before any other, "Beach, ND" hidden', () => {
    const got = search('beach', VB)
    console.log('beach @VB:', got.slice(0, 8).map((r) => `${r.group}:${r.name}${r.km === null ? '' : ` ${r.km.toFixed(1)} km`}`))
    expect(got[0].group).toBe('spot')
    const firstNonSpot = got.findIndex((r) => r.group !== 'spot')
    expect(firstNonSpot).toBeGreaterThan(0)
    expect(got.slice(firstNonSpot).every((r) => r.group !== 'spot')).toBe(true)
    /* The first spots are Virginia Beach's, within 25 km. */
    expect(got[0].km).not.toBeNull()
    expect(got[0].km!).toBeLessThan(25)
    expect(got.slice(0, 3).every((r) => (r.km ?? Infinity) < 25)).toBe(true)
    expect(got.some((r) => r.name === 'Atlantic Beach' && got.indexOf(r) < 3)).toBe(false)
    expect(got.find((r) => r.name === 'Beach')).toBeUndefined()
    /* The towns nearest the location first. Long Beach is one of our own cams' names, so it folds into our spots; Virginia Beach was too until SIMPLE-8b, 1.12 gave the Croatan and North End cams their own names: now the city is a town of its own. */
    const towns = got.filter((r) => r.group === 'town').map((r) => r.name)
    expect(towns).toEqual(['Virginia Beach', 'Pine Beach', 'Beach Lake', 'Beach City'])
  })

  it('without a location: our hand-made spots first (not Atlantic Beach, NC by the alphabet), towns nearest the US coast, "Beach, ND" hidden', () => {
    const got = search('beach', null)
    console.log('beach, no location:', got.slice(0, 8).map((r) => `${r.group}:${r.name}`), got.filter((r) => r.group === 'town').map((r) => r.name))
    expect(got[0].group).toBe('spot')
    expect(got[0].name).not.toBe('Atlantic Beach')
    expect(VB_SPOTS.has(got[0].name) || ['Wrightsville Beach', 'Mirlo Beach'].includes(got[0].name)).toBe(true)
    expect(got.find((r) => r.name === 'Beach')).toBeUndefined()
    const towns = got.filter((r) => r.group === 'town').map((r) => r.name)
    /* Nearest the US coast first: Beach Lake, PA, inland, last (the geocoder's own order had it first). */
    expect(towns[towns.length - 1]).toBe('Beach Lake')
    expect(towns).toContain('Pine Beach')
  })

  it('a town named only "Beach" still shows when nothing else matches', () => {
    const q = parseQuery('beach')
    const got = rankResults(q, [], [BEACH_ND], null, [], COAST)
    expect(got.map((r) => r.name)).toEqual(['Beach'])
  })

  it('one word that only names a kind of place is generic; a real name is not', () => {
    expect(genericOneWord('Beach')).toBe(true)
    expect(genericOneWord('Park')).toBe(true)
    expect(genericOneWord('Virginia Beach')).toBe(false)
    expect(genericOneWord('Sandbridge')).toBe(false)
  })

  it('the Beaches tab (behind PICKER_TABS) holds our spots when "beach" is typed', () => {
    const got = search('beach', VB)
    expect(got.filter((r) => inChip(r, 'beach')).length).toBeGreaterThan(0)
    expect(got.filter((r) => inChip(r, 'beach')).some((r) => VB_SPOTS.has(r.name))).toBe(true)
  })

  it('the coast distance: Beach, ND is far inland, Virginia Beach is on it', () => {
    expect(coastKm(BEACH_ND.at, COAST)).toBeGreaterThan(1000)
    expect(coastKm(VB_TOWN.at, COAST)).toBeLessThan(10)
  })
})

describe('the six nearest of our spots', () => {
  /* SIMPLE-8b, 1.12: five since the Croatan and North End cams are our Croatan and North End (they were a sixth row, "Virginia Beach"). */
  it('near Virginia Beach: up to six, nearest first, the oceanfront spots and Sandbridge among them, no name twice', () => {
    const near = nearSpots(VB, PICKER_SPOTS.map((s) => ({ id: s.id, name: s.name, at: s.at, facing: s.facing, state: s.state })), NEAREST_PICKS)
    console.log('nearest 6 @VB:', near.map((n) => `${n.spot.name} ${n.km.toFixed(1)} km`))
    expect(NEAREST_PICKS).toBe(6)
    expect(near.length).toBeGreaterThanOrEqual(5)
    expect(near.length).toBeLessThanOrEqual(6)
    expect(new Set(near.map((n) => n.spot.name)).size).toBe(near.length)
    for (let i = 1; i < near.length; i += 1) expect(near[i].km).toBeGreaterThanOrEqual(near[i - 1].km)
    const names = near.map((n) => n.spot.name)
    for (const n of ['Virginia Beach Pier', 'Croatan', '1st Street Jetty', 'North End']) expect(names).toContain(n)
  })

  it('saved spots nearest first with a location, as kept without one', () => {
    const saved = [
      { id: 'a', name: 'Far', at: { lat: 35.9, lon: -75.6 } },
      { id: 'b', name: 'Near', at: { lat: 36.84, lon: -75.97 } },
    ]
    expect(savedByDistance(VB, saved).map((s) => s.spot.name)).toEqual(['Near', 'Far'])
    expect(savedByDistance(null, saved).map((s) => [s.spot.name, s.km])).toEqual([
      ['Far', null],
      ['Near', null],
    ])
  })
})

describe('the live line under a spot', () => {
  const now = Date.UTC(2026, 11, 6, 14, 0)
  const held: HomeLine = { at: { lat: 36.8436, lon: -75.9713 }, when: now - 5 * 60_000, surf: '0–1 ft', quality: 'Poor', wind: '9 kt', side: 'onshore' }
  it('the home’s own spot: its surf, its call and its wind, as the home says them', () => {
    expect(spotLiveLine({ lat: 36.8436, lon: -75.9713 }, held, now)).toBe('0–1 ft · Poor · 9 kt onshore')
  })
  it('any other spot, nothing held, or too old: no line (never a guess)', () => {
    expect(spotLiveLine({ lat: 36.722, lon: -75.927 }, held, now)).toBeNull()
    expect(spotLiveLine({ lat: 36.8436, lon: -75.9713 }, null, now)).toBeNull()
    expect(spotLiveLine({ lat: 36.8436, lon: -75.9713 }, { ...held, when: now - LIVE_LINE_MAX_AGE_MS - 1 }, now)).toBeNull()
  })
  it('wind only off the coast; calm says no side', () => {
    expect(spotLiveLine(held.at, { ...held, surf: null, quality: null }, now)).toBe('9 kt onshore')
    expect(spotLiveLine(held.at, { ...held, wind: 'Calm' }, now)).toBe('0–1 ft · Poor · Calm')
  })
})
