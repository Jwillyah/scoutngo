/*
 * SIMPLE-8d-1, Section 1.3/1.4: the handoff cell (src/core/surfHandoff.ts) and
 * its one request (src/lib/tideSheetData.ts handoffMarineUrl). The real
 * spots' picks are in tests/surfTruthReplay.test.ts.
 */
import { describe, expect, it } from 'vitest'
import { HANDOFF_KM, handoffCandidates, meanSea, pickHandoff, type HandoffCell } from '../src/core/surfHandoff.ts'
import { bearingBetween } from '../src/core/geo.ts'
import { handoffMarineUrl, parseHandoff, MARINE_NAMES } from '../src/lib/tideSheetData.ts'
// @ts-expect-error a .mjs script without types
import { fakeAnswer } from '../scripts/openMeteoFake.mjs'

const cell = (km: number, lat: number, hs: number | null): HandoffCell => ({ km, cell: { lat, lon: -75 }, meanHsM: hs })

describe('the handoff cell', () => {
  it('walks the beach normal, every point to 2 decimals', () => {
    const c = handoffCandidates({ lat: 36.722, lon: -75.927 }, 73)
    expect(c).toHaveLength(HANDOFF_KM.length)
    for (const p of c) {
      expect(p.lat.toString()).toMatch(/^-?\d+(\.\d{1,2})?$/)
      expect(p.lon.toString()).toMatch(/^-?\d+(\.\d{1,2})?$/)
      /* Rounding to 2 decimals (about 1 km) moves the 5 km point's bearing by a few degrees. */
      expect(Math.abs(bearingBetween({ lat: 36.722, lon: -75.927 }, p) - 73)).toBeLessThan(8)
    }
  })

  it('never hands off at the cell that borders the coast while open water lies beyond', () => {
    const h = pickHandoff([cell(5, 1, 0.8), cell(10, 2, 1.5), cell(15, 3, 1.6)])
    expect(h?.km).toBe(10)
  })

  it('takes the nearest cell within 10% of the farthest open cell, not a plateau on the way', () => {
    const h = pickHandoff([cell(5, 1, 1.16), cell(15, 2, 1.48), cell(20, 3, 1.54), cell(25, 4, 1.74), cell(30, 5, 1.88), cell(40, 6, 2.0)])
    expect(h?.km).toBe(30)
  })

  it('stops at land on the line: nothing past an island has a clear line to the spot', () => {
    const h = pickHandoff([cell(5, 1, 0.6), cell(10, 2, 0.9), cell(15, 3, null), cell(20, 4, 2.4), cell(25, 5, 2.5)])
    expect(h?.km).toBe(10)
  })

  it('skips the coast masked as land, counts a repeated cell once, and says null with no sea', () => {
    expect(pickHandoff([cell(5, 1, null), cell(10, 2, 1), cell(15, 2, 1), cell(20, 3, 1.05)])?.km).toBe(20)
    expect(pickHandoff([cell(5, 1, null), cell(10, 2, null)])).toBeNull()
    expect(meanSea([null, 0, 0])).toBeNull()
  })

  it('asks once for every point, no coordinate past 2 decimals, and reads the answer the gate fake gives', () => {
    const pts = handoffCandidates({ lat: 36.10144, lon: -75.71093 }, 66)
    const url = handoffMarineUrl(pts)
    const u = new URL(url)
    for (const k of ['latitude', 'longitude']) for (const v of (u.searchParams.get(k) ?? '').split(',')) expect(v).toMatch(/^-?\d+\.\d{2}$/)
    expect(u.searchParams.get('hourly')).toBe(MARINE_NAMES.join(','))
    const got = parseHandoff(fakeAnswer(url, new Date('2026-12-15T12:00:00Z')) as unknown, pts)
    expect(got?.marine.values.wave_height.length).toBeGreaterThan(0)
    expect(got?.handoff.km).toBeGreaterThanOrEqual(10)
  })
})
