import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, afterEach, describe, expect, it } from 'vitest'
import { clearHomeSnapshots, holdPart } from '../lib/homeSnapshot.ts'
import { forgetZoneTableForTest, loadZoneTable, zoneStandIn } from '../core/timezone.ts'
import { TileHome } from './TileHome.tsx'

/*
 * Batch SIMPLE-8, H7, drawn: the home before the zone table arrives. App
 * hands it the stand-in zone (src/App.tsx shownZone); the Weather tile shows
 * its temperature (the first number does not wait for the table) and every
 * hour on its strip is a dash, never the phone's clock as the venue's. Once
 * the table is in, the same home prints the hours.
 */
const HOUR = 3_600_000
const VENUE = { lat: 36.92, lon: -76.1 }
const SPOT = `${VENUE.lat.toFixed(3)},${VENUE.lon.toFixed(3)}`
const NOW = new Date('2026-12-07T19:30:00Z')
const UNITS = { wind: 'kt' as const, distance: 'ft' as const, clock: 12 as const, temperature: 'F' as const }
const home = (timeZone: string) =>
  renderToStaticMarkup(<TileHome venue={VENUE} placeName="Chic's Beach" timeZone={timeZone} units={UNITS} drone={null} now={NOW} persona="shoot" onClose={() => {}} onOpenMap={() => {}} onMenu={() => {}} onSwitchSpot={() => {}} onPersona={() => {}} onOpen={() => {}} />)
const tile = (h: string, k: string) => {
  const i = h.indexOf(`data-tile="${k}"`)
  expect(i).toBeGreaterThan(-1)
  const j = h.indexOf('data-tile=', i + 1)
  return h.slice(i, j === -1 ? undefined : j)
}
const words = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const weather = { tempC: 12, cond: 'Partly cloudy', hiC: 14, loC: 6, strip: Array.from({ length: 30 }, (_, k) => ({ kind: 'hour' as const, at: Math.floor(NOW.getTime() / HOUR) * HOUR + (k - 8) * HOUR, dayBreak: false, icon: null, tC: 10, rainPct: null, sun: null })), fog: null, rain: null, rainHours: null }
/* An hour or a clock as the strip writes them: "3p", "3 PM", "3:00 PM", "15". */
const CLOCKISH = /\b\d{1,2}(?::\d{2})?\s?(?:[ap]\b|[AP]M\b)/

afterEach(() => clearHomeSnapshots())
afterAll(async () => {
  await loadZoneTable()
})

describe('the home before the zone table', () => {
  it('drawn: the temperature shows; no hour on the Weather tile is printed in the stand-in zone', async () => {
    forgetZoneTableForTest()
    holdPart(SPOT, 'weather', weather, NOW.getTime() - HOUR)
    const before = words(tile(home(zoneStandIn()), 'weather'))
    expect(before).toContain('54°')
    expect(before).not.toMatch(CLOCKISH)
    await loadZoneTable()
    const after = words(tile(home(zoneStandIn()), 'weather'))
    expect(after).toContain('54°')
    expect(after).toMatch(CLOCKISH)
  })
})
