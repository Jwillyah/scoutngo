/*
 * TIDES-1 1 and 2: the EOT20 tiles on disk are the ones listed, each under
 * the size budget, each reads back whole; and the node each spot gets is sea,
 * off the coast, and on the beach's own side of any island.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { EOT20_TILES } from '../src/data/eot20Tiles.ts'
import { Eot20Grid, eot20NodeFor, eot20TileName, eot20TilesFor, parseEot20Tile } from '../src/core/eot20Tile.ts'

const DIR = 'public/tides/eot20'
const read = (name: string) => {
  const b = readFileSync(`${DIR}/${name}.bin`)
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
}
const gridFor = (at: { lat: number; lon: number }) => new Eot20Grid(eot20TilesFor(at).map((n) => parseEot20Tile(read(n))))

describe('the EOT20 tiles', () => {
  it('the files on disk are exactly the listed tiles', () => {
    const files = readdirSync(DIR).filter((f) => f.endsWith('.bin')).map((f) => f.replace(/\.bin$/, '')).sort()
    expect(files).toEqual([...EOT20_TILES].sort())
  })
  it('every tile is at most 200 KB and reads back with 17 constituents per node', () => {
    for (const name of EOT20_TILES) {
      expect(statSync(`${DIR}/${name}.bin`).size, name).toBeLessThanOrEqual(200 * 1024)
      const t = parseEot20Tile(read(name))
      expect(eot20TileName(t.south, t.west)).toBe(name)
      expect(t.names).toHaveLength(17)
      expect(t.nodes.size).toBeGreaterThan(0)
    }
  })
  it('refuses bytes that are not a tile', () => {
    expect(() => parseEot20Tile(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]).buffer)).toThrow()
  })
  it('the pilot covers Bluff Beach, Duck and Lake Worth, and not the open Atlantic', () => {
    expect(eot20TilesFor({ lat: 9.395, lon: -82.215 }).length).toBeGreaterThan(0)
    expect(eot20TilesFor({ lat: 36.18, lon: -75.75 }).length).toBeGreaterThan(0)
    expect(eot20TilesFor({ lat: 26.61, lon: -80.03 }).length).toBeGreaterThan(0)
    expect(eot20TilesFor({ lat: 32.5, lon: -60.5 })).toEqual([])
  })
})

describe('the node a spot gets', () => {
  it('Bluff Beach (facing 45°): along its normal, open Caribbean past the Bocas islands, never inside them', () => {
    const at = { lat: 9.395, lon: -82.215 }
    const node = eot20NodeFor(gridFor(at), at, 45)
    expect(node).not.toBeNull()
    expect(node?.at.lat).toBeGreaterThan(at.lat)
    expect(node?.at.lon).toBeGreaterThan(at.lon)
    expect(node?.km).toBeLessThanOrEqual(40)
  })
  it('Duck with no facing: the nearest open node, within 10 km', () => {
    const at = { lat: 36.1833, lon: -75.7467 }
    const node = eot20NodeFor(gridFor(at), at, null)
    expect(node?.why).toBe('nearest open')
    expect(node?.km).toBeLessThan(10)
  })
  it('a point far inland has none', () => {
    const at = { lat: 35.0, lon: -80.5 }
    expect(eot20NodeFor(gridFor(at), at, null)).toBeNull()
  })
})
