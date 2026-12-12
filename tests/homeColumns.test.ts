import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { homeOneColumn, ONE_COLUMN_MAX_REM } from '../src/core/homeColumns.ts'

/*
 * ONE TILE TO A ROW AT THE LARGEST TEXT (SIMPLE-8c, decision 8, 11 Dec:
 * "Drone tile at the largest text: one tile per row, full width"). 11 Dec,
 * home fit at the root's 125%: at 390 x 664 in a tab the two-up Drone tile's
 * picture was 9 px and its time words 7 px cut; on the home-screen app Sky
 * and Tide drew no picture. The phones and text sizes below are written out
 * by hand (not read from the code under test); the browser half is
 * scripts/audit-home-fit.mjs's largest-text looks.
 */
const css = readFileSync('src/styles/home-tiles.css', 'utf8')
const tokens = readFileSync('src/styles/tokens.css', 'utf8')

describe('which screens take one tile to a row', () => {
  const ONE: [string, number, number][] = [
    ['390 px at 125% (the audits\' largest text)', 390, 20],
    ['412 px at 125%', 412, 20],
    ['375 px at 125%', 375, 20],
    ['430 px at 150%', 430, 24],
    ['390 px with Safari\'s text zoom at 125% (312 CSS px, the root 16)', 312, 16],
  ]
  const TWO: [string, number, number][] = [
    ['390 px at the default text', 390, 16],
    ['375 px at the default text', 375, 16],
    ['360 px at the default text', 360, 16],
    ['412 px at the default text', 412, 16],
    ['430 px at the default text', 430, 16],
    ['390 px at 115%', 390, 18.4],
    ['430 px at 125% (932 px tall: the two-up tiles have the height)', 430, 20],
    ['a landscape phone at 125%', 844, 20],
  ]
  for (const [what, w, root] of ONE) it(`one to a row: ${what}`, () => expect(homeOneColumn(w, root)).toBe(true))
  for (const [what, w, root] of TWO) it(`two to a row: ${what}`, () => expect(homeOneColumn(w, root)).toBe(false))
  it('a size not known keeps the default two', () => {
    expect(homeOneColumn(390, Number.NaN)).toBe(false)
    expect(homeOneColumn(0, 16)).toBe(false)
    expect(homeOneColumn(390, 0)).toBe(false)
  })
  it('the line is in rem, between the two', () => expect(ONE_COLUMN_MAX_REM).toBe(21))
})

/** The declarations of the one rule with exactly this selector. */
function decl(selector: string): Record<string, string> {
  const at = css.indexOf(`${selector} {`)
  if (at < 0) throw new Error(`no rule ${selector}`)
  const body = css.slice(at + selector.length + 2, css.indexOf('}', at))
  return Object.fromEntries(body.split(';').map((d) => d.split(':').map((x) => x.trim())).filter((d) => d.length === 2 && d[0] !== '').map(([k, v]) => [k, v]))
}
const remOf = (v: string | undefined): number => {
  const m = /^([\d.]+)rem$/.exec(v ?? '')
  if (m === null) throw new Error(`not rem: ${v}`)
  return Number(m[1])
}
const token = (name: string): number => {
  const m = new RegExp(`--${name}:\\s*([\\d.]+)rem`).exec(tokens)
  if (m === null) throw new Error(`no token --${name}`)
  return Number(m[1])
}

describe('one to a row: each tile is full width and tall enough for its whole picture', () => {
  const ROOT = 20
  it('one column, the rows the tiles\' own height, and the body scrolls', () => {
    const grid = decl(".homep[data-columns='one'] .htiles")
    expect(grid['grid-template-columns']).toBe('minmax(0, 1fr)')
    expect(grid['grid-template-rows']).toBe('none')
    expect(grid.flex).toBe('none')
    expect(decl(".homep[data-columns='one'] .homep__body")['overflow-y']).toBe('auto')
  })

  it('at the root\'s 125% the picture gets its full 64 px under the words (the framed pictures\' cap)', () => {
    const tilePx = remOf(decl(".homep[data-columns='one'] .htile").height) * ROOT
    /* The tile's own box: 10 px padding top and bottom, a 1 px border (.htile). */
    const box = tilePx - 2 * 10 - 2 * 1
    /* Its words at the default line heights, in rem (.htile__head's 20 px floor or the label's line, .htile__value, .htile__line), the 2 px gaps, the 4 px over the picture. */
    const head = Math.max(20, token('text-label') * ROOT * 1.3)
    const value = 1.3125 * ROOT * 1.15
    const line = 0.8125 * ROOT * 1.3
    const words = head + value + line + 3 * 2 + 4
    const frameCap = Number.parseFloat(/\.htile__pic > \.hpic--arrows \{\s*max-height: (\d+)px;/.exec(css)?.[1] ?? 'NaN')
    expect(frameCap).toBe(64)
    expect(box - words).toBeGreaterThanOrEqual(frameCap)
    /* Over the 5.5rem line where a tile closes up its words: the default rules hold. */
    expect(box).toBeGreaterThan(5.5 * ROOT)
  })

  it('the cause, in the same sums: the 9 px picture of a two-up tile at 390 x 664 had no room for its 15 px time words', () => {
    expect(9).toBeLessThan(token('text-xs') * ROOT)
  })
})
