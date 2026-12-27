import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/* POLISH-3b 3: the Home Surf tile's CSS and wiring; the markup is src/components/surfTileDay.test.tsx's. */
describe('the Home Surf tile, a mini of the Surf page (POLISH-3b 3): source', () => {
  it('the CSS: the window an outline, not a fill behind; its words 12 px or more', () => {
    const css = readFileSync('src/styles/home-tiles.css', 'utf8')
    const rule = css.slice(css.indexOf('.hpic__window {'), css.indexOf('}', css.indexOf('.hpic__window {')))
    expect(rule).toMatch(/fill: none;/)
    expect(rule).toMatch(/stroke: var\(--d-surf\);/)
    const words = css.slice(css.indexOf('.hpic__windowt {'), css.indexOf('}', css.indexOf('.hpic__windowt {')))
    expect(words).toMatch(/font-size: var\(--text-xs\);/)
    expect(css).toMatch(/\.hpic__now \{\s*stroke: var\(--white\);/)
  })

  it('TileHome draws it: the marks, the window\'s words and the page\'s scale', () => {
    const src = readFileSync('src/components/TileHome.tsx', 'utf8')
    expect(src).toMatch(/const marks = surfTileMarks\(hours, now, w\)/)
    expect(src).toMatch(/text: surfTileWindowWords\(w\.words\)/)
    expect(src).toMatch(/scale=\{surfScale\(bars\.map\(\(b\) => b\.v\), CHART_MIN_TOP_FT\)\}/)
    expect(src).toMatch(/now=\{marks\.now\}/)
    expect(src).not.toMatch(/clean → \$\{w\.dark/)
  })
})
