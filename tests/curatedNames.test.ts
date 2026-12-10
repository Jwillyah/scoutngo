import { describe, expect, it } from 'vitest'
import { PICKER_KNOWN, PICKER_SPOTS } from '../src/lib/spotSearchData.ts'
import { SURF_SPOTS } from '../src/data/surfSpots.ts'
import { NEAREST_PICKS, nearSpots } from '../src/core/knownSpots.ts'
import { camSpots } from '../src/core/curatedNames.ts'
import { words } from '../src/core/spotSearch.ts'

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
