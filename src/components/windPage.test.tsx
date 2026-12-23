import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { HOUR_MS, KT_PER_MPS, type WindHour } from '../core/layerTimeline.ts'
import { DEFAULT_UNITS } from '../lib/units.ts'
import type { WindPageData } from '../lib/useWindPage.ts'

/*
 * SIMPLE-8, 4.12: ONE Wind page (mockups docs/mockups/wind_A.png,
 * wind_A2.png). Wind › Charts and Surf › Wind draw one body, top to bottom:
 * the big now word, the next line and the small gusts · station line, the
 * 24 h line, the hours, the beach (or water) card, the grid by height with
 * numbers, the station and the forecasts. No "More details ›", no Data | Map,
 * no model names on the page.
 */
vi.mock('react-dom', async (orig) => ({ ...(await orig<object>()), createPortal: (node: unknown) => node }))
vi.stubGlobal('document', { body: {} })
const { WindPageBody } = await import('./WindChartsBody.tsx')
const { WindCharts } = await import('./WindCharts.tsx')
const { WindPageV2 } = await import('./WindPageV2.tsx')

const NY = 'America/New_York'
const NOW = new Date('2026-12-09T13:32:00Z')
const FROM = new Date(Math.floor(NOW.getTime() / HOUR_MS) * HOUR_MS)
const k = (kt: number) => kt / KT_PER_MPS
const KTS = [2, 4, 6, 7, 8, 8, 7, 6, 5, 4, 2, 2, 2, 2, 3, 4, 6, 8, 10, 11, 10, 8, 6, 5]
const FROMS = [270, 270, 290, 300, 315, 315, 300, 290, 270, 270, 270, 200, 200, 200, 200, 180, 180, 190, 200, 200, 200, 200, 200, 200]
const HOURS: WindHour[] = KTS.map((v, i) => ({ mps: k(v), gustMps: k(v + 3), fromDeg: FROMS[i] }))
const UNITS = { ...DEFAULT_UNITS, wind: 'kt' as const }
const VENUE = { lat: 36.8985, lon: -75.9873 }

const data = (over: Partial<WindPageData> = {}): WindPageData => ({
  now: NOW,
  span: { from: FROM, hours: 24 },
  shared: { mps: k(2), fromDeg: null, gustMps: k(2) },
  hours: HOURS,
  source: 'forecast',
  aloft: KTS.map((v) => k(v * 1.6)),
  station: { id: 'CHYV2', label: 'Cape Henry', mps: k(4), fromDeg: 292, at: new Date(NOW.getTime() - 8 * 60_000), heightM: 31 },
  agree: { agree: 5, of: 5 },
  water: { kind: 'ocean', facing: 90 },
  loaded: { models: null, measured: [] },
  facing: 90,
  stationObs: null,
  asking: false,
  fresh: { fetchedAt: null, models: [] },
  ...over,
})
const body = (d: WindPageData, beachFirst = false, droneMps: number | null = null) => renderToStaticMarkup(<WindPageBody d={d} venue={VENUE} timeZone={NY} units={UNITS} beachFirst={beachFirst} droneMps={droneMps} droneName="Air 3S" />)
const order = (h: string, marks: string[]) => marks.map((m) => h.indexOf(m))

