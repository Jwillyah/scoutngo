import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearHomeSnapshots } from '../lib/homeSnapshot.ts'
import { clearStationCache, parseStations, STATIONS_STORAGE_KEY } from '../lib/noaa.ts'
import { SAVED_FORECAST_KEY } from '../lib/savedForecast.ts'
import { TileHome } from './TileHome.tsx'

/*
 * SIMPLE-8, 1.1, drawn (Tue 8 Dec 3:42 PM, 1st Street Jetty: Tide "—"). The
 * first draw of the home at the jetty, before any answer has come: the month
 * this phone saved two days ago for the jetty's station is on the tile at
 * once. Before, the tile waited on the briefing's month alone (a skeleton,
 * then after 8 s a lone dash when it had not come).
 */
const JETTY = { lat: 36.8318, lon: -75.9678 }
const NOW = new Date('2026-12-08T20:42:00Z')
const UNITS = { wind: 'kt' as const, distance: 'ft' as const, clock: 12 as const, temperature: 'F' as const }
const home = () =>
  renderToStaticMarkup(<TileHome venue={JETTY} placeName="1st Street Jetty" timeZone="America/New_York" units={UNITS} drone={null} now={NOW} persona="surf" onClose={() => {}} onOpenMap={() => {}} onMenu={() => {}} onSwitchSpot={() => {}} onPersona={() => {}} onOpen={() => {}} />)
const tile = (h: string, k: string) => {
  const i = h.indexOf(`data-tile="${k}"`)
  expect(i).toBeGreaterThan(-1)
  const j = h.indexOf('data-tile=', i + 1)
  return h.slice(i, j === -1 ? undefined : j)
}
/* NOAA's stations round the jetty, as its list gives them (tests/data/tide-stations-curated.json). */
const STATIONS = parseStations({
  stations: [
    { id: '8639208', name: 'Rudee Inlet entrance', lat: 36.8317, lng: -75.9683, state: 'VA', type: 'S', reference_id: '8651370' },
    { id: '8639207', name: 'Rudee Inlet, interior channel', lat: 36.8283, lng: -75.9717, state: 'VA', type: 'R', reference_id: '' },
    { id: '8651370', name: 'Duck', lat: 36.1833, lng: -75.7467, state: 'NC', type: 'R', reference_id: '' },
  ],
})
/* A month of highs and lows in NOAA's hilo shape, the gate fixture's tide (scripts/gate/fixtures.mjs): 1.8 ft +/- 1.6 ft, 12.42 h. */
function month(fromMs: number): { predictions: { t: string; v: string; type: string }[] } {
  const period = 12.42 * 3_600_000
  const t0 = Date.UTC(2026, 9, 30, 3)
  const first = t0 + Math.ceil((fromMs - t0) / (period / 2)) * (period / 2)
  const out: { t: string; v: string; type: string }[] = []
  for (let t = first; t < fromMs + 31 * 86_400_000; t += period / 2) {
    const v = 1.8 + 1.6 * Math.cos((2 * Math.PI * (t - t0)) / period)
    out.push({ t: new Date(t).toISOString().slice(0, 16).replace('T', ' '), v: v.toFixed(3), type: v > 1.8 ? 'H' : 'L' })
  }
  return { predictions: out }
}
const words = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('the Tide tile at 1st Street Jetty', () => {
  let store: Record<string, string> = {}
  beforeEach(() => {
    store = {}
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v), removeItem: (k: string) => void delete store[k], key: (i: number) => Object.keys(store)[i] ?? null, get length() { return Object.keys(store).length }, clear: () => void (store = {}) })
    clearStationCache()
  })
  afterEach(() => {
    clearHomeSnapshots()
    clearStationCache()
    vi.unstubAllGlobals()
  })
  it('a month saved on this phone: the next turn and its curve on the first draw, no dash, no skeleton', () => {
    store[STATIONS_STORAGE_KEY] = JSON.stringify({ at: Date.now(), stations: STATIONS })
    store[SAVED_FORECAST_KEY] = JSON.stringify([{ key: 'tide-month|8639208|20261206', fetchedAt: '2026-12-06T12:00:00.000Z', payload: month(Date.UTC(2026, 11, 6)) }])
    const t = tile(home(), 'tide')
    expect(t).not.toContain('hskel')
    expect(words(t)).toMatch(/(High|Low) \d/)
    expect(words(t)).toMatch(/then (rising|falling)/)
    expect(t).toContain('data-tide-curve')
  })
  it('nothing saved and nothing answered yet: a skeleton (on its way), never a lone dash', () => {
    const t = tile(home(), 'tide')
    expect(words(t)).not.toMatch(/Tide\s*—/)
  })
})
