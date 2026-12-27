import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BarsPic } from './HomePics.tsx'
import { surfScale, surfTileMarks, surfTileSpan, surfTileWindowWords } from '../core/surfTileSpan.ts'
import { CHART_MIN_TOP_FT, chartTopFt } from '../core/surfRange.ts'
import { daylightAt, stretchWords } from '../lib/surfTapIn.ts'

/*
 * POLISH-3b 3 (25 Dec 11:40, "near Norfolk": the Home Surf tile's strip was
 * five equal green boxes, "now, 1p, 3p", no height and no best window). The
 * tile becomes a mini of the Surf page's "Next 24 h · height and quality":
 * the page's scale, bars by height and quality, a now line, and the best
 * window outlined with "Best 10a–dark".
 */
const HOUR = 3_600_000
const NORFOLK = { lat: 36.8508, lon: -76.2859 }
const TZ = 'America/New_York'
const NOW = new Date('2026-12-25T16:40:00Z') /* 11:40 AM */
/* The series as useSurfNow stamps it, mid-hour; a Fair morning 2.4 to 3.1 ft. */
const series = Array.from({ length: 30 }, (_, i) => ({ at: new Date(Date.parse('2026-12-25T05:30:00Z') + i * HOUR), ft: 2.4 + (i % 4) * 0.25, tone: 'q4' as const }))
const span = surfTileSpan(series, NOW, daylightAt(NORFOLK))
/* The window: clean from 10a until the light goes, hour edges (src/lib/surfTapIn.ts surfRuns). */
const lastLit = span[span.length - 1].at.getTime() + HOUR / 2
const best = { from: new Date('2026-12-25T15:00:00Z'), to: new Date(lastLit), peakFt: 3.1, dark: true }

describe('the Home Surf tile, a mini of the Surf page\'s 24 hours (POLISH-3b 3)', () => {
  it('the same daylight span the tile used: from this hour to dark', () => {
    expect(span[0].at.toISOString()).toBe('2026-12-25T16:30:00.000Z')
    expect(span.length).toBe(5)
  })

  it('the window\'s words in the app\'s range style: "Best 10a–dark", an en dash, never an em dash', () => {
    const words = surfTileWindowWords(stretchWords(best, NOW, TZ))
    expect(words).toBe('Best 10a–dark')
    expect(words).not.toContain(String.fromCharCode(0x2014))
  })

  it('the marks: now a quarter-hour into the first bar\'s 40 min, the window from the span\'s first edge (the old share started it half a bar late)', () => {
    const m = surfTileMarks(span, NOW, { from: best.from.getTime(), to: best.to.getTime() })
    /* 11:00 to 4:00 PM, five hours; now 11:40 is 40 min in. */
    expect(m.now).toBeCloseTo(40 / 300, 5)
    expect(m.window).toEqual({ from: 0, to: 1 })
    /* The old share: (t - first stamp) / span, so 11:30's stamp was the left edge. */
    const s0 = span[0].at.getTime()
    expect((NOW.getTime() - s0) / (span.length * HOUR)).toBeCloseTo(10 / 300, 5)
  })

  it('a window already over, or after the span, is not drawn; now off the span, no line', () => {
    expect(surfTileMarks(span, NOW, { from: Date.parse('2026-12-25T13:00:00Z'), to: Date.parse('2026-12-25T15:00:00Z') }).window).toBeNull()
    expect(surfTileMarks(span, NOW, { from: lastLit, to: lastLit + 2 * HOUR }).window).toBeNull()
    expect(surfTileMarks(span, new Date(span[0].at.getTime() - 3 * HOUR), null).now).toBeNull()
  })

  it('the scale is the Surf page\'s (chartTopFt, never under 3 ft), each bar its hour\'s height on it (bar height = surf height)', () => {
    const scale = surfScale(span.map((h) => h.ft), CHART_MIN_TOP_FT)
    expect(scale.top).toBe(chartTopFt(span.map((h) => h.ft)))
    const h = renderToStaticMarkup(<BarsPic values={span.map((x) => ({ v: x.ft, on: true, tone: x.tone }))} floor={CHART_MIN_TOP_FT} tone="surf" scale={scale} ticks={[]} />)
    const heights = [...h.matchAll(/<rect [^>]*height="([\d.]+)"[^>]*class="hpic__bar/g)].map((m) => Number(m[1]))
    expect(heights).toHaveLength(5)
    span.forEach((x, i) => expect(heights[i]).toBeCloseTo((x.ft / scale.top) * 40, 5))
  })

  it('draws the window outlined OVER the bars with its words above, and the now line', () => {
    const m = surfTileMarks(span, NOW, { from: best.from.getTime(), to: best.to.getTime() })
    const h = renderToStaticMarkup(
      <BarsPic values={span.map((x) => ({ v: x.ft, on: true, tone: x.tone }))} floor={CHART_MIN_TOP_FT} tone="surf" scale={surfScale(span.map((x) => x.ft), CHART_MIN_TOP_FT)} window={m.window === null ? null : { ...m.window, text: surfTileWindowWords(stretchWords(best, NOW, TZ)) }} now={m.now} ticks={[{ x: 0, text: 'now', tone: 'now' }]} />,
    )
    expect(h).toMatch(/data-window-words="true"[^>]*>Best 10a–dark</)
    expect(h.indexOf('data-window-words')).toBeLessThan(h.indexOf('class="hpic__draw"'))
    expect(h.lastIndexOf('class="hpic__bar')).toBeLessThan(h.indexOf('data-window="true"'))
    expect(h).toMatch(/<line [^>]*class="hpic__now" data-now="true"/)
  })

})
