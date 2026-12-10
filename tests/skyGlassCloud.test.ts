import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cloudFalloff, cloudSpritePixels, hexRgb, over, skyFoot, skyGlassScene, SKY_GLASS_STATES } from '../src/core/skyGlass.ts'

/*
 * SIMPLE-8b, 1.10 (9 Dec 4:33 PM): the drawn sky behind the home and the
 * Weather page showed hard horizontal bands and blocky edges. The cloud
 * sprite (src/components/SkyGlass.tsx) was cut flat along its top. The
 * sprite is now computed (src/core/skyGlass.ts cloudSpritePixels) and the
 * renderer draws those pixels; these hold it to no edge anywhere.
 */

/** The largest alpha step between two neighbouring pixels, across and down. */
function maxStep(px: { width: number; height: number; data: Uint8ClampedArray }): { across: number; down: number } {
  const a = (x: number, y: number) => px.data[(y * px.width + x) * 4 + 3]
  let across = 0
  let down = 0
  for (let y = 0; y < px.height; y += 1)
    for (let x = 0; x < px.width; x += 1) {
      if (x + 1 < px.width) across = Math.max(across, Math.abs(a(x, y) - a(x + 1, y)))
      if (y + 1 < px.height) down = Math.max(down, Math.abs(a(x, y) - a(x, y + 1)))
    }
  return { across, down }
}

/*
 * The old sprite's alpha at a pixel, from its own drawing calls: a radial
 * gradient (0: alpha, 0.5: 0.55 alpha, 1: 0) of radius s at (s, s/2) under
 * setTransform(1, 0, 0, 0.5, 0, s/4), filled over (0, 0, 2s, 2s) on a 2s x s
 * canvas. Kept here as the proof the check catches the bands.
 */
function oldSprite(alpha: number, s: number): { width: number; height: number; data: Uint8ClampedArray } {
  const width = 2 * s
  const data = new Uint8ClampedArray(width * s * 4)
  for (let y = 0; y < s; y += 1) {
    const uy = (y + 0.5 - s / 4) / 0.5
    for (let x = 0; x < width; x += 1) {
      if (uy < 0) continue
      const t = Math.hypot(x + 0.5 - s, uy - s / 2) / s
      const f = t >= 1 ? 0 : t <= 0.5 ? 1 - 0.45 * (t / 0.5) : 0.55 * (1 - (t - 0.5) / 0.5)
      data[(y * width + x) * 4 + 3] = Math.round(255 * alpha * f)
    }
  }
  return { width, height: s, data }
}

/* The home at 390 x 844 and 412 x 915: the sprite is 22% of the longer side. */
const SIZES = [Math.round(844 * 0.22), Math.round(915 * 0.22)]
const ALPHAS = [...new Set(Object.values(SKY_GLASS_STATES).map((s) => skyGlassScene(s).clouds.alpha))]

describe('the cloud sprite has no edge', () => {
  it('the old sprite had one: a straight top edge at 55% alpha, a step of 40+ in one pixel down', () => {
    const old = maxStep(oldSprite(0.32, SIZES[0]))
    expect(old.down).toBeGreaterThan(40)
  })
  for (const size of SIZES)
    for (const alpha of ALPHAS)
      it(`size ${size}, alpha ${alpha}: no step over 3 (of 255) between neighbours, across or down`, () => {
        const s = maxStep(cloudSpritePixels('#ffffff', alpha, size))
        expect(s.down).toBeLessThanOrEqual(3)
        expect(s.across).toBeLessThanOrEqual(3)
      })
  it('the rim is clear: every pixel on the frame\'s four sides is 0, so a cloud never ends in a line', () => {
    const px = cloudSpritePixels('#ffffff', 0.32, SIZES[1])
    const a = (x: number, y: number) => px.data[(y * px.width + x) * 4 + 3]
    for (let x = 0; x < px.width; x += 1) {
      expect(a(x, 0)).toBe(0)
      expect(a(x, px.height - 1)).toBe(0)
    }
    for (let y = 0; y < px.height; y += 1) {
      expect(a(0, y)).toBe(0)
      expect(a(px.width - 1, y)).toBe(0)
    }
  })
  it('the core is the scene\'s alpha (what lightestPixel reads for the scrim), the falloff smooth to 0', () => {
    const px = cloudSpritePixels('#ffffff', 0.32, 200)
    const mid = (100 * px.width + 200) * 4 + 3
    expect(px.data[mid]).toBeGreaterThanOrEqual(Math.round(255 * 0.32) - 1)
    expect(cloudFalloff(0)).toBe(1)
    expect(cloudFalloff(1)).toBe(0)
    expect(cloudFalloff(0.999)).toBeLessThan(0.00001)
  })
})

/*
 * SIMPLE-8b, 1.10: "a different-coloured band under the app at the bottom,
 * behind the home indicator, on every home mode". The page under the canvas
 * was the home's ground from look-d.css, not the drawn sky's foot.
 */
describe('the page under the sky is the sky\'s own foot', () => {
  const hex = (c: readonly number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
  for (const [name, input] of Object.entries(SKY_GLASS_STATES))
    it(`${name}: the foot is the last stop, under the glow, the fog and the scrim, as the canvas's bottom row is drawn`, () => {
      const sc = skyGlassScene(input)
      let c = hexRgb(sc.stops[2]) as readonly number[]
      if (sc.glow !== null) {
        const r = 915 * (sc.glow.body === 'sun' ? 0.55 : 0.3)
        const a = sc.glow.alpha * Math.max(0, 1 - Math.hypot((0.5 - sc.glow.x) * 412, (1 - sc.glow.y) * 915) / r)
        c = over(c as [number, number, number], hexRgb(sc.glow.colour), a)
      }
      if (sc.fog !== null) c = over(c as [number, number, number], hexRgb(sc.fog.colour), sc.fog.alpha)
      c = over(c as [number, number, number], [0, 0, 0], sc.scrim)
      expect(skyFoot(sc, 412, 915)).toBe(hex(c))
    })
  it('overcast: the old ground (--d-cloud-low, #5f6878) is not the sky\'s foot: that was the band', () => {
    const foot = skyFoot(skyGlassScene(SKY_GLASS_STATES.overcast), 390, 844)
    expect(foot).not.toBe('#5f6878')
  })
  it('the stylesheet paints the page --sky-foot under a drawn sky, never over the map, after the home grounds', () => {
    const css = readFileSync('src/styles/look-d.css', 'utf8')
    const rule = css.indexOf('html:has(.skyglass.skyglass):not(:has(.mode-plan)) body {')
    expect(rule).toBeGreaterThan(css.indexOf('html:has(.home--fog) body'))
    expect(css.slice(rule, rule + 120)).toContain('background: var(--sky-foot')
  })
})
