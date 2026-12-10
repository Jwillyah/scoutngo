import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { describe, expect, it } from 'vitest'
import { TIDE_MORE_DETAILS } from '../config/flags.ts'
import { curveFromExtremes, type TideExtreme } from '../core/tide.ts'
import { nightSpans, tideCurveModel } from '../core/tideCurve.ts'
import { TideCurve } from './TideCurve.tsx'
import { mirrorWords, tidePageModel, WINDOW_AFTER_H, WINDOW_BEFORE_H } from '../lib/tidePage.ts'
import { DETAIL_TABS, detailSwitch, type DetailPage } from '../lib/detailTabs.ts'
import type { TideInfo } from '../lib/useTide.ts'
import type { TideSheetData } from '../lib/useTideSheet.ts'
import { DEFAULT_UNITS } from '../lib/units.ts'
import type { WaterState } from '../lib/waterTemp.ts'
import TIDE_SRC from './TidePageV2.tsx?raw'
import APP_SRC from '../App.tsx?raw'
import PLAN_SRC from './PlanMode.tsx?raw'
import TAPIN_SRC from './TapInPage.tsx?raw'
import SHELL_SRC from './PageShell.tsx?raw'

/*
 * SIMPLE-5 addendum 3, D3: "One Tide page (merge, don't add)". 8:44 PM, 5
 * Dec: the home's Tide tile showed "Low 2:31a" and Surf › Tide "Falling",
 * with different charts and a mirror morning "Sat" that read as tonight's.
 * One page now, from one tide; fixture times, not observations.
 */
const NY = 'America/New_York'
const NORFOLK = { lat: 36.85, lon: -76.29 }
const LOW = Date.UTC(2026, 11, 6, 7, 31) // Sun 6 Dec, 2:31 AM EST
const EXTREMES: TideExtreme[] = [
  { at: new Date(LOW - 12.4 * 3_600_000), feet: 0.3, kind: 'low' },
  { at: new Date(LOW - 6.2 * 3_600_000), feet: 2.6, kind: 'high' },
  { at: new Date(LOW), feet: 0.0, kind: 'low' },
  { at: new Date(LOW + 6.2 * 3_600_000), feet: 2.8, kind: 'high' },
  { at: new Date(LOW + 12.4 * 3_600_000), feet: 0.2, kind: 'low' },
  { at: new Date(LOW + 18.6 * 3_600_000), feet: 2.7, kind: 'high' },
]
const TIDE = { status: 'ok', station: { id: '8638610', name: 'Sewells Point', at: { lat: 36.95, lon: -76.33 }, state: 'VA' }, distanceKm: 11, distant: false, predictions: { extremes: EXTREMES, curve: curveFromExtremes(EXTREMES), curveSource: 'derived', provenance: { kind: 'live' } } } as Extract<TideInfo, { status: 'ok' }>
const READY = { value: null, savedAt: null, status: 'ready' } as const
const DATA: TideSheetData = { facing: READY, month: READY, wind: READY, marine: READY, seaM: READY, buoy: null, buoys: null, surf: false }
/* 8:44 PM the evening before: 5 h 47 min to the 2:31 AM low. */
const NOW = new Date(LOW - (5 * 60 + 47) * 60_000)
const model = (water: WaterState | null = null) => tidePageModel({ now: NOW, tide: TIDE, data: DATA, venue: NORFOLK, timeZone: NY, units: DEFAULT_UNITS, water })

