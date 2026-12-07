import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { FogHour } from '../core/fogRisk.ts'
import { WEATHER_TWO_PAGES } from '../config/flags.ts'

/*
 * ADDENDUM 5, F5: ONE WEATHER PAGE. 6 Dec 2026 the fog line opened a tap-in
 * page ("Now · 18 h line") whose "More details ›" was a second page (the
 * tile grid). Rendered here with the flag off: one page, in the order the
 * addendum names (headline, hours, ONE chart, tiles, 7 days, radar), no
 * "More details", the foot in plain words, and the fog line's door landing on
 * the chart with its fog window shaded and named "Fog possible" (the model
 * alone: never "Fog now").
 */
vi.mock('react-dom', async (orig) => ({ ...(await orig<object>()), createPortal: (node: unknown) => node }))
vi.stubGlobal('document', { body: {} })
const H0 = Date.UTC(2026, 11, 6, 14)
const NOW = new Date(H0 + 17 * 60_000)
const fogAt = (t: Date): FogHour => {
  const k = Math.floor((t.getTime() - H0) / 3_600_000)
  return { at: t, level: k >= 1 && k <= 9 ? 'high' : 'low', kind: 'sea', reasons: [], visMi: null, coastal: true, observed: false }
}
vi.mock('../lib/useFogRain.ts', () => ({ useFogRain: () => ({ fog: { line: 'Fog possible 10 AM–7 PM', now: fogAt(NOW), windows: [] }, fogAt, fogHigh: () => null, rain: null, rainLine: null, settled: true }) }))
vi.mock('../lib/blendData.ts', () => ({ useBlend: () => ({ state: null, reason: null }) }))
vi.mock('../lib/stormData.ts', () => ({ useNowcast: () => null }))
vi.mock('../lib/useStationObs.ts', () => ({ useStationObs: () => null }))
vi.mock('../lib/useLiveSky.ts', () => ({ useLiveSky: () => null }))
vi.mock('./RadarStrip.tsx', () => ({ RadarStrip: () => <div className="rstrip" /> }))
vi.mock('./MarineLine.tsx', () => ({ MarineLine: () => null }))
const { WeatherPage } = await import('./WeatherPage.tsx')

const page = (o: { focus?: 'fog' | null; at?: number | null } = {}) =>
  renderToStaticMarkup(<WeatherPage venue={{ lat: 36.72, lon: -75.92 }} placeName="Sandbridge" timeZone="America/New_York" units={{ temperature: 'F', wind: 'kt', distance: 'ft' } as never} now={NOW} onBack={() => {}} onRadar={() => {}} {...o} />)

describe('one Weather page', () => {
  it('the two pages stay behind the flag, off', () => {
    expect(WEATHER_TWO_PAGES).toBe(false)
  })
  it('headline, hours, ONE chart, tiles, 7 days, radar; in that order; no second page behind it', () => {
    const h = page()
    const at = (needle: string) => h.indexOf(needle)
    const order = ['data-weather-head', 'wpage__hours', 'data-wdchart', 'class="wtiles"', 'Asking six forecast models', 'class="rstrip"']
    for (const n of order) expect(at(n), n).toBeGreaterThan(-1)
    expect(order.map(at)).toEqual([...order.map(at)].sort((a, b) => a - b))
    expect((h.match(/data-wdchart/g) ?? []).length).toBe(1)
    expect(h).not.toContain('More details')
    expect(h).not.toContain('tipage__more')
    expect(h).not.toContain('wchart__line')
    for (const k of ['wind', 'rain', 'uv', 'humidity', 'pressure', 'cloud']) expect(h).toContain(`wtile--${k}`)
    expect(h).toContain('Forecasts can be wrong · look first')
  })
  it('the fog: plain words in the headline, the window shaded on the chart as "Fog possible", never "Fog now"', () => {
    const h = page()
    expect(h).toContain('data-fog-rain="Fog possible 10 AM–7 PM"')
    expect(h).toContain('data-fog-band="possible"')
    expect(h).toContain('>Fog possible</text>')
    expect(h).not.toContain('Fog now')
  })
  it('the fog line\'s door lands on the chart', () => {
    expect(page({ focus: 'fog' })).toContain('data-focus="fog"')
    expect(page()).not.toContain('data-focus')
  })
  it('an hour of the home\'s strip: that hour in the headline, with Back to now', () => {
    const at = H0 + 4 * 3_600_000
    const h = page({ at })
    expect(h).toContain(`data-weather-at="${at}"`)
    expect(h).toContain('Back to now')
    expect(h).not.toContain('data-shared="temp"')
  })
})
