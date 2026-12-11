import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BarsPic, Ticks } from './HomePics.tsx'

/* Batch SIMPLE-4, Section 5.7: the tile pictures draw what src/core/tileTicks.ts placed (tests/tileTicks.test.ts holds the rule). */
const FISH = [
  { x: 0, text: 'now', tone: 'now' as const },
  { x: 0.04, text: '12:01p', tone: 'tide' as const },
  { x: 1, text: '6p' },
]

describe('the home tile pictures, their words', () => {
  it('draws what it placed, left edges, no squeezed word', () => {
    const html = renderToStaticMarkup(<Ticks ticks={FISH} />)
    expect(html.match(/class="hpic__tick[ "]/g)?.length).toBe(3)
    expect(html).not.toMatch(/data-anchor="mid"/)
    /* SIMPLE-8c, 0: the word against the row's end is held by its right edge (src/components/homeTickEnds.test.tsx); only that one. */
    expect(html.match(/data-anchor="end"/g)?.length ?? 0).toBe(1)
    expect(html).toMatch(/data-anchor="end" style="left:100%">6p</)
  })
  /*
   * SIMPLE-8 (9 Dec, the 1.1 contact sheet: "limit 23" printed over the Drone
   * tile's tallest bars). Batch SIMPLE-4, Section 5.7 held the words inside
   * the drawing beside the line (under it here, at 89% of the height), which
   * is where the tall hours are. They are on the row above the drawing now, at
   * its right end, and nothing of the limit's words is inside the drawing.
   */
  it('the 30 Nov Drone tile (limit 23 kt over gusts to 20): the limit\'s words on the row above the bars, none inside the drawing', () => {
    const values = [12, 14, 16, 18, 20, 17].map((v) => ({ v, on: true }))
    const html = renderToStaticMarkup(<BarsPic values={values} floor={15} tone="drone" limit={23} limitText="limit 23" scale={{ top: 25, label: '25 kt' }} ticks={[]} />)
    const top = html.slice(html.indexOf('class="hpic__top hpic__top--window"'), html.indexOf('class="hpic__draw"'))
    const draw = html.slice(html.indexOf('class="hpic__draw"'))
    expect(top).toMatch(/data-scale[^>]*>25 kt<[\s\S]*class="hpic__limitt num" data-limit-words="true">limit 23</)
    expect(draw).not.toContain('limit 23')
    expect(draw).not.toContain('hpic__limitt')
    expect(html).not.toContain('data-side=')
    /* The line itself stays in the drawing. */
    expect(draw).toContain('class="hpic__limit"')
  })
  it('a limit with no scale still gets the row above, its words alone at the right', () => {
    const html = renderToStaticMarkup(<BarsPic values={[{ v: 20, on: true }]} floor={15} tone="drone" limit={23} limitText="limit 23" ticks={[]} />)
    expect(html.indexOf('hpic__limitt')).toBeGreaterThan(html.indexOf('class="hpic__top hpic__top--window"'))
    expect(html.indexOf('hpic__limitt')).toBeLessThan(html.indexOf('class="hpic__draw"'))
  })
})
