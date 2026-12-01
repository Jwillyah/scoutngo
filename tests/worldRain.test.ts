import { describe, expect, it } from 'vitest'
import { droppedPixels, estimateArea, frameFor, parseRainMaps, RADAR_COVER, rainTileUrl, underRadar } from '../src/lib/worldRain.ts'

/* Batch Map, Section 5: rain worldwide, radar where it exists, the satellite estimate hatched elsewhere. */
const MAPS = { version: '2.0', generated: 1, host: 'https://api.librewxr.net', radar: { past: [{ time: 1000, path: '/v2/radar/1000' }, { time: 1600, path: '/v2/radar/1600' }], nowcast: [{ time: 2200, path: '/v2/radar/nowcast_2200' }] } }

describe('world rain', () => {
  it('reads the RainViewer v2 frame list and builds its tile URLs', () => {
    const m = parseRainMaps(MAPS)
    expect(m?.past).toHaveLength(2)
    /* Through the phone's mask (Batch MAP2, Section 3), which asks https://api.librewxr.net for it. */
    expect(rainTileUrl(m!, m!.past[1])).toBe('rainw://api.librewxr.net/v2/radar/1600/256/{z}/{x}/{y}/0/1_0.png')
    expect(parseRainMaps({ radar: { past: [] } })).toBeNull()
    expect(parseRainMaps({ ...MAPS, host: 'http://evil' })?.host).toBe('https://api.librewxr.net')
  })
  it('picks the nearest frame, a nowcast frame ahead of the last scan', () => {
    const m = parseRainMaps(MAPS)!
    expect(frameFor(m, new Date(1500_000)).time).toBe(1600)
    expect(frameFor(m, new Date(2100_000)).time).toBe(2200)
  })
  it('knows where there is radar, and the boxes never overlap (each is one hole)', () => {
    expect(underRadar(36.03, -75.67)).toBe(true) /* Kill Devil Hills */
    expect(underRadar(48.85, 2.35)).toBe(true) /* Paris */
    expect(underRadar(-33.9, 151.2)).toBe(false) /* Sydney: the satellite estimate */
    expect(underRadar(21.3, -157.8)).toBe(true) /* Honolulu */
    for (const [i, a] of RADAR_COVER.entries()) for (const b of RADAR_COVER.slice(i + 1)) {
      const overlap = a.west < b.east && b.west < a.east && a.south < b.north && b.south < a.north
      expect(overlap, `${a.name} and ${b.name}`).toBe(false)
    }
    const poly = estimateArea().features[0].geometry as GeoJSON.Polygon
    expect(poly.coordinates).toHaveLength(1 + RADAR_COVER.length)
  })
  it('drops MetMalaysia and PAGASA by their terms: those boxes are no radar, and their tiles are cleared', () => {
    expect(underRadar(3.14, 101.69)).toBe(false) /* Kuala Lumpur */
    expect(underRadar(14.6, 121.0)).toBe(false) /* Manila */
    /* A zoom 6 tile over Manila is cleared where the Philippines box covers it; one over Tokyo is not touched. */
    const manila = droppedPixels(6, 53, 29)
    expect(manila.length).toBeGreaterThan(0)
    expect(droppedPixels(6, 56, 25)).toEqual([])
  })
})

describe('the satellite estimate: softer, dotted at its edge, only where it rains (Batch Polish 2, Section 1)', () => {
  it('outside radar a rain patch keeps a share of its alpha and its edge is dotted white; dry pixels and radar are left alone', async () => {
    const { softenEstimate, ESTIMATE_ALPHA, radarPixels } = await import('../src/lib/worldRain.ts')
    const w = 8
    const h = 8
    const px = new Uint8ClampedArray(w * h * 4)
    /* A 4 x 4 patch of rain in the middle, alpha 200, blue. */
    for (let y = 2; y < 6; y += 1) for (let x = 2; x < 6; x += 1) px.set([40, 90, 220, 200], (y * w + x) * 4)
    const a = (x: number, y: number) => px[(y * w + x) * 4 + 3]
    const changed = softenEstimate(px, w, h, [])
    expect(changed).toBe(16)
    /* The middle: softer, still blue. */
    expect(a(3, 3)).toBe(Math.round(200 * ESTIMATE_ALPHA))
    expect(px[(3 * w + 3) * 4 + 2]).toBe(220)
    /* The edge: some white dots, and dry pixels stay dry. */
    const edge = [[2, 2], [3, 2], [4, 2], [5, 2], [2, 3], [2, 4], [2, 5]].map(([x, y]) => px[(y * w + x) * 4])
    expect(edge.some((r) => r === 255)).toBe(true)
    expect(edge.some((r) => r === 40)).toBe(true)
    expect(a(0, 0)).toBe(0)
    /* Under radar: untouched. */
    const radar = new Uint8ClampedArray(w * h * 4).fill(200)
    expect(softenEstimate(radar, w, h, [{ x0: 0, y0: 0, x1: w, y1: h }])).toBe(0)
    expect([...radar].every((v) => v === 200)).toBe(true)
    /* A tile over Kansas is all radar; one over the mid-Atlantic none. */
    expect(radarPixels(6, 14, 24).some((q) => q.x0 <= 0 && q.y0 <= 0 && q.x1 >= 256 && q.y1 >= 256)).toBe(true)
    expect(radarPixels(6, 24, 24)).toEqual([])
  })
})

