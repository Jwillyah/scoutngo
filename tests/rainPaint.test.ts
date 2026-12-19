import { describe, expect, it } from 'vitest'
import { fieldGrid, FIELD_PX, rainFieldPixels } from '../src/core/mapCloudField.ts'
import { forecastRainBubble, forecastRainBubbleOr, RAIN_MAP_FAILED } from '../src/core/weatherMapV3.ts'
import { cloudGridPoints } from '../src/core/cloudGrid.ts'
import { clearEstimate, dbzField, estimateWeights, paintField, RAIN_UPSAMPLE, softenField, upsampleField } from '../src/lib/worldRain.ts'

/*
 * SIMPLE-8d-0, 3b: THE RAIN LAYER DRAWS WHAT THE BUBBLE SAYS. Phone 13 Dec
 * 9:39 AM: Weather map › Rain at Live, 24 h and 3 days, not one pixel of rain,
 * the bubble "Dry here · rain stays west".
 */
const VB = { lat: 36.85, lon: -75.98 }

/* The gate's rain fixture (scripts/gate/fixtures.mjs rainTile): a disc of 15-40 dBZ in LibreWXR's scheme 0 grey. */
function fixtureTile(cx = 128, cy = 128): Uint8ClampedArray {
  const data = new Uint8ClampedArray(256 * 256 * 4)
  for (let y = 0; y < 256; y += 1) {
    for (let x = 0; x < 256; x += 1) {
      const r = Math.hypot(x - cx, y - cy)
      if (r > 40) continue
      const v = Math.round(40 - (r / 40) * 15) + 32
      data.set([v, v, v, 255], (y * 256 + x) * 4)
    }
  }
  return data
}
/* The tile holding the spot, and the spot's pixel in it: the shower is put over the spot. */
const tileAt = (lat: number, lon: number, z: number) => {
  const n = 2 ** z
  const fx = ((lon + 180) / 360) * n
  const fy = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n
  return { x: Math.floor(fx), y: Math.floor(fy), px: Math.floor((fx % 1) * 256), py: Math.floor((fy % 1) * 256) }
}
/** The phone's painter (src/lib/worldRain.ts rainMaskProtocol), estimate off: the pixels it draws. */
function painted(z: number): number {
  const t = tileAt(VB.lat, VB.lon, z)
  const W = 256 * RAIN_UPSAMPLE
  const out = new Uint8ClampedArray(W * W * 4)
  paintField(upsampleField(softenField(dbzField(fixtureTile(t.px, t.py), 'librewxr'), 256, 256), 256, 256, RAIN_UPSAMPLE), out)
  clearEstimate(out, estimateWeights(z, t.x, t.y, W))
  let n = 0
  for (let k = 3; k < out.length; k += 4) if (out[k] > 0) n += 1
  return n
}

describe('Live: a fixture frame with known rain paints rain', () => {
  for (const z of [3, 6, 9]) {
    it(`at zoom ${z}, over Virginia Beach`, () => {
      expect(painted(z)).toBeGreaterThan(1000)
    })
  }
})

describe('24 h and 3 days: the forecast rain is drawn where the bubble says', () => {
  /* The grid's own 25 points round the spot; rain in one cell, the middle row's west end. */
  const points = cloudGridPoints(VB)
  const cells = points.map((p) => ({ at: p.at, rain: p.iy === 2 && p.ix === 0 ? 0.3 : 0 }))
  const field = fieldGrid(cells.map((c) => ({ at: c.at, cover: c.rain })))
  it('the bubble says west, and every drawn rain pixel is west of the spot, at its cell strongly', () => {
    expect(forecastRainBubble(cells, VB, 'Tue 9:30p', true)).toEqual(['Dry here', 'rain stays west'])
    expect(field).not.toBeNull()
    const px = rainFieldPixels(field!.grid, FIELD_PX)
    let west = 0
    let east = 0
    for (let y = 0; y < FIELD_PX; y += 1) {
      for (let x = 0; x < FIELD_PX; x += 1) {
        const a = px[(y * FIELD_PX + x) * 4 + 3]
        if (a === 0) continue
        if (x < FIELD_PX / 2) west += 1
        else east += 1
      }
    }
    expect(west).toBeGreaterThan(20)
    expect(east).toBe(0)
    /* The wet cell's own centre (column 0 of 5, the middle row), plainly drawn: over half opaque. */
    const cx = Math.floor(FIELD_PX / 10)
    const cy = Math.floor(FIELD_PX / 2)
    expect(px[(cy * FIELD_PX + cx) * 4 + 3]).toBeGreaterThan(128)
  })
  it('rain the bubble counts (0.1 mm) is never drawn clear', () => {
    const one = cells.map((c) => ({ ...c, rain: c.rain > 0 ? 0.1 : 0 }))
    expect(forecastRainBubble(one, VB, 'x', true)[1]).toBe('rain stays west')
    const px = rainFieldPixels(fieldGrid(one.map((c) => ({ at: c.at, cover: c.rain })))!.grid, FIELD_PX)
    let max = 0
    for (let k = 3; k < px.length; k += 4) max = Math.max(max, px[k])
    expect(max).toBeGreaterThan(100)
  })
})

describe("a failed rain map says so, never \"Dry here\"", () => {
  it('a failed grid: "Rain map didn\'t load"; still asking: reading', () => {
    expect(forecastRainBubbleOr(null, true, VB, 'Tue 9:30p', true)).toEqual(RAIN_MAP_FAILED)
    expect(RAIN_MAP_FAILED[0]).toBe("Rain map didn't load")
    expect(forecastRainBubbleOr(null, true, VB, 'x', true).join(' ')).not.toMatch(/Dry/)
    expect(forecastRainBubbleOr(null, false, VB, 'x', true)).toEqual(['Reading the forecast…'])
  })
})
