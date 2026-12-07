import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * THE SKY PAGE READS LIKE AN ANSWER (Batch SIMPLE-5, C2; reorder and words
 * only). The tile opens the page; the page opens on the next event; the event
 * tab says the word, the time and where to look, the colour, golden and blue
 * rows, ONE why line, then the picture; Now says the conditions first and
 * puts the cams in a row, none of them the hero.
 */
const page = readFileSync('src/components/SkyPage.tsx', 'utf8')
const app = readFileSync('src/App.tsx', 'utf8')

/* TapInPage itself is DOM-bound (PageShell); its order is read from the source, which is the order React renders. */
const tapin = readFileSync('src/components/TapInPage.tsx', 'utf8')
describe('the order on the page', () => {
  it('rowsFirst: the hero, then the rows, then the children (the one why line), then the chart; otherwise rows after the chart', () => {
    const at = (s: string) => tapin.indexOf(s)
    for (const s of ['className="tipage__hero"', '{rowsFirst ? rowsCard : null}', "{typeof children === 'function' ? children(tab) : children}", 'tipage__chart', '{rowsFirst ? null : rowsCard}']) expect(at(s), s).toBeGreaterThan(-1)
    expect(at('className="tipage__hero"')).toBeLessThan(at('{rowsFirst ? rowsCard : null}'))
    expect(at('{rowsFirst ? rowsCard : null}')).toBeLessThan(at("{typeof children === 'function' ? children(tab) : children}"))
    expect(at("{typeof children === 'function' ? children(tab) : children}")).toBeLessThan(at('tipage__chart">'))
    expect(at('tipage__chart">')).toBeLessThan(at('{rowsFirst ? null : rowsCard}'))
    expect(tapin).toMatch(/rowsFirst = false \}: TapInPageProps/)
  })
})

describe('the Sky page and the Sky tile', () => {
  it('the Sky tile opens the Sky page (the clouds map is its own small link)', () => {
    expect(app).toMatch(/case 'sky':\n\s+setSkyTab\(undefined\)\n\s+setSkyOpen\(true\)/)
  })
  it('the event tabs and Now put the rows first; the event tab has one why line and the picture has no caption of its own', () => {
    expect(page.match(/rowsFirst: true/g)?.length).toBe(2)
    expect(page).toMatch(/<SkyScene scene=\{scene\} label=\{label\} caption=\{false\} \/>/)
    expect(page.match(/className="spage__why"/g)?.length).toBe(1)
    expect(page).not.toMatch(/spage__fogline|className="spage__doubt"/)
  })
  it('Now: no hero cam; the cams in one row, the one facing the sun first', () => {
    expect(page).not.toMatch(/snow__big/)
    expect(page).toMatch(/\[\.\.\.\(big === null \? \[\] : \[big\]\), \.\.\.cams\.strip\]/)
  })
  it('the pink is said as behind you, never as a second look, and never in the headline\'s subline (Batch SIMPLE-6, H13.2: a line of its own)', () => {
    expect(page).not.toMatch(/`pink \$\{pink\} behind you`/)
    expect(page).toMatch(/<span className="spage__behindlabel">Behind you<\/span> \{face\.behind\}/)
  })
})
