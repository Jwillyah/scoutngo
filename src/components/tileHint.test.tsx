import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { doneTileHint, markTileHintDue, TILE_HINT_KEY, TILE_HINT_WORDS, tileHintDue } from '../lib/tileHint.ts'
import { TileHome } from './TileHome.tsx'

/*
 * "TAP ANY TILE FOR THE FULL PICTURE" (Batch SIMPLE-5, addendum 4, E6): the
 * very first open only, once; the first tap on a tile ends it for good.
 */
describe('the hint, kept on the phone', () => {
  const store = new Map<string, string>()
  beforeEach(() => {
    store.clear()
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })
  it('due after the first answer, done after the first tap, never due again', () => {
    expect(tileHintDue()).toBe(false)
    expect(markTileHintDue()).toBe(true)
    expect(tileHintDue()).toBe(true)
    doneTileHint()
    expect(store.get(TILE_HINT_KEY)).toBe('done')
    expect(markTileHintDue()).toBe(false)
    expect(tileHintDue()).toBe(false)
  })
})

describe('the home with the hint', () => {
  const home = (hint: boolean, toast: string | null = null) =>
    renderToStaticMarkup(
      <TileHome venue={{ lat: 36.92, lon: -76.1 }} placeName="Chic's Beach" timeZone="America/New_York" units={{ wind: 'kt', distance: 'ft', clock: 12, temperature: 'F' }} drone={null} now={new Date('2026-11-19T19:30:00Z')} persona="drone" hint={hint} toast={toast} onClose={() => {}} onOpenMap={() => {}} onMenu={() => {}} onSwitchSpot={() => {}} onPersona={() => {}} onOpen={() => {}} />,
    )
  it('says it once and marks the home for the Weather tile\'s one pulse', () => {
    const h = home(true)
    expect(h).toContain(`data-home-hint="true">${TILE_HINT_WORDS}<`)
    expect(h).toMatch(/class="home homep[^"]*"[^>]*data-hint=""/)
  })
  it('not while the picker\'s line is up, and not otherwise', () => {
    expect(home(true, 'Home: Weather · Drone · change in Settings')).not.toContain(TILE_HINT_WORDS)
    expect(home(false)).not.toContain(TILE_HINT_WORDS)
    expect(home(false)).not.toContain('data-hint')
  })
})
