import { describe, expect, it } from 'vitest'
import { cloudFieldPixels, edgeFeather, FEATHER_SHARE, fieldAlpha, FIELD_PX, forecastRainPicture, forecastShare, RAIN_FIELD_RGB, roundFeather } from '../src/core/mapCloudField.ts'
import { cellCover } from '../src/core/cloudGrid.ts'
import { GIBS_LATENCY_MS, skySourceFor } from '../src/core/skyTime.ts'

/* Batch NOW, Section 4: the map's clouds. */
const snap = (at: Date) => new Date(Math.floor(at.getTime() / 600_000) * 600_000)

describe('the empty clouds layer of 12 Nov 11:17 AM', () => {
  it('at now the layer asked for a frame 0-10 minutes old, which GIBS did not have yet; now the newest it asks is 40 minutes back', () => {
    const now = new Date('2026-11-12T16:17:00Z')
    const s = skySourceFor(now, now, snap)
    if (s.kind !== 'satellite') throw new Error('expected the satellite at now')
    expect(s.frameAt.toISOString()).toBe('2026-11-12T15:30:00.000Z')
    expect(now.getTime() - s.frameAt.getTime()).toBeGreaterThanOrEqual(GIBS_LATENCY_MS)
    /* Scrubbed an hour back, the frame is the hour's own. */
    const past = skySourceFor(new Date('2026-11-12T15:07:00Z'), now, snap)
    if (past.kind !== 'satellite') throw new Error('expected the satellite')
    expect(past.frameAt.toISOString()).toBe('2026-11-12T15:00:00.000Z')
  })
})

describe('a soft field, not squares', () => {
  it('opacity by cover: nothing under 10%, the most at 100%', () => {
    expect(fieldAlpha(5)).toBe(0)
    expect(fieldAlpha(55)).toBeGreaterThan(0)
    expect(fieldAlpha(100)).toBeGreaterThan(fieldAlpha(55))
  })
  it('between two cells the cover blends: no hard edge', () => {
    const grid = [
      [0, 100],
      [0, 100],
    ]
    const px = cloudFieldPixels(grid, FIELD_PX)
    const alphaAt = (x: number) => px[(Math.floor(FIELD_PX / 2) * FIELD_PX + x) * 4 + 3]
    const row = Array.from({ length: FIELD_PX }, (_, x) => alphaAt(x))
    for (let x = 1; x < FIELD_PX; x += 1) expect(row[x] - row[x - 1]).toBeLessThan(40)
    expect(row[0]).toBe(0)
    /* SIMPLE-8, 1.5: the deck is solid inside, and fades out at the field's own edge (was > 150 at the very edge). */
    expect(row[Math.round(FIELD_PX * 0.75)]).toBeGreaterThan(150)
    expect(row[FIELD_PX - 1]).toBeLessThan(20)
  })
  it('the last frame fades into the forecast over the first 3 hours', () => {
    expect(forecastShare(0)).toBe(0)
    expect(forecastShare(1.5)).toBe(0.5)
    expect(forecastShare(6)).toBe(1)
  })
})

/*
 * SIMPLE-8, 1.5 (8 Dec, the clouds map at Wed 5 AM: "a big grey square block
 * covered Hampton Roads"). An evenly covered grid drew as a solid square: the
 * edge pixel's alpha was the middle's. Now it fades to nothing at the edge,
 * and a high-only sky is a veil, far lighter than a low deck.
 */
describe('the grey square of 8 Dec: no hard edge, thin high cloud a veil', () => {
  const alphaAt = (buf: Uint8ClampedArray, x: number, y: number) => buf[(y * FIELD_PX + x) * 4 + 3]
  const mid = Math.floor(FIELD_PX / 2)
  it('an evenly covered 5 x 5 grid fades to nothing at every edge and is whole in the middle', () => {
    const grid = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => 100))
    const buf = cloudFieldPixels(grid, FIELD_PX)
    const centre = alphaAt(buf, mid, mid)
    expect(centre).toBe(Math.round(fieldAlpha(100) * 255))
    for (const [x, y] of [[0, mid], [FIELD_PX - 1, mid], [mid, 0], [mid, FIELD_PX - 1], [0, 0], [FIELD_PX - 1, FIELD_PX - 1]]) {
      expect(alphaAt(buf, x, y)).toBeLessThan(centre * 0.1)
    }
    /* Smooth on the way in: no step bigger than a sixth of the deck from one pixel to the next. */
    for (let x = 1; x < FIELD_PX; x += 1) expect(Math.abs(alphaAt(buf, x, mid) - alphaAt(buf, x - 1, mid))).toBeLessThanOrEqual(Math.ceil(centre / 6))
  })
  it('the feather: 0 at the edge, 1 from FEATHER_SHARE in, smooth between', () => {
    expect(edgeFeather(0, 32, 64)).toBeLessThan(0.02)
    expect(edgeFeather(32, 32, 64)).toBe(1)
    expect(edgeFeather(Math.ceil(64 * FEATHER_SHARE), 32, 64)).toBe(1)
    const half = edgeFeather(Math.round(64 * FEATHER_SHARE / 2), 32, 64)
    expect(half).toBeGreaterThan(0.3)
    expect(half).toBeLessThan(0.7)
  })
  it('high cloud only (high 100%) draws at no more than a fifth of a low deck', () => {
    const high = fieldAlpha(cellCover({ low: 0, mid: 0, high: 100 }))
    const low = fieldAlpha(cellCover({ low: 100, mid: 0, high: 0 }))
    expect(high).toBeGreaterThan(0)
    expect(high).toBeLessThanOrEqual(low / 5)
  })
})

