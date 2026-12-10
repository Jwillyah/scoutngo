import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { curveFromExtremes, type TideExtreme } from '../core/tide.ts'
import { TideCurve } from './TideCurve.tsx'

const NY = 'America/New_York'
const LOW = Date.UTC(2026, 10, 19, 22, 48)
const STEP = (6 * 60 + 12) * 60_000
const EXTREMES: TideExtreme[] = [-2, -1, 0, 1, 2].map((k) => ({ at: new Date(LOW + k * STEP), feet: k % 2 === 0 ? 0.8 : 3.4, kind: k % 2 === 0 ? ('low' as const) : ('high' as const) }))
const CURVE = curveFromExtremes(EXTREMES)
const NOW = new Date(LOW - 75 * 60_000)
const base = { curve: CURVE, from: new Date(NOW.getTime() - 2 * 3_600_000), to: new Date(NOW.getTime() + 16 * 3_600_000), timeZone: NY, now: NOW }
const pathOf = (h: string) => /<path class="tcurve__line" d="([^"]+)"/.exec(h)?.[1]

describe('the one tide curve', () => {
  it('the three screens draw the same line from the same samples', () => {
    const page = renderToStaticMarkup(<TideCurve variant="page" {...base} />)
    const chart = renderToStaticMarkup(<TideCurve variant="chart" {...base} />)
    expect(pathOf(page)).toBeDefined()
    /* The page and the chart are the same height of plot only when padded alike; the shape is the same samples at the same x. */
    const xs = (h: string) => [...pathOf(h)!.matchAll(/[ML]?([\d.]+),/g)].map((m) => m[1])
    expect(xs(page)).toEqual(xs(chart))
    expect(pathOf(renderToStaticMarkup(<TideCurve variant="page" {...base} />))).toBe(pathOf(page))
  })
  it('the strip is thin: a line and a now dot, no words', () => {
    const h = renderToStaticMarkup(<TideCurve variant="strip" {...base} marks={[{ at: new Date(LOW), kind: 'low', label: 'low 5:48p' }]} />)
    expect(h).toContain('tcurve--strip')
    expect(h).toContain('tcurve__nowdot')
    expect(h).not.toContain('<text')
    expect(h).not.toContain('tcurve__area')
  })
  it('the page has a now line with "now", the marker’s words and the time axis', () => {
    const h = renderToStaticMarkup(<TideCurve variant="page" {...base} marks={[{ at: new Date(LOW), kind: 'low', label: 'low 5:48p' }]} />)
    expect(h).toContain('tcurve__nowline')
    expect(h).toContain('>now<')
    expect(h).toContain('>low 5:48p<')
    expect(h).toContain('tcurve__tick')
  })
  it('the chart draws the window band with its words, and the turn marker', () => {
    const h = renderToStaticMarkup(
      <TideCurve variant="chart" {...base} band={{ from: new Date(LOW - 30 * 60_000), to: new Date(LOW + 90 * 60_000), label: 'major 5:10–7:10' }} marks={[{ at: new Date(LOW), kind: 'low', label: 'tide turn 5:48' }]} />,
    )
    expect(h).toContain('data-tide-band')
    expect(h).toContain('major 5:10–7:10')
    expect(h).toContain('tide turn 5:48')
  })
  it('a marker without words says its time, through the clock formatter', () => {
    const h = renderToStaticMarkup(<TideCurve variant="page" {...base} marks={[{ at: new Date(LOW), kind: 'low' }]} />)
    expect(h).toContain('>5:48p<')
  })
  it('scrubbing is only wired when asked for, and draws the finger’s line', () => {
    expect(renderToStaticMarkup(<TideCurve variant="page" {...base} />)).not.toContain('data-sideways')
    const h = renderToStaticMarkup(<TideCurve variant="page" {...base} onScrub={() => {}} scrubAt={NOW} />)
    expect(h).toContain('data-sideways')
    expect(h).toContain('data-scrub')
  })
  it('without a curve it says so, and draws no line', () => {
    const h = renderToStaticMarkup(<TideCurve variant="page" {...base} curve={[]} />)
    expect(h).toContain('does not reach')
    expect(h).not.toContain('tcurve__line')
  })
})

