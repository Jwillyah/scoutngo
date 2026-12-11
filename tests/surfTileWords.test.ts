import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/* SIMPLE-7b, item 2 (8 Dec, 7:56 AM: "2 ft" over "clean" at the Surf tile's right edge); the markup is src/components/surfTilePic.test.tsx's. */
describe('the home tiles\' height label and window words (CSS)', () => {
  const css = readFileSync('src/styles/home-tiles.css', 'utf8')
  it('the height label is in the row above the drawing, at its left, for every chart (SIMPLE-8, 1.1: never over a bar)', () => {
    const rule = css.slice(css.indexOf('.hpic__scale {'), css.indexOf('}', css.indexOf('.hpic__scale {')))
    expect(rule).not.toMatch(/position: absolute;/)
    expect(rule).toMatch(/flex: none;/)
    expect(css).toMatch(/\.hpic__top--window \{[^}]*display: flex;/)
  })
  it('the window words\' row is one line high, and goes with the other window words in a short tile', () => {
    expect(css).toMatch(/\.hpic__top--window \{[^}]*height: calc\(var\(--text-xs\) \* 1\.3\);/)
    /* SIMPLE-8, 1.1: under 48 px the window's words go and the row stays, for the height label; under 34 px the row goes too. */
    expect(css).toMatch(/@container \(max-height: 3rem\) \{\s*\.hpic__windowt,\s*\.hpic__arrowat \{/)
    /* A drawing shorter than the label: the label goes, never onto the time words. */
    expect(css).toMatch(/@container \(max-height: 2\.125rem\) \{\s*\.hpic__top,\s*\.hpic__scale,/)
  })
})
