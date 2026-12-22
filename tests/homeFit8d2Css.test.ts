import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * SIMPLE-8d-2, 5 · HOME FIT AND FINISH, the style sheet's half (the
 * pictures' words: src/components/homeFit8d2.test.tsx; the browser's look at
 * 320, 375 and 390 px: scripts/audit-home-fit.mjs CLIPS).
 */
const css = readFileSync('src/styles/home-tiles.css', 'utf8')
const rule = (sel: string) => {
  const i = css.indexOf(`${sel} {`)
  return i < 0 ? '' : css.slice(i, css.indexOf('}', i))
}

describe('SIMPLE-8d-2, 5: the home style sheet', () => {
  it('the alert strip wraps its words, never an ellipsis and never past the right edge (the two stacked rows kept)', () => {
    for (const sel of ['.homep__striphead,\n.homep__stripwhen', '.homep__strip .homep__facts']) {
      const r = rule(sel)
      expect(r, sel).not.toBe('')
      expect(r, sel).not.toMatch(/white-space: nowrap|text-overflow: ellipsis/)
      /* ux-rules 4: it wraps between words, never inside one. */
      expect(r, sel).not.toMatch(/overflow-wrap: anywhere|word-break: break-all/)
    }
    expect(rule('.homep__stripline')).toMatch(/flex-wrap: wrap/)
    expect(rule('.homep__strip')).toMatch(/flex-direction: column/)
  })

  it('a short Tide or Sky picture drops its words, so the curve and the arc keep the height (the bars keep theirs)', () => {
    const at = css.indexOf('@container (max-height: 2.125rem) {')
    expect(at).toBeGreaterThan(0)
    const block = css.slice(at, css.indexOf('\n}\n', at))
    expect(block).toMatch(/\.hpic--tide \.hpic__ticks,\s*\.hpic--sky \.hpic__ticks \{\s*display: none;/)
    expect(block).not.toMatch(/\.hpic--(surf|drone) \.hpic__ticks/)
  })

  it("the Surf bars' key takes its colour from the one quality colour sheet", () => {
    expect(readFileSync('src/styles/surf-quality.css', 'utf8')).toMatch(/\.hpic__key\[data-sq\]::before/)
  })
})
