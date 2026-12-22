import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BarsPic, SkyPic } from './HomePics.tsx'
import { surfBarsKey } from '../core/surfBarsKey.ts'
import { droneLimitWords, droneScale } from '../core/droneTile.ts'

/*
 * SIMPLE-8d-2, 5 · HOME FIT AND FINISH. The labels here; the clipping is read
 * in the browser at 320, 375 and 390 px by scripts/audit-home-fit.mjs (CLIPS);
 * the style sheet's half is tests/homeFit8d2Css.test.ts.
 */
describe('SIMPLE-8d-2, 5: the home tiles, fit and finish', () => {
  it('the Sky tile says its event time once: the line says it, the arc carries "now" alone', () => {
    const up = renderToStaticMarkup(<SkyPic nowShare={0.4} nowText="now" eventShare={1} lit band={null} />)
    expect(up.match(/class="hpic__tick[ "]/g)?.length).toBe(1)
    expect(up).toMatch(/>now</)
    expect(up).not.toMatch(/hpic__tick--event/)
    /* The event's end of the arc is still marked. */
    expect(up).toMatch(/class="hpic__event"/)
    /* After dark: no row of words under the arc at all. */
    const dark = renderToStaticMarkup(<SkyPic nowShare={null} nowText="now" eventShare={1} lit={false} band={null} />)
    expect(dark).not.toMatch(/hpic__ticks/)
  })

  it('the Drone chart: the top of the scale and the limit both say their unit (25 kt, limit 23 kt)', () => {
    expect(droneLimitWords(23.4, 'kt')).toBe('limit 23 kt')
    expect(droneLimitWords(10, 'mph')).toBe('limit 10 mph')
    const h = renderToStaticMarkup(<BarsPic values={[{ v: 6, on: false }, { v: 20, on: false }]} floor={0} tone="drone" limit={23} limitText={droneLimitWords(23, 'kt')} scale={droneScale([6, 20], 23, 'kt')} ticks={[]} />)
    expect(h).toMatch(/data-scale="true">25 kt</)
    expect(h).toMatch(/data-limit-words="true">limit 23 kt</)
    /* The dashed line marks the limit; one height label. */
    expect(h).toMatch(/class="hpic__limit"/)
    expect(h.match(/data-scale/g)?.length).toBe(1)
  })

  it('the Surf bars get a key: the steps on the bars, lowest first, each once, in the Surf page legend\'s words', () => {
    expect(surfBarsKey(['q4', 'q3', 'q3', 'none', undefined, 'q4'])).toEqual([
      { step: 3, word: 'Poor–fair' },
      { step: 4, word: 'Fair' },
    ])
    expect(surfBarsKey(['none', undefined])).toEqual([])
    const h = renderToStaticMarkup(<BarsPic values={[{ v: 2, on: false, tone: 'q3' }, { v: 3, on: true, tone: 'q4' }]} floor={3} tone="surf" keys={surfBarsKey(['q3', 'q4'])} scale={{ top: 4, label: '4 ft' }} ticks={[]} />)
    expect(h).toMatch(/data-bars-key="true"/)
    expect(h).toMatch(/class="hpic__key" data-sq="3">Poor–fair</)
    expect(h).toMatch(/class="hpic__key" data-sq="4">Fair</)
    /* On the row above the drawing, after the height label: never on the bars. */
    expect(h.indexOf('data-bars-key')).toBeGreaterThan(h.indexOf('data-scale'))
    expect(h.indexOf('data-bars-key')).toBeLessThan(h.indexOf('hpic__draw'))
  })
})
