import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { BRIEF_WIND_NAMES, parseHourly, type Hourly } from '../lib/tideSheetData.ts'
import { DEFAULT_UNITS } from '../lib/units.ts'

/*
 * SIMPLE-8d-0, 5 (8d-1, 6): NO STORM ON A CALM MORNING. 13 Dec 9:37 AM,
 * Sandbridge: the Surf tile "Storm surf · blown out" and the Sky tile
 * "— storm · no color call" on a 5 kt calm morning, from a Gale Warning and a
 * Small Craft Advisory in force for the marine zone that both started Mon
 * (tests/data/alerts-2026-12-13-anz656.json; tests/stormWords.test.ts). Drawn
 * here: the home on a calm morning (the forecast kept on 9 Dec, 6-10 kt,
 * tests/data/wind-2026-12-09-vb), the point's and the marine zone's alerts
 * shaped like that morning's (a Gale Warning and an advisory starting
 * tomorrow). No "storm" anywhere on the home. Then, as the check that this
 * test can see a storm, the same home with lightning 8 km off 10 min ago.
 */
vi.mock('react-dom', async (orig) => ({ ...(await orig<object>()), createPortal: (node: unknown) => node }))
vi.stubGlobal('document', { body: {} })

const FIX = import.meta.glob('/tests/data/wind-2026-12-09-vb/wind.json', { import: 'default', eager: true }) as Record<string, unknown>
const WX: Hourly = parseHourly(FIX['/tests/data/wind-2026-12-09-vb/wind.json'], BRIEF_WIND_NAMES) as Hourly
const VENUE = { lat: 36.72, lon: -75.93 }
const NOW = new Date('2026-12-09T14:37:00Z')
const NY = 'America/New_York'
const H = 3_600_000
const tomorrow = (h: number) => new Date(NOW.getTime() + h * H)
const gale = { event: 'Gale Warning', headline: 'Gale Warning issued', description: '', severity: 'Moderate', onset: tomorrow(24.4), ends: tomorrow(36.4), sender: 'NWS Wakefield VA', url: null }
const sca = { event: 'Small Craft Advisory', headline: 'Small Craft Advisory issued', description: '', severity: 'Minor', onset: tomorrow(18.4), ends: tomorrow(24.4), sender: 'NWS Wakefield VA', url: null }

const input: { strikes: unknown[] } = { strikes: [] }
vi.mock('../lib/useBriefWind.ts', () => ({ useBriefWind: () => WX }))
vi.mock('../lib/useBriefing.ts', async (orig) => {
  const o = await orig<typeof import('../lib/useBriefing.ts')>()
  return { ...o, satLatestFor: () => null, useBriefing: (...a: Parameters<typeof o.useBriefing>) => ({ ...o.useBriefing(...a), wx: WX, facing: 100, settled: { sky: true, sea: true, facing: true, tide: true } }) }
})
vi.mock('../lib/useFogRain.ts', () => ({ useFogRain: () => ({ fog: null, fogAt: () => null, fogHigh: () => null, rain: null, rainLine: null, settled: true }) }))
vi.mock('../lib/blendData.ts', () => ({ useBlend: () => ({ state: null, reason: null }) }))
vi.mock('../lib/stormData.ts', async (orig) => ({ ...(await orig<object>()), useNowcast: () => ({ radar: null, hrrr: null, strikes: input.strikes, alerts: [gale, sca], warnings: [], at: NOW }) }))
vi.mock('../lib/coastData.ts', async (orig) => ({ ...(await orig<object>()), useMarineAlerts: () => [{ ...gale, zone: 'ANZ656' }, { ...sca, zone: 'ANZ656' }] }))
vi.mock('../lib/useLiveSky.ts', () => ({ useLiveSky: () => null }))
const { TileHome } = await import('./TileHome.tsx')
const { clearHomeSnapshots } = await import('../lib/homeSnapshot.ts')

beforeAll(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
})
afterAll(() => {
  vi.useRealTimers()
  clearHomeSnapshots()
})

const UNITS = { ...DEFAULT_UNITS, wind: 'kt' as const }
const words = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
function home(): string {
  clearHomeSnapshots()
  return words(renderToStaticMarkup(<TileHome venue={VENUE} placeName="Sandbridge" timeZone={NY} units={UNITS} drone={null} now={NOW} persona="surf" onClose={() => {}} onOpenMap={() => {}} onMenu={() => {}} onSwitchSpot={() => {}} onPersona={() => {}} onOpen={() => {}} />))
}

describe('calm now, a warning and an advisory starting tomorrow: no storm on the home', () => {
  it('the forecast is calm for the next 3 h (a test on a windy hour would prove nothing)', () => {
    const kt = WX.times.flatMap((t, i) => (t >= NOW.getTime() - H && t <= NOW.getTime() + 3 * H ? [(WX.values.wind_speed_10m?.[i] ?? NaN) * 1.943844] : []))
    expect(kt.length).toBeGreaterThan(2)
    for (const k of kt) expect(k).toBeLessThan(15)
  })
  it('no "storm" anywhere: not the Surf badge, not the Sky tile, not the Fish tile', () => {
    input.strikes = []
    const h = home()
    expect(h).toContain('Sky')
    expect(h).not.toMatch(/storm/i)
    expect(h).not.toContain('no color call')
  })
  it('the check bites: lightning 8 km off 10 min ago is a storm, and the home says so', () => {
    input.strikes = [{ at: { lat: VENUE.lat + 0.072, lon: VENUE.lon }, frame: new Date(NOW.getTime() - 10 * 60_000) }]
    const h = home()
    expect(h).toMatch(/storm/i)
    input.strikes = []
  })
})
