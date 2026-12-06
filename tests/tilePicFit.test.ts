import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * A SHORT HOME TILE KEEPS ITS PICTURE (Addendum 6, G6). 6 Dec 9:17 AM, a
 * fresh install at Virginia Beach: Sky, Drone, Wind, Tide and Surf showed
 * their words and no picture. The pictures were drawn and hidden: the rule
 * `@container (max-height: 5.5rem) { .htile__pic { display: none } }` and an
 * alert strip of two lines left 110 px tiles at 390 x 664 (an 88 px content
 * box, measured by the probe in the G6 causes): all five pictures went at
 * once. Before G5's strip, the advisory line and the fog card left 92 px.
 *
 * This holds the sums the CSS makes (src/styles/home-tiles.css): a short tile
 * closes up its words, and the picture is dropped only where it would get
 * less than 12 px. The browser half is the home fit and briefing audits.
 */
const css = readFileSync('src/styles/home-tiles.css', 'utf8')
const tokens = readFileSync('src/styles/tokens.css', 'utf8')
const ROOT_PX = 16
const MIN_PIC_PX = 12

const rem = (name: string): number => {
  const m = new RegExp(`--${name}:\\s*([\\d.]+)rem`).exec(tokens)
  if (m === null) throw new Error(`no token --${name}`)
  return Number(m[1]) * ROOT_PX
}
/** Every `@container (max-height: Xrem)` block in the file, with its body. */
function containerBlocks(): { maxRem: number; body: string }[] {
  const out: { maxRem: number; body: string }[] = []
  const re = /@container \(max-height: ([\d.]+)rem\) \{/g
  for (let m = re.exec(css); m !== null; m = re.exec(css)) {
    let depth = 1
    let i = re.lastIndex
    for (; i < css.length && depth > 0; i += 1) depth += css[i] === '{' ? 1 : css[i] === '}' ? -1 : 0
    out.push({ maxRem: Number(m[1]), body: css.slice(re.lastIndex, i - 1) })
  }
  return out
}
const rule = (body: string, selector: string, prop: string): string | null => {
  const m = new RegExp(`${selector.replace('.', '\\.')} \\{([^}]*)\\}`).exec(body)
  const p = m === null ? null : new RegExp(`${prop}:\\s*([^;]+);`).exec(m[1])
  return p === null ? null : p[1].trim()
}
const blocks = containerBlocks()
const hide = blocks.filter((b) => rule(b.body, '.htile__pic', 'display') === 'none')
const compact = blocks.find((b) => rule(b.body, '.htile__value', 'line-height') !== null)

/** The words of a tile under the compact rules, px: the label row, the value, the line, the tile's 2 px gaps. */
function compactWordsPx(): number {
  if (compact === undefined) throw new Error('no compact block')
  const chev = rule(compact.body, '.htile__chev', 'font-size')
  const chevPx = chev === 'var(--text-lg)' ? rem('text-lg') : Number.NaN
  /* The row's tallest: the chevron (line-height 1), the "map ›" hint (12 px at 1.3), the label at the compact line height. */
  const head = Math.max(chevPx, rem('text-xs') * 1.3, rem('text-label') * Number(rule(compact.body, '.htile__head', 'line-height')))
  const value = 1.3125 * ROOT_PX * Number(rule(compact.body, '.htile__value', 'line-height'))
  const line = 0.8125 * ROOT_PX * Number(rule(compact.body, '.htile__line', 'line-height'))
  const gaps = 3 * 2
  const picTop = Number.parseFloat(rule(compact.body, '.htile__pic', 'margin-top') ?? 'NaN')
  return head + value + line + gaps + picTop
}

describe('a short home tile keeps its picture (G6)', () => {
  it('the rules are there: one compact block at 5.5rem, one hide block under it', () => {
    expect(compact?.maxRem).toBe(5.5)
    expect(hide).toHaveLength(1)
    expect(hide[0].maxRem).toBeLessThan(5.5)
  })

  it('wherever the picture is shown, it gets 12 px or more', () => {
    const words = compactWordsPx()
    expect(Number.isFinite(words)).toBe(true)
    /* Just over the hide line, the picture's share. */
    const justShown = hide[0].maxRem * ROOT_PX + 1 - words
    expect(justShown).toBeGreaterThanOrEqual(MIN_PIC_PX)
  })

  it('the 6 Dec look draws: an 88 px content box (390 x 664, advisory + fog strip)', () => {
    const box = 88
    expect(box).toBeGreaterThan(hide[0].maxRem * ROOT_PX)
    expect(box - compactWordsPx()).toBeGreaterThanOrEqual(20)
  })

  it('the old rule hid it (the cause, in the same units)', () => {
    const oldHideMaxPx = 5.5 * ROOT_PX
    expect(88 <= oldHideMaxPx).toBe(true)
  })
})
