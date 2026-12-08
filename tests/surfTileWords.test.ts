import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/* SIMPLE-7b, item 2 (8 Dec, 7:56 AM: "2 ft" over "clean" at the Surf tile's right edge); the markup is src/components/surfTilePic.test.tsx's. */
describe('the home tiles\' height label and window words (CSS)', () => {
  const css = readFileSync('src/styles/home-tiles.css', 'utf8')
  it('the height label is top left, for every chart', () => {
    const rule = css.slice(css.indexOf('.hpic__scale {'), css.indexOf('}', css.indexOf('.hpic__scale {')))
    expect(rule).toMatch(/top: 0;/)
    expect(rule).toMatch(/left: 0;/)
    expect(rule).not.toMatch(/right: 0;/)
  })
  it('the window words\' row is one line high, and goes with the other window words in a short tile', () => {
    expect(css).toMatch(/\.hpic__top--window \{[^}]*height: calc\(var\(--text-xs\) \* 1\.3\);/)
    expect(css).toMatch(/@container \(max-height: 48px\) \{\s*\.hpic__windowt,\s*\.hpic__top--window,/)
    /* A drawing shorter than the label: the label goes, never onto the time words. */
    expect(css).toMatch(/@container \(max-height: 34px\) \{\s*\.hpic__top,\s*\.hpic__scale,/)
  })
})