describe('SIMPLE-8, 3.2: one tide look, a thin line over a faint fade', () => {
  it('the chart and the page fill the area with the fade (15% to nothing), small turn dots; the strip has no area', () => {
    for (const variant of ['chart', 'page'] as const) {
      const h = renderToStaticMarkup(<TideCurve variant={variant} {...base} marks={[{ at: new Date(LOW), kind: 'low' }]} />)
      const id = /<linearGradient id="([^"]+)"/.exec(h)?.[1]
      expect(id).toBeTruthy()
      expect(h).toContain(`class="tcurve__area" d="`)
      expect(h).toContain(`fill="url(#${id})"`)
      expect(h).toMatch(/stop-opacity="0.15"/)
      expect(h).toMatch(/stop-opacity="0"/)
      expect(h).toMatch(/<circle cx="[^"]+" cy="[^"]+" r="3.5"/)
    }
    expect(renderToStaticMarkup(<TideCurve variant="strip" {...base} />)).not.toContain('linearGradient')
  })
  it('the home Tide tile draws the same fade', async () => {
    const { TidePic } = await import('./HomePics.tsx')
    const h = renderToStaticMarkup(<TidePic curve={[{ x: 0, feet: 1 }, { x: 0.5, feet: 3 }, { x: 1, feet: 1 }]} now={null} turns={[]} />)
    const id = /<linearGradient id="([^"]+)"/.exec(h)?.[1]
    expect(h).toContain(`class="hpic__tidearea" fill="url(#${id})"`)
  })
})

/*
 * SIMPLE-8b, 1.12 (10 Dec 8:47 AM): the Tide page's "clean surf 8a–12p" sat on
 * the high's "7:57a · 3.7 ft" and on the scale's "4". On the page the band's
 * words are inside the band, at its foot, on two lines, below every high's
 * words; the Fish chart keeps them above its band.
 */
describe('SIMPLE-8b, 1.12: the Tide page band words sit inside the band, below the turns', () => {
  const HIGH = LOW - STEP
  const band = { from: new Date(HIGH + 3 * 60_000), to: new Date(HIGH + 4 * 3_600_000), label: 'clean surf 8a–12p' }
  const marks = [{ at: new Date(HIGH), kind: 'high' as const, label: '7:57a · 3.7 ft' }, { at: new Date(LOW), kind: 'low' as const, label: '2:09p · 0.8 ft' }]
  const page = renderToStaticMarkup(<TideCurve variant="page" {...base} from={new Date(HIGH - 2 * 3_600_000)} marks={marks} band={band} scale />)
  const words = [...page.matchAll(/<text class="tcurve__bandt tcurve__bandt--in" x="([^"]+)" y="([^"]+)"[^>]*>([^<]+)</g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), text: m[3] }))
  const bandRect = /<rect class="tcurve__band" x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/.exec(page)!.slice(1).map(Number)
  const highWords = /data-tide-mark="high"><circle cx="([^"]+)" cy="([^"]+)"[^>]*><\/circle><text x="([^"]+)" y="([^"]+)"/.exec(page)!.slice(1).map(Number)
  it('two lines, the kind then the times', () => {
    expect(words.map((w) => w.text)).toEqual(['clean surf', '8a–12p'])
  })
  it('inside the band: below its top, above its foot, centred on it', () => {
    const [x, y, w, h] = bandRect
    for (const t of words) {
      expect(t.y).toBeGreaterThan(y + 12)
      expect(t.y).toBeLessThanOrEqual(y + h)
      expect(t.x).toBeGreaterThanOrEqual(x)
      expect(t.x).toBeLessThanOrEqual(x + w)
    }
  })
  it('below the high\'s words, with a line between', () => {
    for (const t of words) expect(t.y - highWords[3]).toBeGreaterThan(14)
  })
  it('the Fish chart keeps its words above the band, one line', () => {
    const chart = renderToStaticMarkup(<TideCurve variant="chart" {...base} band={{ from: new Date(LOW - 30 * 60_000), to: new Date(LOW + 90 * 60_000), label: 'major 5:10–7:10' }} />)
    expect(chart).toMatch(/<text class="tcurve__bandt" x="[^"]+" y="28"[^>]*>major 5:10–7:10</)
  })
})
