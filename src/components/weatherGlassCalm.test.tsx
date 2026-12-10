import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

/*
 * SIMPLE-8, 3.4 on the 3.1 Wind tile: a calm wind (no direction) is "Calm"
 * in the Direction row, the word the map's readout, the home and the Wind
 * page say; never the lower-case "calm".
 */
vi.mock('react-dom', async (orig) => ({ ...(await orig<object>()), createPortal: (node: unknown) => node }))
vi.stubGlobal('document', { body: {} })
vi.mock('../lib/useFogRain.ts', () => ({ useFogRain: () => ({ fog: null, fogAt: () => null, fogHigh: () => null, rain: null, rainLine: null, settled: true }) }))
vi.mock('../lib/blendData.ts', () => ({ useBlend: () => ({ state: null, reason: null }) }))
vi.mock('../lib/stormData.ts', () => ({ useNowcast: () => null }))
vi.mock('../lib/useStationObs.ts', () => ({ useStationObs: () => null }))
vi.mock('../lib/useLiveSky.ts', () => ({ useLiveSky: () => null }))
vi.mock('./RadarStrip.tsx', () => ({ RadarStrip: () => <div className="rstrip" /> }))
vi.mock('./MarineLine.tsx', () => ({ MarineLine: () => null }))
vi.mock('../lib/windNow.ts', async (orig) => ({ ...(await orig<object>()), windAt: () => ({ mps: 0.5, gustMps: null, fromDeg: null }) }))
const { WeatherPage } = await import('./WeatherPage.tsx')

const NOW = new Date(Date.UTC(2026, 11, 7, 17, 5))
const UNITS = { temperature: 'F', wind: 'mph', distance: 'ft', clock: 12 } as never

describe('the Wind tile with a calm wind', () => {
  it('the Direction row says "Calm"', () => {
    const h = renderToStaticMarkup(<WeatherPage venue={{ lat: 36.85, lon: -75.98 }} placeName="Virginia Beach" timeZone="America/New_York" units={UNITS} now={NOW} onBack={() => {}} onRadar={() => {}} />)
    const row = /<span>Direction<\/span><b class="num">([^<]*)<\/b>/.exec(h)?.[1]
    expect(row).toBe('Calm')
  })
})
