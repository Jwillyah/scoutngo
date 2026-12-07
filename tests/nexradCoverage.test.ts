import { describe, expect, it } from 'vitest'
import { greatCircleKm, inNexradCoverage, nearestNexrad, NEXRAD_FEATHER_KM, NEXRAD_RANGE_KM, nexradEstimateShare, nexradTileShares } from '../src/core/nexradCoverage.ts'
import { NEXRAD_SITES } from '../src/data/nexradSites.ts'

/*
 * Batch SIMPLE-6, H8: where the radars see, from the WSR-88D sites
 * (src/data/nexradSites.ts) and their 230 km reach, in place of a box round
 * the whole United States.
 */
const tileOf = (lat: number, lon: number, z: number) => {
  const n = 2 ** z
  return { x: Math.floor(((lon + 180) / 360) * n), y: Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n) }
}

describe('the radars', () => {
  it('are the 50 states and Puerto Rico, each once, Wakefield where it stands', () => {
    expect(NEXRAD_SITES.length).toBe(156)
    expect(new Set(NEXRAD_SITES.map((s) => s[0])).size).toBe(NEXRAD_SITES.length)
    const akq = NEXRAD_SITES.find((s) => s[0] === 'AKQ')!
    expect(akq[1]).toBeCloseTo(36.984, 3)
    expect(akq[2]).toBeCloseTo(-77.008, 3)
    /* Korea, Okinawa and Guam left out: the rain service does not merge them. */
    for (const id of ['KJK', 'KSG', 'ODN', 'GUA']) expect(NEXRAD_SITES.some((s) => s[0] === id)).toBe(false)
  })

  it('measures distance on the sphere', () => {
    /* Virginia Beach to Wakefield, about 95 km. */
    expect(greatCircleKm(36.85, -75.98, 36.984, -77.008)).toBeGreaterThan(90)
    expect(greatCircleKm(36.85, -75.98, 36.984, -77.008)).toBeLessThan(100)
    expect(nearestNexrad(36.85, -75.98)?.id).toBe('AKQ')
  })
})

describe('coverage', () => {
  it('Hampton Roads is covered; far offshore and abroad are not', () => {
    expect(inNexradCoverage(36.85, -75.98)).toBe(true) /* Virginia Beach */
    expect(inNexradCoverage(36.85, -76.29)).toBe(true) /* Norfolk */
    expect(inNexradCoverage(35.25, -75.53)).toBe(true) /* Cape Hatteras */
    expect(inNexradCoverage(36.85, -71.5)).toBe(false) /* 400 km off Virginia Beach */
    expect(inNexradCoverage(32.3, -64.8)).toBe(false) /* Bermuda */
    expect(inNexradCoverage(21.3, -157.86)).toBe(true) /* Honolulu */
    expect(inNexradCoverage(18.47, -66.1)).toBe(true) /* San Juan */
    expect(inNexradCoverage(-33.9, 151.2)).toBe(false) /* Sydney */
  })

  it('within 100 mi of Virginia Beach, only a sliver far offshore is past radar', () => {
    /* A ring of points 0 to 161 km from the pier, every 10°. */
    let past = 0
    let all = 0
    for (let r = 0; r <= 161; r += 23) {
      for (let b = 0; b < 360; b += 10) {
        const lat = 36.85 + (r / 111.2) * Math.cos((b * Math.PI) / 180)
        const lon = -75.98 + (r / (111.2 * Math.cos((36.85 * Math.PI) / 180))) * Math.sin((b * Math.PI) / 180)
        all += 1
        if (!inNexradCoverage(lat, lon)) {
          past += 1
          expect(lon, `${lat},${lon}`).toBeGreaterThan(-74.6) /* only east, over the ocean */
        }
      }
    }
    expect(past / all).toBeLessThan(0.1)
  })

  it('the estimate share is 0 within reach and comes in over the feather past it', () => {
    expect(nexradEstimateShare(0)).toBe(0)
    expect(nexradEstimateShare(NEXRAD_RANGE_KM)).toBe(0)
    expect(nexradEstimateShare(NEXRAD_RANGE_KM + NEXRAD_FEATHER_KM / 2)).toBeCloseTo(0.5, 5)
    expect(nexradEstimateShare(NEXRAD_RANGE_KM + NEXRAD_FEATHER_KM)).toBe(1)
    expect(nexradEstimateShare(5000)).toBe(1)
  })

  it('a tile over Virginia Beach is all radar; one in mid-Atlantic is all estimate; one across the ring has both, smoothly', () => {
    const vb = tileOf(36.85, -75.98, 7)
    expect(Math.max(...nexradTileShares(7, vb.x, vb.y, 64))).toBe(0)
    const sea = tileOf(35, -50, 6)
    expect(Math.min(...nexradTileShares(6, sea.x, sea.y, 64))).toBe(1)
    /* East of Virginia Beach at zoom 7, the tile that holds 36.85, -73.5: the ring runs through it. */
    const edge = tileOf(36.85, -73.5, 7)
    const w = nexradTileShares(7, edge.x, edge.y, 128)
    expect(Math.min(...w)).toBe(0)
    expect(Math.max(...w)).toBeGreaterThan(0.5)
    /* No step along a row larger than a pixel's share of the feather (a pixel at zoom 7 / 128 px is about 2 km). */
    const row = 64 * 128
    for (let i = 1; i < 128; i += 1) expect(Math.abs(w[row + i] - w[row + i - 1])).toBeLessThan(3.5 / NEXRAD_FEATHER_KM)
  })
})
