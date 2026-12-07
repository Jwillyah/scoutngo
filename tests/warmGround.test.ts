import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * WARM AT GOLDEN HOUR AND SUNSET (Batch SIMPLE-5, Section 5.4). look-d.css is
 * the last sheet (src/main.tsx), so its .home--golden is the ground the home
 * shows when src/core/homeDay.ts groundOf or src/core/liveSky.ts says
 * golden. It drew navy to #3b3f86; the horizon end must be a warm colour.
 */
const css = readFileSync('src/styles/look-d.css', 'utf8')
const block = /\.home--golden,\s*\.dpage\.home--golden\s*\{([^}]*)\}/.exec(css)?.[1] ?? ''
const hsl = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  const h = d === 0 ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  const l = (max + min) / 2
  return { h: h * 60, s: d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1)), l }
}

describe('the golden ground is warm', () => {
  it('look-d.css has it, and it is the last sheet main.tsx loads', () => {
    expect(block).toMatch(/linear-gradient/)
    const main = readFileSync('src/main.tsx', 'utf8')
    expect(main.lastIndexOf("import './styles/look-d.css'")).toBeGreaterThan(main.lastIndexOf("import './styles/app.css'"))
  })
  it('the horizon end of its gradient is warm (red to orange), the top stays the night navy for the header', () => {
    const stops = [...(/linear-gradient\(([^;]*)\)\s*;?\s*$/.exec(block.trim())?.[1] ?? '').matchAll(/#[0-9a-f]{6}/gi)].map((m) => m[0])
    const last = hsl(stops[stops.length - 1])
    expect(last.h).toBeGreaterThanOrEqual(0)
    expect(last.h).toBeLessThanOrEqual(40)
    expect(last.s).toBeGreaterThan(0.4)
    expect(block).toMatch(/var\(--d-night-top\) 0%/)
  })
})
