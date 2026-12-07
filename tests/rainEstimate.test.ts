import { describe, expect, it } from 'vitest'
import { ESTIMATE_ALPHA, estimateAsked, estimateWeights, paintEstimate, RAIN_PROTOCOL_ESTIMATE, rainSourceOf, rainTemplate, realRainUrl } from '../src/lib/worldRain.ts'
import { frameTemplate } from '../src/lib/radarLayer.ts'
import { greatCircleKm, inNexradCoverage } from '../src/core/nexradCoverage.ts'
import { RADAR_CLOUD_UNDER } from '../src/config/flags.ts'

/*
 * Batch SIMPLE-6, H8 ("Radar: no fake rain"). The satellite's rain estimate
 * is drawn only past the radars' reach, softer with its dotted edge, and only
 * when the shooter turns it on (the radar bar's ⋯ → "Satellite rain
 * estimate"); by default the map is radar alone.
 */
const SIZE = 128
const tileOf = (lat: number, lon: number, z: number) => {
  const n = 2 ** z
  return { x: Math.floor(((lon + 180) / 360) * n), y: Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n) }
}
const pixelLatLon = (z: number, x: number, y: number, i: number, j: number, size: number) => {
  const n = 2 ** z
  return { lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + (j + 0.5) / size)) / n))) * 180) / Math.PI, lon: ((x + (i + 0.5) / size) / n) * 360 - 180 }
}
/* A tile raining everywhere, blotchy blue and green, as the 3:30 PM frame looked. */
const blotchy = () => {
  const px = new Uint8ClampedArray(SIZE * SIZE * 4)
  for (let k = 0; k < SIZE * SIZE; k += 1) px.set((k >> 3) % 2 === 0 ? [40, 90, 220, 200] : [30, 200, 60, 230], k * 4)
  return px
}

describe('the satellite estimate, off by default (H8)', () => {
  it('the address says whether it is asked, and either way it is the same tile from the service', () => {
    const off = rainTemplate('https://api.librewxr.net', '/v2/radar/1796590200')
    const on = rainTemplate('https://api.librewxr.net', '/v2/radar/1796590200', true)
    expect(off.startsWith('rainw://')).toBe(true)
    expect(on.startsWith(`${RAIN_PROTOCOL_ESTIMATE}://`)).toBe(true)
    expect(estimateAsked(off)).toBe(false)
    expect(estimateAsked(on)).toBe(true)
    expect(realRainUrl(on)).toBe(realRainUrl(off))
    expect(realRainUrl(on).startsWith('https://api.librewxr.net/')).toBe(true)
    expect(rainSourceOf(on)).toBe('librewxr')
    const f = { at: new Date(1_796_590_200_000), kind: 'radar' as const, src: { host: 'https://api.librewxr.net', path: '/v2/radar/1796590200' } }
    expect(frameTemplate(f)).toBe(off)
    expect(frameTemplate(f, true)).toBe(on)
    /* Iowa State's composite is radar only: no estimate to ask for. */
    expect(frameTemplate({ ...f, src: null }, true).startsWith('rainw://mesonet.agron.iastate.edu/')).toBe(true)
  })

  it("a dry day under radar: within 100 mi of Virginia Beach nothing past the radars' reach is drawn by default, and under radar the pixel is the radar's", () => {
    /* Every zoom 7 tile within 100 mi of the pier, each "raining" everywhere (the service's estimate where it has no radar). */
    const z = 7
    const a = tileOf(36.85 + 1.5, -75.98 - 1.9, z)
    const b = tileOf(36.85 - 1.5, -75.98 + 1.9, z)
    let inside = 0
    let past = 0
    for (let x = a.x; x <= b.x; x += 1) {
      for (let y = a.y; y <= b.y; y += 1) {
        const w = estimateWeights(z, x, y, SIZE)
        const off = blotchy()
        const on = blotchy()
        paintEstimate(off, SIZE, SIZE, w, false)
        paintEstimate(on, SIZE, SIZE, w, true)
        /* Every other pixel each way: the coverage is measured on its own for each. */
        for (let j = 0; j < SIZE; j += 2) {
          for (let i = 0; i < SIZE; i += 2) {
            const p = pixelLatLon(z, x, y, i, j, SIZE)
            if (greatCircleKm(36.85, -75.98, p.lat, p.lon) > 160.9) continue
            const k = (j * SIZE + i) * 4
            if (inNexradCoverage(p.lat, p.lon)) {
              /* Under radar the service's pixel is radar: never softened, dotted or cleared as an estimate. */
              inside += 1
              expect(w[j * SIZE + i]).toBe(0)
              expect([...off.slice(k, k + 4)]).toEqual([...blotchy().slice(k, k + 4)])
            } else {
              /* Past the radars' reach: nothing by default; on, softer than radar (the feather). */
              past += 1
              expect(w[j * SIZE + i]).toBeGreaterThan(0)
              expect(off[k + 3]).toBe(0)
              expect(on[k + 3]).toBeLessThanOrEqual(blotchy()[k + 3])
            }
          }
        }
      }
    }
    expect(inside).toBeGreaterThan(1000)
    expect(past).toBeGreaterThan(0)
  })

  it('on, far past every radar the estimate is softer than radar, its edge dotted; off it is gone', () => {
    const sea = tileOf(35, -50, 6)
    const w = estimateWeights(6, sea.x, sea.y, SIZE)
    const on = new Uint8ClampedArray(SIZE * SIZE * 4)
    for (let j = 40; j < 80; j += 1) for (let i = 40; i < 80; i += 1) on.set([30, 200, 60, 230], (j * SIZE + i) * 4)
    const off = on.slice()
    paintEstimate(on, SIZE, SIZE, w, true)
    paintEstimate(off, SIZE, SIZE, w, false)
    expect(on[(60 * SIZE + 60) * 4 + 3]).toBe(Math.round(230 * ESTIMATE_ALPHA))
    expect([...on.slice((40 * SIZE + 40) * 4, (40 * SIZE + 40) * 4 + 4)]).toEqual([255, 255, 255, 210])
    expect(off.every((v) => v === 0)).toBe(true)
  })

  it('off clears every pixel with any share of the estimate, the feather included, and leaves radar alone', () => {
    const px = new Uint8ClampedArray(4 * 4).fill(0)
    for (let k = 0; k < 4; k += 1) px.set([40, 90, 220, 200], k * 4)
    expect(paintEstimate(px, 2, 2, new Float32Array([0, 0.25, 0.75, 1]), false)).toBe(3)
    expect([...px.slice(0, 4)]).toEqual([40, 90, 220, 200])
    expect([...px.slice(4)].every((v) => v === 0)).toBe(true)
  })

  it('the infrared picture is not drawn under the radar (RADAR_CLOUD_UNDER off)', () => {
    expect(RADAR_CLOUD_UNDER).toBe(false)
  })
})
