import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { clearHomeSnapshots, holdPart } from '../lib/homeSnapshot.ts'
import { TileHome } from './TileHome.tsx'

/*
 * Batch SIMPLE-7, S2.6, drawn: the Drone tile's chart with its y-scale (the
 * limit line only with a drone), and the Weather tile with this morning's
 * saved numbers where it said "The hours didn't load", "— · H— L—" and grey
 * bars on 7 Dec. The rules themselves: tests/homeLastSaved.test.ts.
 */
const HOUR = 3_600_000
const VENUE = { lat: 36.92, lon: -76.1 }
const SPOT = `${VENUE.lat.toFixed(3)},${VENUE.lon.toFixed(3)}`
/* 2:30 PM EST, 7 Dec. */
const NOW = new Date('2026-12-07T19:30:00Z')
const UNITS = { wind: 'kt' as const, distance: 'ft' as const, clock: 12 as const, temperature: 'F' as const }
const home = (drone: { name: string; maxWindMps: number | null } | null = null) =>
  renderToStaticMarkup(<TileHome venue={VENUE} placeName="Chic's Beach" timeZone="America/New_York" units={UNITS} drone={drone} now={NOW} persona="drone" onClose={() => {}} onOpenMap={() => {}} onMenu={() => {}} onSwitchSpot={() => {}} onPersona={() => {}} onOpen={() => {}} />)
const tile = (h: string, k: string) => {
  const i = h.indexOf(`data-tile="${k}"`)
  expect(i).toBeGreaterThan(-1)
  const j = h.indexOf('data-tile=', i + 1)
  return h.slice(i, j === -1 ? undefined : j)
}
const words = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const weather = { tempC: 12, cond: 'Partly cloudy', hiC: 14, loC: 6, strip: Array.from({ length: 30 }, (_, k) => ({ kind: 'hour' as const, at: Math.floor(NOW.getTime() / HOUR) * HOUR + (k - 8) * HOUR, dayBreak: false, icon: null, tC: 10, rainPct: null, sun: null })), fog: null, rain: null, rainHours: null }

afterEach(() => clearHomeSnapshots())

describe('S2.6 drawn', () => {
  it('drawn: the scale on the chart; the limit line only with a drone', () => {
    const part = { value: { text: '28 kt' }, tag: null, line: [{ text: 'at 400 ft' }], bars: Array.from({ length: 12 }, (_, k) => ({ v: 20 + (k % 3) * 4, on: k === 0, at: NOW.getTime() + k * HOUR })), limit: null }
    holdPart(SPOT, 'drone', part, NOW.getTime() - HOUR)
    const t = tile(home(null), 'drone')
    expect(t).toContain('data-scale')
    expect(words(t)).toContain('30 kt')
    expect(t).not.toContain('hpic__limit')
    expect(words(t)).not.toMatch(/28 kt .*28 kt/)
    clearHomeSnapshots()
    holdPart(SPOT, 'drone', { ...part, value: { text: 'Breezy' }, line: [{ text: '28 kt at 400 ft · limit 31' }], limit: 31 }, NOW.getTime() - HOUR)
    const d = tile(home({ name: 'Mini 4 Pro', maxWindMps: 16 }), 'drone')
    expect(d).toContain('class="hpic__limit"')
    expect(words(d)).toContain('35 kt')
  })
  it('drawn: this morning\'s numbers 8 h old, the forecast not in yet: the Weather tile shows them, no grey bars, no "didn\'t load", no "H— L—"', () => {
    holdPart(SPOT, 'weather', weather, NOW.getTime() - 8 * HOUR)
    const t = tile(home(), 'weather')
    expect(t).not.toContain('hskel')
    expect(words(t)).not.toContain("The hours didn't load")
    expect(words(t)).not.toContain('H— L—')
    /* SIMPLE-8, 4.9: the condition alone on its line; the high and low under the number. */
    expect(words(t)).toContain('Partly cloudy')
    expect(words(t)).toContain('H 57° · L 43°')
    expect(t.match(/data-slot="hour"/g)?.length ?? 0).toBeGreaterThan(5)
  })
})