/*
 * Batch SIMPLE-4, Section 2.3: one look for all rain. Every tile is painted on
 * the phone from its reflectivity in the n0q palette (the legend's), light
 * rain nearly clear; the estimate comes in over a feather, not at a line.
 */
describe('one look for all rain (Batch SIMPLE-4, Section 2.3)', () => {
  it('drizzle and clutter are clear, light rain faint, heavy rain solid, and the alpha never falls as the rain rises', async () => {
    const { rainAlpha, RAIN_CLEAR_BELOW_DBZ, RAIN_LIGHT_ALPHA, RAIN_SOLID_DBZ } = await import('../src/lib/worldRain.ts')
    expect(rainAlpha(5)).toBe(0)
    expect(rainAlpha(RAIN_CLEAR_BELOW_DBZ - 0.5)).toBe(0)
    expect(rainAlpha(20)).toBeCloseTo(RAIN_LIGHT_ALPHA)
    expect(rainAlpha(20)).toBeLessThan(0.5)
    expect(rainAlpha(RAIN_SOLID_DBZ)).toBe(1)
    expect(rainAlpha(60)).toBe(1)
    expect(rainAlpha(Number.NaN)).toBe(0)
    let last = 0
    for (let d = -10; d <= 70; d += 0.5) {
      expect(rainAlpha(d)).toBeGreaterThanOrEqual(last)
      last = rainAlpha(d)
    }
  })

  it("reads LibreWXR's scheme 0 as dBZ = value - 32, and Iowa State's colours by their palette", async () => {
    const { rainDbz, rainColour } = await import('../src/lib/worldRain.ts')
    expect(rainDbz('librewxr', 62, 62, 62, 255)).toBe(30)
    expect(rainDbz('librewxr', 42, 42, 42, 255)).toBe(10)
    expect(rainDbz('librewxr', 62, 62, 62, 0)).toBeNull()
    const [r, g, b] = rainColour(40)
    expect(rainDbz('iem', r, g, b, 255)).toBeCloseTo(40, 0)
    /* A colour not in the palette is not rain. */
    expect(rainDbz('iem', 1, 2, 3, 255)).toBeNull()
  })

  it('paints both services the same: the same reflectivity is the same pixel, whichever sent it', async () => {
    const { recolourRain, rainColour } = await import('../src/lib/worldRain.ts')
    const [r, g, b] = rainColour(30)
    const iem = new Uint8ClampedArray([r, g, b, 255, 0, 0, 0, 0])
    const wxr = new Uint8ClampedArray([62, 62, 62, 255, 0, 0, 0, 0])
    expect(recolourRain(iem, 'iem')).toBe(1)
    expect(recolourRain(wxr, 'librewxr')).toBe(1)
    expect([...wxr]).toEqual([...iem])
    /* Drizzle (5 dBZ) is cleared outright, colour and all. */
    const drizzle = new Uint8ClampedArray([37, 37, 37, 255])
    expect(recolourRain(drizzle, 'librewxr')).toBe(0)
    expect([...drizzle]).toEqual([0, 0, 0, 0])
  })

  it('the estimate comes in over a feather: none deep in radar, all far out, and a tile edge agrees with its neighbour', async () => {
    const { estimateWeights, FEATHER_DEG } = await import('../src/lib/worldRain.ts')
    /* Zoom 6 tiles: over Kansas (all radar) and the mid-Atlantic (none). */
    expect(Math.max(...estimateWeights(6, 14, 24))).toBe(0)
    expect(Math.min(...estimateWeights(6, 24, 24))).toBe(1)
    /* Across the US box's east edge (-66.5°) at zoom 7: two neighbouring tiles. */
    const n = 2 ** 7
    const x = Math.floor(((-66.5 + 180) / 360) * n)
    const y = Math.floor(((1 - Math.asinh(Math.tan((35 * Math.PI) / 180)) / Math.PI) / 2) * n)
    const a = estimateWeights(7, x, y)
    const b = estimateWeights(7, x + 1, y)
    for (let j = 0; j < 256; j += 32) expect(Math.abs(b[j * 256] - a[j * 256 + 255])).toBeLessThan(0.01)
    /* No step anywhere along a row: one pixel never jumps more than a pixel's share of the feather. */
    const step = (360 / n / 256 / FEATHER_DEG) * 1.01
    for (let i = 1; i < 256; i += 1) expect(Math.abs(b[128 * 256 + i] - b[128 * 256 + i - 1])).toBeLessThanOrEqual(step)
  })

  it('no dotted edge inside the feather, only where it is wholly the estimate', async () => {
    const { softenEstimate } = await import('../src/lib/worldRain.ts')
    const w = 8
    const px = new Uint8ClampedArray(w * w * 4)
    for (let k = 0; k < w * w; k += 1) px.set([40, 90, 220, 200], k * 4)
    /* Half the feather everywhere: softer, never a white dot. */
    softenEstimate(px, w, w, [], new Float32Array(w * w).fill(0.5))
    for (let k = 0; k < w * w; k += 1) {
      expect(px[k * 4]).toBe(40)
      expect(px[k * 4 + 3]).toBeGreaterThan(Math.round(200 * 0.55))
      expect(px[k * 4 + 3]).toBeLessThan(200)
    }
  })
})

