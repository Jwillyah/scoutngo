import { describe, expect, it } from 'vitest'
import { PICKER_KNOWN, PICKER_SPOTS } from '../src/lib/spotSearchData.ts'
import { SURF_SPOTS } from '../src/data/surfSpots.ts'
import { NEAREST_PICKS, nearSpots } from '../src/core/knownSpots.ts'
import { camSpots, readsBare } from '../src/core/curatedNames.ts'
import { words } from '../src/core/spotSearch.ts'
import { distanceMeters } from '../src/core/geo.ts'

/*
 * SIMPLE-8b, 1.12 (10 Dec 8:47 AM fresh install): Find a spot had two spots
 * called "Virginia Beach", the cams "Virginia Beach, Croatan" and "Virginia
 * Beach, North End" cut at the comma. Every spot the app lists by itself has
 * a name of its own, and keeps its id.
 */
const VB = { lat: 36.85, lon: -75.98 }
const key = (name: string) => words(name).join(' ')

describe('every curated spot has a name of its own', () => {
  it('no two spots in the picker share a name (apostrophes, case and accents aside)', () => {
    const seen = new Map<string, string>()
    const twice: string[] = []
    for (const s of PICKER_SPOTS) {
      const k = key(s.name)
      if (seen.has(k)) twice.push(`${s.name} (${seen.get(k)} and ${s.id})`)
      else seen.set(k, s.id)
    }
    expect(twice).toEqual([])
  })

  it('Virginia Beach: the Croatan and North End cams are our Croatan and North End, not two "Virginia Beach" rows', () => {
    const named = PICKER_SPOTS.filter((s) => Math.abs(s.at.lat - VB.lat) < 0.2 && Math.abs(s.at.lon - VB.lon) < 0.2).map((s) => s.name)
    expect(named).not.toContain('Virginia Beach')
    expect(named.filter((n) => n === 'Croatan')).toHaveLength(1)
    expect(named.filter((n) => n === 'North End')).toHaveLength(1)
    const near = nearSpots(VB, PICKER_SPOTS.map((s) => ({ id: s.id, name: s.name, at: s.at, facing: s.facing, state: s.state })), NEAREST_PICKS).map((n) => n.spot.name)
    expect(new Set(near).size).toBe(near.length)
  })

  it('ids do not change: our spots keep theirs, every other row is a cam under its own id', () => {
    const camIds = new Set(PICKER_KNOWN.map((k) => k.id))
    for (const s of SURF_SPOTS) expect(PICKER_SPOTS.find((p) => p.id === s.id)?.name).toBe(s.name)
    for (const s of PICKER_SPOTS.slice(SURF_SPOTS.length)) expect(camIds.has(s.id)).toBe(true)
  })

  it('the rule on a few made-up cams: the town while it is alone, the part when two share it, the whole name for a side', () => {
    const cam = (id: string, name: string, lat: number) => ({ id, name, at: { lat, lon: -70 }, facing: 90 })
    const out = camSpots([cam('a', 'Alpha Beach', 30), cam('b', 'Alpha Beach, Rocky Point', 30.1), cam('c', 'Alpha Beach, North', 30.2), cam('d', 'Bravo, Main Pier', 31)], [])
    expect(out.map((s) => s.name)).toEqual(['Alpha Beach', 'Rocky Point', 'Alpha Beach, North', 'Bravo'])
    expect(out.map((s) => s.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(out[1].town).toBe('Alpha Beach')
  })
})

/*
 * SIMPLE-8b, decided 10 Dec: "spot renames only where names collide, and the
 * new name must match the coordinates (an "Oahu" spot only becomes "Pipeline"
 * if it sits at Pipeline)". Each cam spot against its own cam.
 */
describe('a rename only where names collide, and only to the cam\'s own place', () => {
  const cams = new Map(PICKER_KNOWN.map((k) => [k.id, k]))
  const camSpotsShown = PICKER_SPOTS.slice(SURF_SPOTS.length)
  const head = (name: string) => name.split(',')[0].trim()
  const part = (name: string) => name.split(',').slice(1).join(',').trim()
  const heads = new Map<string, number>()
  for (const k of PICKER_KNOWN) heads.set(key(head(k.name)), (heads.get(key(head(k.name))) ?? 0) + 1)
  const ours = new Set(SURF_SPOTS.flatMap((s) => [s.name, ...s.aliases]).map(key))

  it('no rename without a collision: a cam whose town no other cam or spot of ours has keeps it', () => {
    const moved: string[] = []
    for (const s of camSpotsShown) {
      const k = cams.get(s.id)!
      if (heads.get(key(head(k.name))) === 1 && !ours.has(key(head(k.name))) && key(s.name) !== key(head(k.name))) moved.push(`${k.name} -> ${s.name}`)
    }
    expect(moved).toEqual([])
  })

  it('every new name is the cam\'s own words: its part, its town and part ("Del Mar · 17th St", SIMPLE-8c), or its whole name (with the state when two states share it)', () => {
    for (const s of camSpotsShown) {
      const k = cams.get(s.id)!
      const own = [head(k.name), part(k.name), `${head(k.name)} · ${part(k.name)}`, k.name, `${k.name} (${k.state})`, `${head(k.name)} (${k.state})`, `${part(k.name)} (${k.state})`].filter((n) => n !== '' && n !== ' ()')
      expect(own, k.name).toContain(s.name)
    }
  })

  it('a name taken from the part is not the name of another place more than 5 km away', () => {
    const places = [...SURF_SPOTS.flatMap((s) => [s.name, ...s.aliases].map((n) => ({ n, at: s.at }))), ...PICKER_KNOWN.flatMap((k) => [k.name, head(k.name), part(k.name)].filter((n) => n !== '').map((n) => ({ n, at: k.at })))]
    const wrong: string[] = []
    for (const s of camSpotsShown) {
      const k = cams.get(s.id)!
      if (key(s.name) === key(head(k.name)) || key(s.name) !== key(part(k.name))) continue
      const far = places.filter((p) => key(p.n) === key(s.name) && distanceMeters(p.at, k.at) > 5000)
      if (far.length > 0) wrong.push(`${k.name} -> ${s.name}, also ${far.map((p) => `${p.n} at ${p.at.lat},${p.at.lon}`).join('; ')}`)
    }
    expect(wrong).toEqual([])
  })

  it('a sample of renames against where those places are (each cam within 2 km of the place its new name says)', () => {
    /* Published positions, rounded: the place, not the cam. */
    const PLACES: Record<string, { lat: number; lon: number }> = {
      'hi-oahu-pipeline': { lat: 21.665, lon: -158.052 },
      'hi-oahu-laniakea': { lat: 21.619, lon: -158.085 },
    }
    for (const [id, at] of Object.entries(PLACES)) {
      const s = camSpotsShown.find((x) => x.id === id)
      expect(s, id).toBeDefined()
      expect(distanceMeters(s!.at, at), id).toBeLessThan(2000)
    }
    const name = (id: string) => camSpotsShown.find((x) => x.id === id)?.name
    expect(name('hi-oahu-pipeline')).toBe('Pipeline')
  })

  it('"Oahu, Sunset Beach" is never just "Sunset Beach": the North Carolina town\'s cam has that name, 8,000 km away', () => {
    const s = camSpotsShown.find((x) => x.id === 'hi-oahu-sunset-beach')
    expect(s?.name).not.toBe('Sunset Beach')
    expect(s?.name).toMatch(/^Oahu, Sunset Beach/)
  })

  it('the rule on made-up cams: a part another place far away is called stays with its town (before: "Rocky Point", the far cam\'s place)', () => {
    const cam = (id: string, name: string, lat: number) => ({ id, name, at: { lat, lon: -70 }, facing: 90 })
    const out = camSpots([cam('a', 'Alpha, Rocky Point', 30), cam('b', 'Alpha, Low Point', 30.1), cam('c', 'Bravo, Rocky Point', 40)], [])
    expect(out.map((s) => s.name)).toEqual(['Alpha, Rocky Point', 'Low Point', 'Bravo'])
    expect(out.map((s) => s.id)).toEqual(['a', 'b', 'c'])
  })

  /*
   * SIMPLE-8c, 0 (decided 11 Dec): "Renamed spots that read as a bare street
   * or condo keep their town: 'Del Mar · 17th St'". Before, "Del Mar, 17th
   * St" was "17th St" in the picker and on every screen that names the spot,
   * a street with no town.
   */
  it('a part that reads as a bare street or condo keeps its town in front', () => {
    const name = (id: string) => camSpotsShown.find((x) => x.id === id)?.name
    expect(name('ca-del-mar-17th-st')).toBe('Del Mar · 17th St')
    /* No shown name is a bare street or condo without its town. */
    const bare = camSpotsShown.filter((s) => readsBare(s.name) && !s.name.includes(' · ') && s.name !== s.aliases[0])
    expect(bare.map((s) => s.name)).toEqual([])
    /* A part that names a place of its own stays as it was. */
    expect(name('hi-oahu-pipeline')).toBe('Pipeline')
    expect(readsBare("Johnnie Mercer's Pier")).toBe(false)
    expect(readsBare('Main Street Pier')).toBe(false)
    /* A break named like a street keeps its name: Santa Cruz's Steamer Lane. */
    expect(readsBare('Steamer Lane')).toBe(false)
    expect(readsBare('C Street')).toBe(true)
    expect(readsBare('Sea Gull Condos')).toBe(true)
    /* SIMPLE-8c decisions, 3: hotels included. */
    expect(readsBare('Atlantic View Hotel')).toBe(true)
    expect(readsBare('Hotel del Coronado')).toBe(true)
    expect(readsBare('Seascape Beach Resort')).toBe(true)
  })

  it('the rule on made-up cams: a bare street renamed for a collision keeps its town; ids and the town line unchanged', () => {
    const cam = (id: string, name: string, lat: number) => ({ id, name, at: { lat, lon: -70 }, facing: 90 })
    const out = camSpots([cam('a', 'Alpha', 30), cam('b', 'Alpha, 17th St', 30.001), cam('c', 'Alpha, Sea Gull Condos', 30.002), cam('d', 'Alpha, Rocky Point', 30.003)], [])
    expect(out.map((s) => s.name)).toEqual(['Alpha', 'Alpha · 17th St', 'Alpha · Sea Gull Condos', 'Rocky Point'])
    expect(out.map((s) => s.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(out[1].town).toBe('Alpha')
  })
})
