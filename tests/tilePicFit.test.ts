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

/*
 * SIMPLE-8c, 0 (the Drone tile's "7p" cut at its foot). At the largest text
 * (root 20 px) the picture's steps were fixed px (48, 34) while its rows grew
 * with the text: at 390 x 844 home screen a 20.3 px picture held 16 px time
 * words under a drawing held at 6 px, 1.7 px past its foot; at 390 x 664 in
 * a tab a 9 px picture, 13 px cut. The steps are in rem now and the drawing
 * gives way to the time words. The sums, at the default text and the largest
 * (the 9 px picture, shorter than its words, is left open):
 */
describe('a bar picture\'s time words are whole, at the default text and the largest', () => {
  const block = (has: (body: string) => boolean) => {
    const b = blocks.find((x) => has(x.body))
    if (b === undefined) throw new Error('no such @container (max-height: …rem) block')
    return b
  }
  const small = block((b) => /\.hpic__top,\s*\.hpic__scale,\s*\.hpic__limitt \{\s*display: none;/.test(b) && rule(b, '.hpic__draw', 'min-height') !== null)
  const mid = block((b) => rule(b, '.hpic__ticks', 'height') === 'var(--text-xs)')
  const px = (v: string | null) => Number.parseFloat(v ?? 'NaN')

  /** What the rows a picture h px high stacks need, at root `R` px. */
  const need = (h: number, R: number) => {
    const xs = (rem('text-xs') / ROOT_PX) * R
    if (h <= small.maxRem * R) return xs + 1 + px(rule(small.body, '.hpic__draw', 'min-height'))
    if (h <= mid.maxRem * R) return xs + 1 + xs + 1 + px(rule(mid.body, '.hpic__draw', 'min-height'))
    return 1.35 * xs + 2 + 1.3 * xs + 2 + 10
  }

  it('every picture as tall as its time words holds the rows it shows (root 16 and 20 px)', () => {
    const cut: string[] = []
    for (const R of [16, 20]) {
      const words = (rem('text-xs') / ROOT_PX) * R + 1
      for (let h = words; h <= 64; h += 0.25) if (need(h, R) > h + 0.01) cut.push(`root ${R}: a ${h} px picture needs ${need(h, R).toFixed(2)} px`)
    }
    expect(cut).toEqual([])
  })

  it('the look seen: 390 x 844 home screen at the largest text, a 20.3 px picture (its words 1.7 px cut before)', () => {
    expect(need(20.3, 20)).toBeLessThanOrEqual(20.3)
  })
})

/*
 * SIMPLE-8d-2c, 3 (22 Dec: the Drone tile's bars 11.6 px at 375 x 667 with the advisory and fog strip, under
 * its scale row and over its time words). The bars are read against the limit's line: 24 px or more wherever
 * the picture holds its time words and 24 px of bars. Under 3.75rem the Drone tile's scale row gives way.
 */
describe("the Drone tile's chart is 24 px or more", () => {
  const MIN_BARS_PX = 24
  const drone = blocks.find((b) => /\.hpic--drone \.hpic__top \{\s*display: none;/.test(b.body))
  const mid = blocks.find((b) => rule(b.body, '.hpic__ticks', 'height') === 'var(--text-xs)')
  const small = blocks.find((b) => /\.hpic__top,\s*\.hpic__scale,\s*\.hpic__limitt \{\s*display: none;/.test(b.body))
  /** The drone chart's bars in a picture h px high at root R px: h less the rows it shows. */
  const bars = (h: number, R: number) => {
    const xs = (rem('text-xs') / ROOT_PX) * R
    const scaleRow = drone !== undefined && h <= drone.maxRem * R ? 0 : small !== undefined && h <= small.maxRem * R ? 0 : mid !== undefined && h <= mid.maxRem * R ? xs + 1 : 1.35 * xs + 2
    const timeRow = mid !== undefined && h <= mid.maxRem * R ? xs + 1 : 1.3 * xs + 2
    return h - scaleRow - timeRow
  }

  it('the rule is there: the scale row goes under 3.75rem', () => {
    expect(drone?.maxRem).toBe(3.75)
  })

  it('every picture with room for its time words and 24 px draws 24 px of bars (root 16 and 20 px)', () => {
    const short: string[] = []
    for (const R of [16, 20]) {
      const room = (rem('text-xs') / ROOT_PX) * R + 1 + MIN_BARS_PX
      for (let h = room; h <= 96; h += 0.25) if (bars(h, R) < MIN_BARS_PX - 0.01) short.push(`root ${R}: a ${h} px picture draws ${bars(h, R).toFixed(2)} px`)
    }
    expect(short).toEqual([])
  })

  /* Measured by scripts/audit-home-fit.mjs on 22 Dec, the old rule against this one (the bars: 18.6 px, now 31.6; 15.2 at 320 x 568, now 32.8). */
  it('the look seen: 390 x 844 home screen, advisory + fog, a 44.6 px picture: 18.6 px of bars under its scale row, 31.6 without it', () => {
    expect(44.6 - 13 - 13).toBeCloseTo(18.6, 5)
    expect(bars(44.6, 16)).toBeCloseTo(31.6, 5)
  })

  /* Left open (the tile is short, not the rule): 375 x 667 with the advisory + fog, a 24.6 px picture, 11.6 px of bars under 13 px of time words. */
  it('a picture under its time words and 24 px cannot hold the chart whatever the scale row does', () => {
    expect(bars(24.6, 16)).toBeCloseTo(11.6, 5)
  })
})
