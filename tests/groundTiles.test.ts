/*
 * THE WIND PAGE'S GROUND PICTURE FROM MAP TILES (SIMPLE-8d-1e, Section 5).
 * It was Esri's export with a box round the spot to 5 decimals
 * (…/MapServer/export?bbox=-75.99222,36.83491,-75.96978,36.85109…); it is now
 * World Imagery map tiles, z/x/y, composed on the phone over the same square.
 */
import { describe, expect, it } from 'vitest'
import { groundTiles, groundZoom } from '../src/core/groundTiles.ts'
import { squareThumb } from '../src/lib/thumb.ts'
import { fineCoordinates, serviceOf } from '../src/core/locationGate.ts'

const PIN = { lat: 36.841234, lon: -75.981234 }

describe('the ground picture', () => {
  it('asks map tiles only: z/y/x on the World Imagery tile service, no box, no centre', () => {
    const pic = squareThumb(PIN)
    expect(pic.tiles.length).toBeGreaterThanOrEqual(4)
    expect(pic.tiles.length).toBeLessThanOrEqual(9)
    for (const t of pic.tiles) {
      expect(t.href).toMatch(/^https:\/\/server\.arcgisonline\.com\/ArcGIS\/rest\/services\/World_Imagery\/MapServer\/tile\/\d+\/\d+\/\d+$/)
      expect(fineCoordinates(t.href)).toEqual([])
      expect(serviceOf(t.href, 'https://scoutngo.app')?.tiles).toBe(true)
    }
  })

  it('the same square at the same size: about 512 pixels across 1.8 km, the spot in the middle', () => {
    const z = groundZoom(PIN, 900, 512)
    expect(z).toBe(15)
    const tiles = groundTiles(PIN, 900, 512)
    /* The tiles cover the square edge to edge. */
    expect(Math.min(...tiles.map((t) => t.left))).toBeLessThanOrEqual(0)
    expect(Math.min(...tiles.map((t) => t.top))).toBeLessThanOrEqual(0)
    expect(Math.max(...tiles.map((t) => t.left + t.size))).toBeGreaterThanOrEqual(1)
    expect(Math.max(...tiles.map((t) => t.top + t.size))).toBeGreaterThanOrEqual(1)
    /* A 256-pixel tile is this share of the square: the square is 256 / size pixels across. */
    const across = 256 / tiles[0].size
    expect(across).toBeGreaterThan(380)
    expect(across).toBeLessThan(720)
    /* Neighbours touch: no gap, no overlap. */
    const lefts = [...new Set(tiles.map((t) => t.left.toFixed(6)))].map(Number).sort((a, b) => a - b)
    for (let i = 1; i < lefts.length; i += 1) expect(lefts[i] - lefts[i - 1]).toBeCloseTo(tiles[0].size, 5)
  })

  it('two pins in one map tile ask the same tiles', () => {
    const a = squareThumb(PIN).tiles.map((t) => t.href)
    const b = squareThumb({ lat: PIN.lat + 0.0003, lon: PIN.lon + 0.0003 }).tiles.map((t) => t.href)
    expect(new Set(b)).toEqual(new Set(a))
  })
})
