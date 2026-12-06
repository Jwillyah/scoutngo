import { describe, expect, it } from 'vitest'
import { HOLD_MS } from '../src/lib/tapGuard.ts'
// @ts-expect-error a .mjs script without types
import { homeTile, TILE_HOLD_MS } from '../scripts/preflight.mjs'

/*
 * 5 Dec, the gate's "one surface": "preflight has no door", now and then. The
 * walk clicked the Drone page's "Plan the flight" 417 ms after tapping the
 * Drone tile, inside the tile's hold (src/lib/tapGuard.ts HOLD_MS), so the app
 * took it as the same tap and opened nothing; the same click a second later
 * opened the card. The audits' tile tap now waits the hold out.
 */
describe('the audits tap a tile and wait out its hold before the next tap', () => {
  it('the walk\'s wait is longer than the app\'s hold', () => {
    expect(TILE_HOLD_MS).toBeGreaterThan(HOLD_MS)
  })
  it('homeTile returns only after the hold', async () => {
    const waits: number[] = []
    const ev = async (js: string) => (js.includes('data-tile') ? 'ok' : js.includes('.home') || js.includes('location') ? 'home' : 'home')
    const r = await homeTile(ev, async (ms: number) => void waits.push(ms), 'drone')
    expect(r).toBe('ok')
    expect(waits.at(-1)).toBe(TILE_HOLD_MS)
  })
})
