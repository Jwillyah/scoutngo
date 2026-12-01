import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/*
 * THE WATER MASKS NEVER PILE UP (Batch SIMPLE-4, Section 0; field 29 Nov
 * 5:27 PM: Fly reloaded the app out of memory, then Safari's "A problem
 * repeatedly occurred").
 *
 * Every mid and far ring tile of the 3D ground (149 at the Virginia Beach
 * pier: 49 at z12, 100 at z15) asks for a water mask, and every one of them
 * started together. Each made a 1024 x 1024 canvas (4.2 MB) before waiting on
 * its vector tiles and never gave it back, then kept a 4.2 MB RGBA readback
 * for as long as the tile's heights were in use: up to 625 MB of canvases
 * and 625 MB of readbacks in one burst, none of it in the Debug memory line
 * (which counts what is on the GPU).
 *
 * Now: the tiles are loaded first, the canvas is drawn, read and shrunk to
 * nothing in one synchronous step (so two masks' canvases are never alive at
 * once), and the mask keeps one bit a pixel (128 KB).
 */

const EXTENT = 4096
/* Water over the west half of every tile. */
const westHalf = {
  layers: {
    water: {
      extent: EXTENT,
      length: 1,
      feature: () => ({
        type: 3,
        properties: {},
        loadGeometry: () => [[{ x: 0, y: 0 }, { x: EXTENT / 2, y: 0 }, { x: EXTENT / 2, y: EXTENT }, { x: 0, y: EXTENT }, { x: 0, y: 0 }]],
      }),
    },
  },
}

vi.mock('../src/lib/vectorTiles.ts', () => ({
  /* Each tile arrives on its own later task, so every mask is waiting at once, as on the phone. */
  loadVectorTile: () => new Promise((resolve) => setTimeout(() => resolve(westHalf), 0)),
  vectorExtent: () => EXTENT,
}))

/*
 * A canvas that counts its backing store: allocated on the first drawing
 * call (WebKit allocates lazily), handed back only when shrunk to nothing.
 * When the browser collects an unreferenced canvas is not something a page
 * can know, so a canvas never shrunk counts as held.
 */
let live = 0
let peak = 0
let made = 0
class FakeCanvas {
  #w: number
  #h: number
  buf: Uint8ClampedArray | null = null
  path: { x: number; y: number }[] = []
  constructor(w: number, h: number) {
    this.#w = w
    this.#h = h
    made += 1
  }
  get width() {
    return this.#w
  }
  set width(v: number) {
    this.#free()
    this.#w = v
  }
  get height() {
    return this.#h
  }
  set height(v: number) {
    this.#free()
    this.#h = v
  }
  #free() {
    if (this.buf === null) return
    live -= this.buf.length
    this.buf = null
  }
  #alloc(): Uint8ClampedArray {
    if (this.buf === null) {
      this.buf = new Uint8ClampedArray(this.#w * this.#h * 4)
      live += this.buf.length
      peak = Math.max(peak, live)
    }
    return this.buf
  }
  getContext() {
    return {
      fillStyle: '',
      beginPath: () => void (this.path = []),
      moveTo: (x: number, y: number) => void this.path.push({ x, y }),
      lineTo: (x: number, y: number) => void this.path.push({ x, y }),
      closePath: () => {},
      /* The test polygons are rectangles: fill their box. */
      fill: () => {
        const buf = this.#alloc()
        const xs = this.path.map((p) => p.x)
        const ys = this.path.map((p) => p.y)
        const x0 = Math.max(0, Math.floor(Math.min(...xs)))
        const x1 = Math.min(this.#w, Math.ceil(Math.max(...xs)))
        const y0 = Math.max(0, Math.floor(Math.min(...ys)))
        const y1 = Math.min(this.#h, Math.ceil(Math.max(...ys)))
        for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) buf.fill(255, (y * this.#w + x) * 4, (y * this.#w + x) * 4 + 4)
      },
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(this.#alloc().subarray(0, w * h * 4)) }),
    }
  }
}

beforeEach(() => {
  live = 0
  peak = 0
  made = 0
  vi.stubGlobal('OffscreenCanvas', FakeCanvas)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the water masks never pile up', () => {
  it('twelve ring tiles asking at once hold one mask canvas at most, and keep a bit a pixel', async () => {
    const { MASK_PX, waterMaskFor } = await import('../src/three/world/waterMask.ts')
    const one = MASK_PX * MASK_PX * 4
    /* Twelve neighbouring z15 tiles' boxes at the pier, each asking its z12 water. */
    const boxes = Array.from({ length: 12 }, (_, k) => {
      const west = -75.98 + k * 0.011
      return { north: 36.85, south: 36.84, west, east: west + 0.011 }
    })
    const masks = await Promise.all(boxes.map((b) => waterMaskFor(b.north, b.south, b.west, b.east, 12)))
    console.log(`  12 masks at once: ${made} canvases made, peak held ${(peak / 1e6).toFixed(1)} MB (one mask ${(one / 1e6).toFixed(1)} MB), still held after ${(live / 1e6).toFixed(1)} MB; kept per mask ${masks.map((m) => (m as { keptBytes?: number }).keptBytes ?? 'the whole RGBA readback').at(0)}`)
    expect(made).toBe(12)
    expect(peak).toBeLessThanOrEqual(one)
    expect(live).toBe(0)
    for (const m of masks) expect((m as { keptBytes?: number }).keptBytes).toBeLessThanOrEqual((MASK_PX * MASK_PX) / 8)
  })

  it('reads the same water as before: in on the drawn side, out on the other', async () => {
    const { waterMaskFor } = await import('../src/three/world/waterMask.ts')
    /* One whole z12 tile as the box: water over its west half. */
    const z = 12
    const n = 2 ** z
    const x = Math.floor(((-75.97 + 180) / 360) * n)
    const lonOf = (t: number) => (t / n) * 360 - 180
    const latOf = (t: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * t) / n))) * 180) / Math.PI
    const s = Math.sin((36.84 * Math.PI) / 180)
    const y = Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n)
    const mask = await waterMaskFor(latOf(y), latOf(y + 1), lonOf(x), lonOf(x + 1), z)
    const mid = (latOf(y) + latOf(y + 1)) / 2
    expect(mask.inWater(mid, lonOf(x + 0.25))).toBe(true)
    expect(mask.inWater(mid, lonOf(x + 0.75))).toBe(false)
    expect(mask.inWater(mid, lonOf(x + 0.49))).toBe(true)
    expect(mask.inWater(mid, lonOf(x + 0.51))).toBe(false)
    /* Outside the box: never water. */
    expect(mask.inWater(mid, lonOf(x - 0.5))).toBe(false)
  })
})