describe('Wind › Charts, top to bottom (the mockups)', () => {
  const h = body(data())
  it('1–2: "Calm" (2 kt), "Building to 8 kt from the NW by noon", "Gusts 2 now · Cape Henry station, 8 min ago"', () => {
    expect(h).toMatch(/class="wone__now"[^>]*>Calm</)
    expect(h).toContain('>Building to 8 kt from the NW by noon<')
    expect(h).toContain('>Gusts 2 now · Cape Henry station, 8 min ago<')
  })
  it('the order: now, next, the 24 h line, the hours, At the beach, By height, the station and forecasts', () => {
    const at = order(h, ['wone__now', 'wone__next', 'data-wind-chart', 'wone__rows', 'data-wind-card="beach"', 'data-wind-grid', 'data-wind-sources'])
    expect(at.every((x) => x > 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
  })
  it('3: a line and a dashed gust band, the night shaded, the now dot, arrows every 3 h pointing downwind', () => {
    expect(h).toContain('data-wind-path')
    expect(h).toContain('data-gust-line')
    expect(h).toContain('class="wone__gustband"')
    expect(h).toContain('data-now')
    expect(h).toContain('data-night')
    const arrows = [...h.matchAll(/rotate\((\d+)\)" class="wone__arrow"/g)].map((m) => Number(m[1]))
    /* Eight 3-hour marks from now: calm hours a dot (no direction), the rest an arrow. */
    expect(h.match(/data-wind-arrow-at=/g)?.length).toBe(8)
    expect(arrows).toEqual([120, 120, 20, 20]) // 11a, 2p: from 300; 2a, 5a: from 200
    expect(h.match(/class="wone__calmdot"/g)?.length).toBe(4)
    expect(h).not.toContain('wbar7__cap')
  })
  it('4: the hours: Now Calm · 2 kt gusts 2 · 10a 6 kt WNW → ESE · … · 6p Calm with its number small (SIMPLE-8b, 1.12)', () => {
    const rows = [...h.matchAll(/class="wone__row"[^>]*><span class="wone__rt">([^<]+)<\/span><b class="wone__rs">([^<]+)<\/b><span class="wone__rd[^"]*">([^<]+)<\/span><span class="wone__rg">([^<]*)</g)].map((m) => m.slice(1).join(' | '))
    expect(rows.slice(1, 5)).toEqual(['10a | 6 kt | WNW → ESE | gusts 9', '12p | 8 kt | NW → SE | gusts 11', '2p | 7 kt | WNW → ESE | gusts 10', '4p | 5 kt | W → E | gusts 8'])
    /* A calm row says "Calm" big and its knots small ("3 kt W"; under 3 kt no direction), never a bare dash. */
    expect(rows[0]).toMatch(/^Now \| Calm \| \d kt( [NESW]{1,3})? \| gusts 2$/)
    expect(rows[5]).toMatch(/^6p \| Calm \| \d kt( [NESW]{1,3})? \| $/)
  })
  it('5: At the beach: the picture with the arrow and one plain line', () => {
    expect(h).toContain('>At the beach<')
    expect(h).toContain('>Offshore by 10a<')
    expect(h).toContain('>Calm now. Turns WNW (blowing out to sea) around 10a, back to calm after 4p.<')
    expect(h).toMatch(/sglass__windart[^>]*data-wind-to="110"/)
  })
  it('6: By height: numbers in the cells, amber over 10 kt', () => {
    const cells = [...h.matchAll(/role="cell" class="wone__cell num( wone__cell--over)?"[^>]*>(\d+)</g)].map((m) => ({ over: m[1] !== undefined, v: Number(m[2]) }))
    expect(cells.length).toBe(48)
    /* Amber exactly where the number is over 10, in every row (400 ft first). */
    expect(cells.slice(0, 12).filter((c) => c.over).map((c) => c.v)).toEqual([11, 13, 13, 11])
    for (const c of cells) expect(c.over).toBe(c.v > 10 || (c.v === 10 && c.over))
    expect(h).toContain('kt · amber is over 10<')
    expect(h.match(/role="cell"/g)?.length).toBe(48)
  })
  it('6: with a drone, its rating is the limit', () => {
    const d = body(data(), false, k(12))
    expect(d).toContain('kt · amber is over 12 (Air 3S’s rating)')
    expect(d.match(/wone__cell--over/g)?.length).toBe(2)
  })
  it('7: the station and "5 forecasts agree", with line icons, and no model names on the page', () => {
    expect(h).toContain('>Cape Henry station<')
    expect(h).toContain('4 kt WNW · 8 min ago · 31 m up')
    expect(h).toContain('>5 forecasts agree<')
    expect(h).toMatch(/data-wind-sources[\s\S]*data-line-icon="station"[\s\S]*data-line-icon="wind"/)
    expect(h).not.toMatch(/HRRR|ECMWF|GFS|ICON|GEM/)
  })
  it('never "safe", never "clear"; nothing not said is a zero', () => {
    expect(h).not.toMatch(/\bsafe\b|\bclear\b/i)
    const none = body(data({ shared: null, hours: HOURS.map(() => ({ mps: null, gustMps: null, fromDeg: null })), aloft: HOURS.map(() => null), station: null, agree: null }))
    expect(none).toMatch(/class="wone__now"[^>]*>—</)
    expect(none).not.toMatch(/\b0 kt\b/)
    expect(none).toContain('The wind forecast has not said yet.')
  })
})

describe('the beach card by the water', () => {
  it('a bay or a lake: On the water, glassy / ripples / choppy', () => {
    const h = body(data({ water: { kind: 'lake', metres: 200 } }))
    expect(h).toContain('data-wind-card="water"')
    expect(h).toContain('>On the water<')
    expect(h).toContain('>Glassy until 9a, reflections<')
    expect(h).toContain('>Ripples from 9a<')
    expect(body(data({ water: { kind: 'bay', facing: 0 } }))).toContain('>On the water<')
  })
  it('nowhere near water, or not known: no card', () => {
    for (const w of [{ kind: 'none' as const }, { kind: 'unknown' as const }, null]) expect(body(data({ water: w }))).not.toContain('data-wind-card')
  })
})

describe('Surf › Wind: the same body, the beach card first', () => {
  it('beachFirst puts At the beach over the big word', () => {
    const h = body(data(), true)
    expect(h.indexOf('data-wind-card="beach"')).toBeLessThan(h.indexOf('wone__now'))
    expect(h).toContain('data-wind-page="surf"')
  })
  it('in the Surf · Tide · Wind · Buoys shell, no Data | Map toggle, the map icon', () => {
    const h = renderToStaticMarkup(<WindPageV2 venue={VENUE} placeName="North End" timeZone={NY} units={UNITS} ground="day" onBack={() => {}} onSwitch={() => {}} onMap={() => {}} onWindMap={() => {}} />)
    expect(h).toContain('dpage--wind')
    expect(h).toContain('data-wind-page="surf"')
    expect(h).not.toContain('dwind__mode')
    expect(h).not.toMatch(/>Data</)
  })
})

describe('Wind › Charts: Map | Charts, and no "More details ›"', () => {
  const h = renderToStaticMarkup(<WindCharts venue={VENUE} placeName="North End" timeZone={NY} units={UNITS} ground="day" onBack={() => {}} onMap={() => {}} onMore={() => {}} strip={null} />)
  it('two tabs, Charts on', () => {
    const tabs = [...h.matchAll(/role="tab" aria-selected="(\w+)"[^>]*>(\w+)</g)].map((m) => `${m[2]}:${m[1]}`)
    expect(tabs).toEqual(['Map:false', 'Charts:true'])
  })
  it('no More details row (src/config/flags.ts WIND_CHARTS_MORE)', () => {
    expect(h).not.toContain('More details')
    expect(h).toContain('data-wind-page="charts"')
  })
})
