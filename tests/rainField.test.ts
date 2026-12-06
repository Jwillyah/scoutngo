import { describe, expect, it } from 'vitest'
import { dbzField, paintField, RAIN_DRY_DBZ, RAIN_UPSAMPLE, rainAlpha, softenField, upsampleField } from '../src/lib/worldRain.ts'

/* Batch SIMPLE-5, B3.5: "blotchy and pixelated next to Windy". A smooth interpolated field, not blocks; light rain mostly clear. */
describe('the smooth rain field', () => {
  it('upsampling is bilinear: a step becomes a ramp, the ends held', () => {
    const up = upsampleField(new Float32Array([0, 40]), 2, 1, 2)
    expect(Array.from(up).slice(0, 4)).toEqual([0, 10, 30, 40])
  })
  it('a lone speckle softens below the clear line and is not drawn', () => {
    const w = 5
    const f = new Float32Array(w * w).fill(RAIN_DRY_DBZ)
    f[12] = 15
    expect(paintField(softenField(f, w, w), new Uint8ClampedArray(w * w * 4))).toBe(0)
  })
  it('a shower keeps a solid core, and its edge fades over pixels instead of stopping on a square', () => {
    const w = 8
    const f = new Float32Array(w * w).fill(RAIN_DRY_DBZ)
    for (let y = 2; y < 6; y += 1) for (let x = 2; x < 6; x += 1) f[y * w + x] = 45
    const W = w * RAIN_UPSAMPLE
    const rgba = new Uint8ClampedArray(W * W * 4)
    expect(paintField(upsampleField(softenField(f, w, w), w, w, RAIN_UPSAMPLE), rgba)).toBeGreaterThan(0)
    const row = Array.from({ length: W }, (_, x) => rgba[((W / 2) * W + x) * 4 + 3])
    /* Across the middle the alpha passes through more than on and off: a ramp. */
    expect(new Set(row).size).toBeGreaterThan(3)
    expect(Math.max(...row)).toBe(255)
    expect(row[0]).toBe(0)
  })
  it('light rain is mostly clear; heavy rain is solid', () => {
    expect(rainAlpha(20)).toBeLessThan(0.5)
    expect(rainAlpha(40)).toBe(1)
  })
  it("reads a LibreWXR tile into a field, dry where it says none", () => {
    const rgba = new Uint8ClampedArray([0, 0, 0, 0, 32 + 30, 0, 0, 255])
    expect(Array.from(dbzField(rgba, 'librewxr'))).toEqual([RAIN_DRY_DBZ, 30])
  })
})
