import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TileHome } from './TileHome.tsx'
import type { Persona } from '../lib/persona.ts'

/* Batch SIMPLE-2, Section 2: the tile home as drawn, before any forecast has answered (nothing invented while it waits). */
const html = (persona: Persona | null) =>
  renderToStaticMarkup(
    <TileHome venue={{ lat: 36.92, lon: -76.1 }} placeName="Chic's Beach" timeZone="America/New_York" units={{ wind: 'kt', distance: 'ft', clock: 12, temperature: 'F' }} drone={null} now={new Date('2026-11-19T19:30:00Z')} persona={persona} onClose={() => {}} onOpenMap={() => {}} onMenu={() => {}} onSwitchSpot={() => {}} onPersona={() => {}} onOpen={() => {}} />,
  )
const tiles = (h: string) => [...h.matchAll(/data-tile="([a-z]+)"/g)].map((m) => m[1])

describe('the tile home', () => {
  it('the weather, then five tiles, the same for every persona; no Fish, no Water (Batch SIMPLE-5, Section 2)', () => {
    for (const p of ['surf', 'fish', 'shoot', 'drone', 'weather', null] as const) {
      expect(tiles(html(p))).toEqual(['weather', 'sky', 'drone', 'wind', 'tide', 'surf'])
    }
  })
  it('the spot ⌄ up top, the persona pill only as "Pick yours"; the dock is Map and ☰, nothing else', () => {
    const h = html('surf')
    expect(h).toContain('Chic&#x27;s Beach')
    /* SIMPLE-8, 3.1 + 4.13: no "Surf first" / "Weather first" pill (src/config/flags.ts HOME_PERSONA_PILL). */
    for (const p of ['surf', 'weather', 'drone', 'shoot'] as const) {
      expect(html(p)).not.toContain('data-persona-pill')
      expect(html(p)).not.toMatch(/(Surf|Weather|Drone|Shoot) first/)
    }
    expect(html(null)).toContain('Pick yours')
    const dock = h.slice(h.indexOf('homep__dock'))
    expect(dock.match(/<button/g)?.length).toBe(2)
    expect(dock).toContain('aria-label="Open the map"')
    expect(dock).toContain('aria-label="Menu"')
  })
  it('no moment while nothing has answered: the top is empty, never a made-up window', () => {
    expect(html('surf')).not.toContain('data-moment')
    expect(html('shoot')).not.toContain('data-moment')
  })
  it('while the forecast is asked, values say so, never a zero', () => {
    const h = html('surf')
    expect(h).not.toMatch(/>0 kt|>0°</)
  })
})

/* Batch SIMPLE-6, H6: no drone in Kit, the Drone tile says where a limit comes from, as a door of its own (onOpen('kit'), App opens G2's Kit drawer). */
describe('the Drone tile with no drone in Kit', () => {
  const at = (drone: { name: string; maxWindMps: number | null } | null) =>
    renderToStaticMarkup(
      <TileHome venue={{ lat: 36.92, lon: -76.1 }} placeName="Chic's Beach" timeZone="America/New_York" units={{ wind: 'kt', distance: 'ft', clock: 12, temperature: 'F' }} drone={drone} now={new Date('2026-11-19T19:30:00Z')} persona="drone" onClose={() => {}} onOpenMap={() => {}} onMenu={() => {}} onSwitchSpot={() => {}} onPersona={() => {}} onOpen={() => {}} />,
    )
  const droneTile = (h: string) => {
    const i = h.indexOf('data-tile="drone"')
    return h.slice(i, h.indexOf('data-tile=', i + 1))
  }
  it('says "Add your drone for a limit ›" in a button of its own, inside the Drone tile', () => {
    const t = droneTile(at(null))
    expect(t).toMatch(/<button type="button" class="htile__add" data-add="kit">Add your drone for a limit ›<\/button>/)
  })
  it('with a drone in Kit, no such words anywhere on the home', () => {
    expect(at({ name: 'Mini 4 Pro', maxWindMps: 10.7 })).not.toContain('Add your drone')
  })
})