/*
 * SIMPLE-8d-2, 1: THE GREY SQUARE AROUND THE MARKER (14 Dec, "the lighter
 * rectangle east of VB"; the 21 Dec dry run's Rain at zoom 6 drew a lighter
 * square ~300 px a side round the marker). A square faded at its sides kept
 * its corners: the old field drew 0.66 of the deck 6 px in from a corner.
 */
describe('the field is round: no side, no corner', () => {
  const alphaAt = (buf: Uint8ClampedArray, x: number, y: number) => buf[(y * FIELD_PX + x) * 4 + 3]
  const grid = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => 100))
  it('near a corner (inside the old square) nothing is drawn', () => {
    const buf = cloudFieldPixels(grid, FIELD_PX)
    const centre = alphaAt(buf, 32, 32)
    for (const [x, y] of [[6, 6], [57, 6], [6, 57], [57, 57], [10, 10]]) expect(alphaAt(buf, x, y)).toBeLessThanOrEqual(Math.ceil(centre * 0.05))
  })
  it('the fade depends on the distance from the centre only: the same at the same radius on the axis and the diagonal', () => {
    const r = 20
    const d = Math.round(r / Math.SQRT2)
    expect(Math.abs(roundFeather(31.5 + r - 0.5, 31.5, 64) - roundFeather(31.5 + d - 0.5, 31.5 + d - 0.5, 64))).toBeLessThan(0.05)
    expect(roundFeather(31.5, 31.5, 64)).toBe(1)
    expect(roundFeather(63.5, 31.5, 64)).toBeLessThan(0.01)
  })
})

/*
 * SIMPLE-8d-2b, 1: THE RAIN LAYER DRAWS RAIN ONLY. Its one image was the cells'
 * cloud in faint white (CLOUD_UNDER_RAIN, 0.4) with the rain in blue over it;
 * under the fixture's overcast, dry grid that was a white glow 150 km a side.
 */
describe('the forecast rain draws no cloud', () => {
  const cells = (rainAt: (r: number, c: number) => number | null) =>
    Array.from({ length: 25 }, (_, i) => ({ at: { lat: 37 - Math.floor(i / 5) * 0.3, lon: -76.6 + (i % 5) * 0.3 }, cover: 100, rain: rainAt(Math.floor(i / 5), i % 5) }))
  const painted = (px: Uint8ClampedArray) => {
    let n = 0
    let other = 0
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] === 0) continue
      n += 1
      if (px[i] !== RAIN_FIELD_RGB[0] || px[i + 1] !== RAIN_FIELD_RGB[1] || px[i + 2] !== RAIN_FIELD_RGB[2]) other += 1
    }
    return { n, other }
  }
  it('overcast and dry: nothing painted (the old field painted its cloud white)', () => {
    const pic = forecastRainPicture(cells(() => 0), 64)
    expect(pic).not.toBeNull()
    expect(painted(pic!.pixels).n).toBe(0)
    /* What the old image drew under it, for the record: the same cells' cloud at 0.4. */
    const grid = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => 100))
    expect(painted(cloudFieldPixels(grid, 64, 0.4)).n).toBeGreaterThan(0)
  })
  it('wet in the middle: every painted pixel is the rain\'s blue, none white', () => {
    const pic = forecastRainPicture(cells((r, c) => (r === 2 && c === 2 ? 3 : 0)), 64)
    const p = painted(pic!.pixels)
    expect(p.n).toBeGreaterThan(0)
    expect(p.other).toBe(0)
  })
  it('too few cells: nothing to draw', () => {
    expect(forecastRainPicture(cells(() => 1).slice(0, 3), 64)).toBeNull()
  })
})