describe('D3 · one Tide page', () => {
  it('the second page behind More details is flagged off', () => {
    expect(TIDE_MORE_DETAILS).toBe(false)
    expect(TIDE_SRC).toContain('{...(TIDE_MORE_DETAILS ? { onMore } : {})}')
  })

  /* E3 (addendum 4): every page has its map icon. With "More details" gone the one Tide page carries it (SIMPLE-7 gate, the weather map audit). */
  it('the one page passes the map button to every tap-in render, and TapInPage hands it to the shell', () => {
    const renders = TIDE_SRC.split('<TapInPage').slice(1)
    /* SIMPLE-8, 4.10: and a day from Next 7 days is a third. */
    expect(renders.length).toBe(3)
    for (const r of renders) expect(r.slice(0, 200)).toMatch(/onMap/)
    expect(TAPIN_SRC).toMatch(/<PageShell[^>]*onMap=\{onMap\}/)
    expect(SHELL_SRC).toMatch(/onMap === undefined \? null : <MapButton onMap=\{onMap\} \/>/)
  })
  it('the headline: which way and how high now, then the next turn with its height, time and countdown', () => {
    const m = model()
    expect(m.value).toMatch(/^Falling · \d+\.\d ft$/)
    expect(m.sub).toBe('Low 0.0 ft at 2:31 AM · in 5 h 47 min')
    /* The one-number audit's key: the same next turn the home's tile shares. */
    expect(m.shared).toEqual({ key: 'tide', value: 'low 2:31 am' })
  })

  it('one chart: 6 h back to 18 h ahead, so now is never at the edge', () => {
    expect([WINDOW_BEFORE_H, WINDOW_AFTER_H]).toEqual([6, 18])
    const { from, to } = model().window
    expect(NOW.getTime() - from.getTime()).toBe(6 * 3_600_000)
    expect(to.getTime() - NOW.getTime()).toBe(18 * 3_600_000)
  })

  it('every high and low in the window is marked with its time and height', () => {
    const marks = model().marks
    expect(marks.map((x) => x.kind)).toEqual(['high', 'low', 'high'])
    expect(marks[1].label).toBe('2:31a · 0.0 ft')
    expect(marks.every((x) => / · \d+\.\d ft$/.test(x.label))).toBe(true)
  })

  it('night is shaded and the axis has four ticks', () => {
    const m = model()
    expect(m.nights.length).toBeGreaterThan(0)
    const c = tideCurveModel({ curve: TIDE.predictions.curve, from: m.window.from, to: m.window.to, now: NOW, marks: m.marks, nights: m.nights, ticksInside: true, timeZone: NY, width: 330, height: 170, padTop: 26, padBottom: 30, axisRoom: 18 })
    expect(c?.ticks.length).toBe(4)
    expect(c?.nights.length).toBeGreaterThan(0)
    const html = renderToStaticMarkup(createElement(TideCurve, { variant: 'page', curve: TIDE.predictions.curve, from: m.window.from, to: m.window.to, timeZone: NY, now: NOW, marks: m.marks, nights: m.nights, ticksInside: true }))
    expect(html).toContain('data-tide-night')
    expect(html.match(/class="tcurve__tick"/g)?.length).toBe(4)
    expect(html.match(/data-tide-mark=/g)?.length).toBe(3)
  })

  it('a night span is dark: 8:44 PM in Norfolk in December is night, noon is not', () => {
    const spans = nightSpans(new Date(NOW.getTime() - 3_600_000), new Date(NOW.getTime() + 3_600_000), NORFOLK.lat, NORFOLK.lon)
    expect(spans).toHaveLength(1)
    const noon = new Date(Date.UTC(2026, 11, 6, 17, 0))
    expect(nightSpans(noon, new Date(noon.getTime() + 3_600_000), NORFOLK.lat, NORFOLK.lon)).toEqual([])
  })

  it('the rows: Next low · Next high · Range with the moon · Mirror morning · Station', () => {
    const r = model().rows
    expect(r.map((x) => x.label)).toEqual(['Next low', 'Next high', 'Range', 'Mirror morning', 'Station'])
    expect(r[0]).toMatchObject({ value: '2:31 AM', detail: '0.0 ft' })
    expect(r[2].detail).toMatch(/^moon \d+%/)
    /* SIMPLE-7b, item 4: the station says which water it is on (src/core/tideWater.ts). */
    expect(r[4]).toMatchObject({ value: 'Sewells Point', detail: 'NOAA · harbor' })
  })

  it('the mirror morning carries its full date, never a bare weekday', () => {
    const low = new Date(Date.UTC(2026, 11, 12, 11, 23)) // Sat 12 Dec, 6:23 AM EST
    const hours = Array.from({ length: 24 * 40 }, (_, i) => Date.UTC(2026, 11, 4) + i * 3_600_000)
    const data: TideSheetData = { ...DATA, month: { value: [{ at: low, feet: 0.1, kind: 'low' }], savedAt: null, status: 'ready' }, wind: { value: { times: hours, values: { wind_speed_10m: hours.map(() => 1.5), wind_direction_10m: hours.map(() => 270) } }, savedAt: null, status: 'ready' } }
    const row = tidePageModel({ now: NOW, tide: TIDE, data, venue: NORFOLK, timeZone: NY, units: DEFAULT_UNITS }).rows[3]
    /* SIMPLE-7b, item 4: one format everywhere, "Sat Dec 12 · low 6:23 AM": the row reads it with the date in bold. */
    expect(`${row.value} ${row.detail}`).toBe('Sat Dec 12 · low 6:23 AM')
    expect(mirrorWords({ date: '2026-12-12', low }, NY).words).toBe('Sat Dec 12 · low 6:23 AM')
  })

  it('water only when a station measured it: no row for the model or for nothing, never an empty dash', () => {
    const site = (kind: 'coops' | 'model') => ({ kind, id: kind === 'coops' ? '8638610' : 'open-meteo-marine', name: kind === 'coops' ? 'Sewells Point' : 'Open-Meteo model', at: NORFOLK, km: 11 })
    const ok = (kind: 'coops' | 'model'): WaterState => ({ status: 'ok', kept: false, reading: { site: site(kind), at: NOW, c: 10 } })
    expect(model(ok('coops')).rows.map((x) => x.label)).toContain('Water')
    expect(model(ok('coops')).rows.at(-1)).toMatchObject({ label: 'Water', detail: 'Sewells Point' })
    expect(model(ok('model')).rows.map((x) => x.label)).not.toContain('Water')
    expect(model({ status: 'none' }).rows.map((x) => x.label)).not.toContain('Water')
    expect(model({ status: 'loading' }).rows.map((x) => x.label)).not.toContain('Water')
  })

  it('never says safe, clear or legal', () => {
    const m = model()
    expect(JSON.stringify(m.rows) + m.sub + m.value).not.toMatch(/\b(safe|clear|legal)\b/i)
  })
})

