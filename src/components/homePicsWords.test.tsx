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
    expect(html).not.toMatch(/data-anchor="(mid|end)"/)
  })
  it('the 30 Nov Drone tile (limit 23 kt over gusts to 20): under the line, held inside the drawing', () => {
    const values = [12, 14, 16, 18, 20, 17].map((v) => ({ v, on: true }))
    const html = renderToStaticMarkup(<BarsPic values={values} floor={15} tone="drone" limit={23} limitText="limit 23" ticks={[]} />)
    /* top = 23 × 1.12; the line at 89% of the height: the words go under it. */
    expect(html).toContain('data-side="below"')
    expect(html).toMatch(/--at:10\.7%/)
  })
})
