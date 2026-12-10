import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { parseMetarSky } from '../core/metar.ts'

/*
 * SIMPLE-8 item 3: ONE SKY WORD ON THE WEATHER PAGE. 8 Dec 7:59 AM near
 * Norfolk the header said "Few clouds" and the Cloud tile "Clear". With
 * KORF's 7:51 report (CLR) 8 minutes old, the glass page's header, the old
 * page's header and its Cloud tile all say the one word from that report,
 * with an hour of the home's strip opened or not.
 */
vi.mock('react-dom', async (orig) => ({ ...(await orig<object>()), createPortal: (node: unknown) => node }))
vi.stubGlobal('document', { body: {} })
const NOW = new Date('2026-12-08T12:59:00Z')
const KORF = parseMetarSky('METAR KORF 081251Z 03011KT 10SM CLR 08/01 A3026 RMK AO2 SLP247 T00780006')
vi.mock('../lib/useFogRain.ts', () => ({ useFogRain: () => ({ fog: null, fogAt: () => null, fogHigh: () => null, rain: null, rainLine: null, settled: true }) }))
vi.mock('../lib/blendData.ts', () => ({ useBlend: () => ({ state: null, reason: null }) }))
vi.mock('../lib/stormData.ts', () => ({ useNowcast: () => null }))
vi.mock('../lib/useStationObs.ts', () => ({ useStationObs: () => ({ sky: KORF, skyAt: new Date('2026-12-08T12:51:00Z'), skyId: 'KORF', visMi: 10, at: new Date('2026-12-08T12:51:00Z'), mps: 5.7, gustMps: null, fromDeg: 30 }) }))
vi.mock('../lib/useLiveSky.ts', () => ({ useLiveSky: () => null }))
vi.mock('./RadarStrip.tsx', () => ({ RadarStrip: () => <div className="rstrip" /> }))
vi.mock('./MarineLine.tsx', () => ({ MarineLine: () => null }))
const { WeatherPage, WeatherPageOld } = await import('./WeatherPage.tsx')

const UNITS = { temperature: 'F', wind: 'kt', distance: 'ft', clock: 12 } as never
const props = { venue: { lat: 36.89, lon: -76.2 }, placeName: 'Norfolk', timeZone: 'America/New_York', units: UNITS, now: NOW, onBack: () => {}, onRadar: () => {} }
const TEN_AM = Date.UTC(2026, 11, 8, 15)
const condOf = (h: string) => /data-condition[^>]*>([^<]*)</.exec(h)?.[1] ?? null

describe('the header and the Cloud tile: one word, from the station', () => {
  it('the glass page says KORF\'s word, at now and with 10 AM opened', () => {
    expect(condOf(renderToStaticMarkup(<WeatherPage {...props} />))).toBe('Clear')
    expect(condOf(renderToStaticMarkup(<WeatherPage {...props} at={TEN_AM} />))).toBe('Clear')
  })
  it('the old page (what four glass tiles open): its header and its Cloud tile say the same word', () => {
    const h = renderToStaticMarkup(<WeatherPageOld {...props} at={TEN_AM} />)
    expect(condOf(h)).toBe('Clear')
    const tile = /wtile--cloud"><span class="wtile__label">Cloud<\/span><span class="wtile__big num">([^<]*)<\/span><span class="wtile__line">([^<]*)</.exec(h)
    expect(tile?.[1]).toBe('Clear')
    expect(tile?.[2]).toBe('nothing below 12,000 ft · KORF station')
    expect(h).not.toMatch(/Back to now/i)
  })
})