describe('the frames in hand (Batch SIMPLE-4, Section 2.2)', () => {
  const tile = (n: number) => `rainw://api.librewxr.net/v2/radar/${n}/256/7/36/49/0/1_0.png`
  const fakeFetch = (bad: Set<string> = new Set()) => {
    const asked: string[] = []
    const f = (async (url: string) => {
      asked.push(url)
      return bad.has(url) ? new Response('down', { status: 503 }) : new Response(new Uint8Array(1000))
    }) as unknown as typeof fetch
    return { f, asked }
  }

  it('asks a tile once however often it is wanted, and holds it', async () => {
    const { forgetRainTiles, rainBytes, rainHeld } = await import('../src/lib/worldRain.ts')
    forgetRainTiles()
    const { f, asked } = fakeFetch()
    expect(rainHeld(tile(1))).toBe(false)
    await Promise.all([rainBytes(tile(1), f), rainBytes(tile(1), f)])
    await rainBytes(tile(1), f)
    expect(asked).toEqual(['https://api.librewxr.net/v2/radar/1/256/7/36/49/0/1_0.png'])
    expect(rainHeld(tile(1))).toBe(true)
  })

  it('preloads every tile, says which came, and holds no tile that failed', async () => {
    const { forgetRainTiles, preloadRain, rainHeld } = await import('../src/lib/worldRain.ts')
    forgetRainTiles()
    const urls = [2, 3, 4, 5].map(tile)
    const { f } = fakeFetch(new Set(['https://api.librewxr.net/v2/radar/4/256/7/36/49/0/1_0.png']))
    const settled: [string, boolean][] = []
    await preloadRain(urls, new AbortController().signal, (u, ok) => settled.push([u, ok]), f)
    expect(settled).toHaveLength(4)
    expect(settled.filter(([, ok]) => !ok).map(([u]) => u)).toEqual([tile(4)])
    expect(urls.map(rainHeld)).toEqual([true, true, false, true])
  })

  it('holds at most RAIN_CACHE_BYTES, the oldest going first', async () => {
    const { forgetRainTiles, rainBytes, rainHeld, RAIN_CACHE_BYTES } = await import('../src/lib/worldRain.ts')
    forgetRainTiles()
    const big = (async () => new Response(new Uint8Array(RAIN_CACHE_BYTES / 4))) as unknown as typeof fetch
    for (let n = 10; n < 16; n += 1) await rainBytes(tile(n), big)
    expect(rainHeld(tile(10))).toBe(false)
    expect(rainHeld(tile(15))).toBe(true)
    expect([10, 11, 12, 13, 14, 15].map((n) => rainHeld(tile(n))).filter(Boolean).length).toBeLessThanOrEqual(4)
  })
})
