import { describe, expect, it } from 'vitest'
import { WIND_BEACH_MI, windSideAt, windSideWords } from '../src/core/homeDay.ts'
import { distanceMeters } from '../src/core/geo.ts'
import { nearestBeach } from '../src/lib/surfBeach.ts'
import { COAST_CAMS } from '../src/data/coastCams.ts'

/*
 * THE WIND WORD A LITTLE INLAND (SIMPLE-5 addendum 4, E1, at 25 mi; H6 near
 * Norfolk: the Wind tile still had no offshore/onshore word). The nearest
 * beach is the Surf tile's (src/lib/surfBeach.ts nearestBeach over the
 * coast cams' beaches); its facing is the cam list's.
 */
const NORFOLK = { lat: 36.85, lon: -76.29 }
const RICHMOND = { lat: 37.54, lon: -77.44 }
const beachFor = (at: { lat: number; lon: number }) => {
  const b = nearestBeach(at, COAST_CAMS)
  if (b === null) throw new Error('no beach')
  const cam = COAST_CAMS.find((c) => c.at.lat === b.at.lat && c.at.lon === b.at.lon)
  return { km: distanceMeters(at, b.at) / 1000, facing: cam?.facing ?? null, name: b.name }
}

describe('E1: the Wind tile names the nearest beach\'s word within 25 mi', () => {
  it('the threshold is 25 mi (Jwilly, 7 Dec)', () => {
    expect(WIND_BEACH_MI).toBe(25)
  })
  it('Norfolk, inland: Virginia Beach, about 17 mi, and its word, not named (SIMPLE-8c)', () => {
    const b = beachFor(NORFOLK)
    expect(b.name).toBe('Virginia Beach')
    expect(b.km / 1.609344).toBeGreaterThan(15)
    expect(b.km / 1.609344).toBeLessThan(25)
    /* VB faces 95°: a wind from the east is onshore there, from the west offshore. */
    /* SIMPLE-8c, 8 (11 Dec, "cross-offshore at Virginia Bea…" cut): the word alone, the spot is in the header. */
    expect(windSideAt(90, null, b)).toBe('onshore')
    expect(windSideAt(270, null, b)).toBe(windSideWords(270, b.facing))
    expect(windSideAt(270, null, b)).toBe('offshore')
    expect(windSideAt(270, null, b)).not.toMatch(/ at /)
  })
  it('Richmond: the nearest beach is over 25 mi away: no word', () => {
    const b = beachFor(RICHMOND)
    expect(b.km / 1.609344).toBeGreaterThan(WIND_BEACH_MI)
    expect(windSideAt(90, null, b)).toBeNull()
  })
  it('a spot on a beach keeps its own word, unnamed; calm or no facing, nothing', () => {
    expect(windSideAt(90, 95, beachFor(NORFOLK))).toBe(windSideWords(90, 95))
    expect(windSideAt(null, null, beachFor(NORFOLK))).toBeNull()
    expect(windSideAt(90, null, { ...beachFor(NORFOLK), facing: null })).toBeNull()
    expect(windSideAt(90, null, null)).toBeNull()
  })
})
