import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * A HOME CHART KEEPS ITS AXIS (Addendum 5, F6; D1). 6 Dec 8:59 AM,
 * Sandbridge: the Surf tile drew its bars with no "now" and no "7p" under
 * them. src/styles/home-tiles.css had `@container (max-height: 48px) {
 * .hpic__ticks, … { display: none } }` (a548072, 24 Nov), and the alert lines
 * left the pictures under 48 px (the G6 probe: an 88 px content box at
 * 390 x 664), so every chart lost its time words at once. Now no container
 * rule hides them; a short picture closes the row up to its 12 px words.
 * The browser half is the home fit and briefing audits (the Surf tile's
 * "now" and its last hour on screen).
 */
const css = readFileSync('src/styles/home-tiles.css', 'utf8')

/** Every `@container (…) { … }` block in the file, with its query and body. */
function containerBlocks(): { query: string; body: string }[] {
  const out: { query: string; body: string }[] = []
  const re = /@container ([^{]+)\{/g
  for (let m = re.exec(css); m !== null; m = re.exec(css)) {
    let depth = 1
    let i = re.lastIndex
    for (; i < css.length && depth > 0; i += 1) depth += css[i] === '{' ? 1 : css[i] === '}' ? -1 : 0
    out.push({ query: m[1].trim(), body: css.slice(re.lastIndex, i - 1) })
  }
  return out
}
/** The selectors of every rule in a body that sets display: none. */
const hidden = (body: string): string[] => [...body.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((r) => /display:\s*none/.test(r[2])).flatMap((r) => r[1].split(',').map((s) => s.trim()))

describe('a home chart keeps its time words (F6)', () => {
  const blocks = containerBlocks()

  it('the file has its container rules (the parse reads them)', () => {
    expect(blocks.length).toBeGreaterThanOrEqual(4)
    expect(blocks.some((b) => b.query === '(max-height: 3rem)')).toBe(true)
  })

  it('no container rule hides the time words or a single tick', () => {
    for (const b of blocks) {
      const gone = hidden(b.body)
      expect(gone, `@container ${b.query}`).not.toContain('.hpic__ticks')
      expect(gone, `@container ${b.query}`).not.toContain('.hpic__tick')
    }
  })

  it('a short picture closes the row up to its 12 px words instead', () => {
    const short = blocks.find((b) => b.query === '(max-height: 3rem)')
    const row = /\.hpic__ticks \{([^}]*)\}/.exec(short?.body ?? '')?.[1] ?? ''
    expect(row).toMatch(/height:\s*var\(--text-xs\);/)
    expect(row).toMatch(/line-height:\s*1;/)
    /* 12 px is --text-xs, the smallest type shown: the words are never shrunk to fit. */
    expect(readFileSync('src/styles/tokens.css', 'utf8')).toMatch(/--text-xs:\s*0\.75rem/)
  })

  /*
   * SIMPLE-8, 4.9 (home fit, iPhone tab at the largest text, html 125%: the
   * Drone tile's height label 2 px into its bars). The closed-up rows were
   * 12 px while their words are --text-xs at line-height 1, a rem: 15 px at
   * 125%, so the label hung 3 px out of its row, 2 px past the 1 px margin,
   * into the drawing. A closed-up row is its words' height in the same unit.
   */
  it('a closed-up row grows with the text: its height is its words\' size, never px', () => {
    const short = blocks.find((b) => b.query === '(max-height: 3rem)')
    const body = short?.body ?? ''
    const ruleOf = (sel: string): string => new RegExp(`(?:^|[}\\s])${sel.replace(/[.]/g, '\\.')} \\{([^}]*)\\}`).exec(body)?.[1] ?? ''
    for (const sel of ['.hpic__top--window', '.hpic__ticks']) {
      const r = ruleOf(sel)
      expect(r, sel).toMatch(/height:\s*var\(--text-xs\);/)
      expect(r, sel).not.toMatch(/(?:^|[^-])height:\s*[\d.]+px/)
    }
    /* The words in those rows: --text-xs, at line-height 1 there. */
    expect(css).toMatch(/\.hpic__scale \{[^}]*font-size: var\(--text-xs\);/)
    expect(css).toMatch(/\.hpic__limitt \{[^}]*font-size: var\(--text-xs\);/)
    expect(css).toMatch(/\.hpic__ticks \{[^}]*font-size: var\(--text-xs\);/)
    expect(body).toMatch(/\.hpic__top--window \.hpic__scale,\s*\.hpic__top--window \.hpic__limitt \{\s*line-height: 1;/)
  })

  /* SIMPLE-5 D1.1: the Surf tile's ticks are its daylight run's three (src/core/surfTileSpan.ts surfTileTicks: "now" or the day and hour, the middle, the last; tests/surfTileSpan.test.ts), with its one height label. */
  it('the Surf tile gives its chart the daylight run\'s ticks and one height label (src/components/TileHome.tsx)', () => {
    const tile = readFileSync('src/components/TileHome.tsx', 'utf8')
    /* POLISH-3b 3: the props one per line; the floor the Surf page's (CHART_MIN_TOP_FT, 3 ft). */
    expect(tile).toMatch(/<BarsPic\s+values=\{bars\}\s+floor=\{CHART_MIN_TOP_FT\}\s+tone="surf"[\s\S]*?scale=\{surfScale\([\s\S]*?ticks=\{surfTileTicks\(/)
  })
})
