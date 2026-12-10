import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { doneTileHint, markTileHintDue, TILE_HINT_KEY, TILE_HINT_MS, TILE_HINT_WORDS, tileHintDue, tileHintTap, tipClock } from '../lib/tileHint.ts'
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
    expect(h).toContain(`>${TILE_HINT_WORDS}<`)
    expect(h).toMatch(/class="homep__tip" role="status" data-home-hint="true"/)
    expect(h).toMatch(/class="home homep[^"]*"[^>]*data-hint=""/)
  })
  it('not while the picker\'s line is up, and not otherwise', () => {
    expect(home(true, 'Home: Weather · Drone · change in Settings')).not.toContain(TILE_HINT_WORDS)
    expect(home(false)).not.toContain(TILE_HINT_WORDS)
    expect(home(false)).not.toContain('data-hint')
  })
})

/*
 * SIMPLE-8b 1.12 (10 Dec fresh-install test: "shows as a pill pushing the home
 * tiles down"): a tip over the top of the home with an ×, out of the flow;
 * gone after the first tile tap, the ×, or 6 s; never again.
 */
describe('SIMPLE-8b 1.12: the tip', () => {
  const home = () =>
    renderToStaticMarkup(
      <TileHome venue={{ lat: 36.92, lon: -76.1 }} placeName="Chic's Beach" timeZone="America/New_York" units={{ wind: 'kt', distance: 'ft', clock: 12, temperature: 'F' }} drone={null} now={new Date('2026-11-19T19:30:00Z')} persona="drone" hint toast={null} onClose={() => {}} onOpenMap={() => {}} onMenu={() => {}} onSwitchSpot={() => {}} onPersona={() => {}} onOpen={() => {}} />,
    )
  let css = ''
  beforeAll(async () => {
    const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (p: string, e: string) => string }
    css = fs.readFileSync('src/styles/home-tiles.css', 'utf8')
  })
  const rule = (sel: string) => css.slice(css.indexOf(`${sel} {`), css.indexOf('}', css.indexOf(`${sel} {`)))

  it('not the in-flow pill any more: its own box with an ×, 44 px', () => {
    const h = home()
    expect(h).not.toMatch(/class="homep__toast homep__hint"/)
    const tip = h.slice(h.indexOf('class="homep__tip"'), h.indexOf('</div>', h.indexOf('class="homep__tip"')))
    expect(tip).toContain('aria-label="Close the tip"')
    expect(tip).toContain('>×<')
    expect(rule('.homep__tipx')).toMatch(/width: 44px;[\s\S]*height: 44px;/)
  })

  it('over the top of the home, out of the flow: nothing moves down for it', () => {
    const r = rule('.homep__tip')
    expect(r).toMatch(/position: absolute;/)
    expect(r).toMatch(/top: calc\(var\(--safe-top, 0px\) \+ 6px\);/)
    expect(r).toMatch(/z-index: \d+;/)
  })

  it('6 s on screen, then gone by itself', () => {
    vi.useFakeTimers()
    try {
      expect(TILE_HINT_MS).toBe(6000)
      const done = vi.fn()
      tipClock(done)
      vi.advanceTimersByTime(5999)
      expect(done).not.toHaveBeenCalled()
      vi.advanceTimersByTime(1)
      expect(done).toHaveBeenCalledTimes(1)
      /* Gone another way first (a tile, the ×): the clock is stopped. */
      const other = vi.fn()
      tipClock(other)()
      vi.advanceTimersByTime(TILE_HINT_MS * 2)
      expect(other).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('a tap on any tile ends it: the home tiles and the Weather-first home\'s', () => {
    class El {
      hit: string | null
      constructor(hit: string | null) {
        this.hit = hit
      }
      closest(sel: string) {
        return this.hit !== null && sel.split(',').map((x) => x.trim()).includes(this.hit) ? this : null
      }
    }
    vi.stubGlobal('Element', El)
    try {
      expect(tileHintTap(new El('[data-tile]') as unknown as Element)).toBe(true)
      expect(tileHintTap(new El('[data-tile-open]') as unknown as Element)).toBe(true)
      expect(tileHintTap(new El(null) as unknown as Element)).toBe(false)
      expect(tileHintTap(null)).toBe(false)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