describe('D3 · the "now" word never sits on a turn’s words', () => {
  it('a high 25 min before now, labelled with time and height: the now line stays, the word goes', () => {
    const high = new Date(NOW.getTime() - 25 * 60_000)
    const ex: TideExtreme[] = [
      { at: new Date(high.getTime() - 6.2 * 3_600_000), feet: 0.2, kind: 'low' },
      { at: high, feet: 3.4, kind: 'high' },
      { at: new Date(high.getTime() + 6.2 * 3_600_000), feet: 0.2, kind: 'low' },
      { at: new Date(high.getTime() + 12.4 * 3_600_000), feet: 3.4, kind: 'high' },
      { at: new Date(high.getTime() + 18.6 * 3_600_000), feet: 0.2, kind: 'low' },
    ]
    const tide = { ...TIDE, predictions: { ...TIDE.predictions, extremes: ex, curve: curveFromExtremes(ex) } } as typeof TIDE
    const m = tidePageModel({ now: NOW, tide, data: DATA, venue: NORFOLK, timeZone: NY, units: DEFAULT_UNITS })
    const html = renderToStaticMarkup(createElement(TideCurve, { variant: 'page', curve: tide.predictions.curve, from: m.window.from, to: m.window.to, timeZone: NY, now: NOW, marks: m.marks, nights: m.nights, ticksInside: true }))
    expect(html).toContain('class="tcurve__nowline"')
    expect(html).not.toContain('class="tcurve__nowt"')
  })
  it('at the low, with the highs six hours off, the word is there', () => {
    const at = new Date(LOW)
    const m = tidePageModel({ now: at, tide: TIDE, data: DATA, venue: NORFOLK, timeZone: NY, units: DEFAULT_UNITS })
    const html = renderToStaticMarkup(createElement(TideCurve, { variant: 'page', curve: TIDE.predictions.curve, from: m.window.from, to: m.window.to, timeZone: NY, now: at, marks: m.marks, nights: m.nights, ticksInside: true }))
    expect(html).toContain('class="tcurve__nowt"')
  })
})

/* SIMPLE-7b, item 4: two doors, one page. The phone check (8 Dec, 7:56) was before D3 landed; this holds it. */
describe('the home Tide tile and the Surf · Tide · Wind · Buoys tabs open the same page', () => {
  const APP = APP_SRC
  const PLAN = PLAN_SRC
  it('the tab: Tide from every page with the tabs is the planner page "tides"', () => {
    expect(DETAIL_TABS.map((t) => t.label)).toContain('Tide')
    for (const from of ['surf', 'tides', 'wind', 'buoys'] as DetailPage[]) {
      for (const old of [false, true]) expect(detailSwitch('tide', from, old)).toEqual({ kind: 'page', page: 'tides' })
    }
  })
  it('the home tile: "tide" opens the planner page "tides", through the same card request every page uses', () => {
    expect(APP).toMatch(/case 'tide':\s*setBriefOpen\(false\)\s*homeOpen\(t === 'tide' \? 'tides' : 'surf'\)/)
    expect(APP).toMatch(/case 'tides':\s*setPageFromHome\(true\)\s*onMenuPick\(t\)/)
    expect(PLAN).toMatch(/cardRequest\.kind === 'tides'[^\n]*\n\s*setPage\(cardRequest\.kind\)/)
  })
  it('the page "tides" is drawn by one component, once in the app', () => {
    const all = (APP + PLAN).match(/<TidePageV2\b/g) ?? []
    expect(all.length).toBe(1)
    expect(PLAN).toMatch(/page === 'tides' \? <TidePageV2 \{\.\.\.props\} \/>/)
  })
})
