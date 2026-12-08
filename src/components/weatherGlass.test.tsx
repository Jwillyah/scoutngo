import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { WEATHER_GLASS } from '../config/flags.ts'
import { weatherDoor } from '../lib/weatherDoor.ts'
import { GLASS_TILE_OPENS, GLASS_TILES } from '../core/weatherGlass.ts'

/*
 * SIMPLE-7, W1: THE WEATHER PAGE IS SKY GLASS. Static markup (no forecast
 * has answered: every number is a dash, and the words say the forecast did
 * not say). The Weather tile's door from any persona's home lands on this
 * page; the fog door and an hour of the strip still land on the one page
 * behind the flag; no tile opens the planner; no ad or upsell anywhere.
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
const { WeatherPage } = await import('./WeatherPage.tsx')

/* tests/noUpsell.test.ts's own rule. */
const UPSELL = /\b(?:upgrade|unlock|premium)|\bads?\b/i
const NOW = new Date(Date.UTC(2026, 11, 7, 17, 5))
const UNITS = { temperature: 'F', wind: 'mph', distance: 'ft', clock: 12 } as never
const page = (o: { focus?: 'fog' | null; at?: number | null; layout?: 'page' | 'home' } = {}) =>
  renderToStaticMarkup(<WeatherPage venue={{ lat: 36.85, lon: -75.98 }} placeName="Virginia Beach" timeZone="America/New_York" units={UNITS} now={NOW} onBack={() => {}} onRadar={() => {}} {...o} />)

describe('the Weather page is Sky Glass (W1)', () => {
  it('the flag is on', () => {
    expect(WEATHER_GLASS).toBe(true)
  })
  it('the Weather tile from any persona (the door "home-tile", and the menu) lands on it', () => {
    for (const door of ['home-tile', 'menu', 'event'] as const) {
      const l = weatherDoor(door)
      const h = page({ at: l.at, focus: l.focus })
      expect(h, door).toContain('data-sky-glass=')
      expect(h, door).toContain('class="dpage ppage wpage wpage--one wglass')
    }
  })
  it('in the mockup’s order: the spot, the temperature, the summary and 48 hours, the 7 days, the radar, the tiles, the promise', () => {
    const h = page()
    const at = (n: string) => {
      const i = h.indexOf(n)
      expect(i, n).toBeGreaterThanOrEqual(0)
      return i
    }
    const order = [at('data-spot-name'), at('wglass__temp'), at('data-condition'), at('data-summary'), at('wpage__hours--48'), at('wpage__note'), at('rstrip'), at('wglass__tiles'), at('No ads. No account. Your spots stay on your phone.')]
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(h.match(/class="hstrip__step wglass__hour"/g)?.length).toBe(48)
    expect([...h.matchAll(/wtile wglass__tile wtile--([a-z]+)/g)].map((m) => m[1])).toEqual([...GLASS_TILES])
    expect(h).toContain('How we got this')
  })
  it('nothing known yet: dashes and "the forecast did not say", never a zero', () => {
    const h = page()
    expect(h).toContain('the forecast did not say')
    expect(h).toContain('H:— L:—')
    expect(h).not.toMatch(/>0°</)
    expect(h).not.toMatch(/>0%</)
  })
  it('no ad or upsell in any word (H1.4); the promise is the only "ads"', () => {
    for (const layout of ['page', 'home'] as const) {
      const text = page({ layout }).replace(/<[^>]+>/g, ' ').replace(/\bno ads\b/gi, '')
      expect(text.match(UPSELL), layout).toBeNull()
    }
  })
  it('every tile opens its own page, never the planner', () => {
    expect(Object.keys(GLASS_TILE_OPENS)).toEqual([...GLASS_TILES])
    for (const to of Object.values(GLASS_TILE_OPENS)) expect(['wind', 'sky', 'sky-night', 'radar', 'details']).toContain(to)
    const h = page()
    expect([...h.matchAll(/data-tile-open="([a-z-]+)"/g)].map((m) => m[1])).toEqual(GLASS_TILES.map((k) => GLASS_TILE_OPENS[k]))
    expect(h).not.toMatch(/planner|Plan a shoot/i)
  })
  it('the fog door and an hour of the strip still open the one page behind the flag (its fog window, that hour)', () => {
    expect(page({ focus: 'fog' })).toContain('data-focus="fog"')
    expect(page({ focus: 'fog' })).not.toContain('data-sky-glass=')
    const later = Math.floor(NOW.getTime() / 3_600_000) * 3_600_000 + 3 * 3_600_000
    expect(page({ at: later })).toContain(`data-weather-at="${later}"`)
  })
  it('the home layout: no page shell, no spot name of its own (the home’s header has it)', () => {
    const h = page({ layout: 'home' })
    expect(h).toContain('data-weather-home')
    expect(h).not.toContain('ppage')
    expect(h).not.toContain('data-spot-name')
  })
})
