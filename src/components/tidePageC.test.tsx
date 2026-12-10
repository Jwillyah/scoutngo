import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { describe, expect, it } from 'vitest'
import { TIDE_PAGE_ROWS } from '../config/flags.ts'
import { curveFromExtremes, type TideExtreme } from '../core/tide.ts'
import { tideCurveModel } from '../core/tideCurve.ts'
import { dayMoment, goodWindows } from '../core/tideDay.ts'
import { tideHeight } from '../core/tideWindow.ts'
import { DayCard, GoodWindowsCard, TurnsList } from './TideDayParts.tsx'
import { TideCurve } from './TideCurve.tsx'
import TIDE_SRC from './TidePageV2.tsx?raw'
import PARTS_SRC from './TideDayParts.tsx?raw'

/*
 * SIMPLE-8, 4.10: the Tide page C as drawn. Cape Henry's 9 Dec table (NOAA's
 * prediction; tests/tideDay.test.ts has the words), drawn by the page's
 * parts: the windows card, the high/low list, a day's card on the 7-day page.
 */
const NY = 'America/New_York'
const VB = { lat: 36.85, lon: -75.98 }
const est = (d: number, h: number, m: number) => new Date(Date.UTC(2026, 11, d, h + 5, m))
const T: TideExtreme[] = [
  { at: est(9, 1, 26), feet: 0.17, kind: 'low' },
  { at: est(9, 7, 51), feet: 3.55, kind: 'high' },
  { at: est(9, 14, 22), feet: 0.18, kind: 'low' },
  { at: est(9, 20, 8), feet: 2.59, kind: 'high' },
  { at: est(10, 2, 0), feet: 0.2, kind: 'low' },
]
const CURVE = curveFromExtremes(T)
const NOW = est(9, 8, 19)
const html = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(el)
/* Any pictograph or emoji: the page draws line icons, never these (4.10). */
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}]/u

describe('Tide page C, drawn', () => {
  const windows = goodWindows({ date: '2026-12-09', now: NOW, extremes: T, levelAt: () => 1.6, surf: [{ from: est(9, 7, 0), to: est(9, 12, 0) }], lat: VB.lat, lon: VB.lon, timeZone: NY, height: (f) => tideHeight(f, 'ft') })

  it('Good windows: three rows, each a line icon in its chip, the time beside the title', () => {
    const h = html(createElement(GoodWindowsCard, { windows, timeZone: NY, title: 'Good windows today' }))
    expect(h).toContain('Good windows today')
    expect(h.match(/data-tide-window=/g)).toHaveLength(3)
    expect(h.match(/class="tday__chip"/g)).toHaveLength(3)
    expect(h).toContain('data-line-icon="wave"')
    expect(h).toContain('data-line-icon="aperture"')
    expect(h).toContain('data-line-icon="sunset"')
    expect(h).toContain('Surf · <span class="num">7a–12p</span>')
    expect(h).toContain('Low-tide reflections · <span class="num">1:37–3:07p</span>')
    expect(h).not.toMatch(EMOJI)
  })
  it('no window applies: no card at all', () => {
    expect(html(createElement(GoodWindowsCard, { windows: [], timeZone: NY, title: 'Good windows today' }))).toBe('')
  })
  it('the high/low list: arrow chips, Low/High, the time, the height', () => {
    const h = html(createElement(TurnsList, { turns: T.slice(2, 5), timeZone: NY, height: (f: number) => tideHeight(f, 'ft') }))
    expect(h.match(/data-tide-turn=/g)).toHaveLength(3)
    expect(h).toContain('data-line-icon="low"')
    expect(h).toContain('data-line-icon="high"')
    expect(h).toMatch(/Low<\/span><b class="tday__time num">2:22 PM<\/b><span class="tday__feet num">0\.2 ft<\/span>/)
    expect(h).toMatch(/High<\/span><b class="tday__time num">8:08 PM<\/b>/)
    expect(h).not.toMatch(EMOJI)
  })
  it('a day’s card: the day, its daytime turns top right, the mini curve with night, the daylight low in gold, today’s now line, its moment', () => {
    const moment = dayMoment({ date: '2026-12-09', extremes: T, mirrorLow: null, lat: VB.lat, lon: VB.lon, timeZone: NY })
    const h = html(createElement(DayCard, { date: '2026-12-09', dayWord: 'Today', dateWord: 'Wed 9', extremes: T, curve: CURVE, from: est(9, 0, 0), to: est(10, 0, 0), now: NOW, moment, lat: VB.lat, lon: VB.lon, timeZone: NY, onOpen: () => {} }))
    expect(h).toContain('7:51a 3.5 · 2:22p 0.2')
    expect(h.match(/data-daylight-low/g)).toHaveLength(1)
    expect(h).toContain('class="tday__night"')
    expect(h).toContain('data-now')
    expect(h).toContain('data-tide-moment="daylight-low"')
    expect(h).toContain('Low <span class="num">2:22p</span> in full light')
    expect(h).not.toMatch(EMOJI)
  })
  it('the chart: a foot scale and the sunrise and sunset ticks, when asked', () => {
    const suns = [
      { kind: 'sunrise' as const, at: est(9, 7, 6) },
      { kind: 'sunset' as const, at: est(9, 16, 47) },
    ]
    const h = html(createElement(TideCurve, { variant: 'page', curve: CURVE, from: est(9, 2, 19), to: est(10, 2, 0), timeZone: NY, now: NOW, scale: true, suns }))
    expect(h).toContain('data-tide-scale="0"')
    expect(h).toContain('>0 ft</text>')
    expect(h).toContain('data-tide-sun="sunrise"')
    expect(h).toContain('data-tide-sun="sunset"')
    const m = tideCurveModel({ curve: CURVE, from: est(9, 2, 19), to: est(10, 2, 0), timeZone: NY, width: 330, height: 170, padTop: 26, padBottom: 30, axisRoom: 18, suns })
    expect(m?.feet.map((f) => f.feet)).toEqual([0, 1, 2, 3, 4])
    expect(m?.suns).toHaveLength(2)
  })
  it('the page: Range and Station rows off behind the flag, the station on the source line, Next 7 days, no emoji in the source', () => {
    expect(TIDE_PAGE_ROWS).toBe(false)
    expect(TIDE_SRC).toContain('rows={TIDE_PAGE_ROWS ? model.rows : []}')
    expect(TIDE_SRC).toMatch(/NOAA \{station\} · predicted, not measured/)
    expect(TIDE_SRC).toContain('Next 7 days')
    expect(TIDE_SRC + PARTS_SRC).not.toMatch(EMOJI)
  })
})
