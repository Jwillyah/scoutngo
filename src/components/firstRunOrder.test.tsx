import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../App.tsx'
import { renderAll } from '../test/renderAll.tsx'
import { PicksPicker } from './ActivityPicker.tsx'
import { WHAT_BEFORE_WHERE } from '../config/flags.ts'
import { BACK_CONTROLS } from '../lib/systemBack.ts'

/*
 * SIMPLE-8b 1.12 (10 Dec, the fresh-install test: "the 'What do you do
 * outside?' picker is gone"): the first run is "What do you do outside?" →
 * "Where do you go outside?" → the home. A wiped install (empty
 * localStorage) through the landing's Open gets the picker first, not the
 * where page. The browser half (tab and installed: Open › the picker › Done ›
 * the where page › a spot › the home, ‹ back each step) is
 * scripts/audit-briefing.mjs.
 */
function storage(entries: Record<string, string>) {
  const kept = new Map(Object.entries(entries))
  return {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, String(v)),
    removeItem: (k: string) => void kept.delete(k),
    clear: () => kept.clear(),
    key: (i: number) => [...kept.keys()][i] ?? null,
    get length() {
      return kept.size
    },
  }
}

describe('SIMPLE-8b 1.12: the first run’s order', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('is on', () => {
    expect(WHAT_BEFORE_WHERE).toBe(true)
  })

  it('a wiped install: the landing first, nothing else', async () => {
    vi.stubGlobal('localStorage', storage({}))
    const html = await renderAll(<App />)
    expect(html).toContain('land__go')
    expect(html).not.toContain('What do you do outside?')
    expect(html).not.toContain('Where do you go outside?')
  })

  it('the landing\'s Open, never answered: "What do you do outside?" and not yet "Where do you go outside?"', async () => {
    vi.stubGlobal('localStorage', storage({ 'scoutngo.landing.v1': 'true' }))
    const html = await renderAll(<App />)
    expect(html).toContain('>What do you do outside?<')
    expect(html).toContain('actpick--persona')
    expect(html).not.toContain('Where do you go outside?')
    expect(html).not.toContain('class="spick')
    expect(html).not.toContain('land__go')
    /* Its ‹ back to the landing, the pages' control the system Back presses. */
    expect(html).toContain('dpage__back actpick__back')
  })

  it('answered (Done or "Show me everything"): "Where do you go outside?" next, the picker gone', async () => {
    for (const kept of [{ picks: ['drone'], tiles: ['drone', 'wind'] }, { picks: [], tiles: ['sky', 'drone', 'wind', 'tide', 'surf'] }, { picks: [], tiles: [] }]) {
      vi.stubGlobal('localStorage', storage({ 'scoutngo.landing.v1': 'true', 'scoutngo.homeShow.v1': JSON.stringify(kept) }))
      const html = await renderAll(<App />)
      expect(html).toContain('>Where do you go outside?<')
      expect(html).not.toContain('What do you do outside?')
    }
  })

  it('a phone with a spot: the home, no first run at all', async () => {
    const spot = { at: { lat: 36.8435575, lon: -75.9713104 }, name: { key: 'x', name: 'Virginia Beach Fishing Pier' }, shootKind: 'sunset', platform: 'both', reachMeters: 2000 }
    vi.stubGlobal('localStorage', storage({ 'scoutngo.landing.v1': 'true', 'scoutngo.lastSetup.v1': JSON.stringify(spot) }))
    const html = await renderAll(<App />)
    expect(html).not.toContain('Where do you go outside?')
  })

  it('the picker\'s ‹ only when asked for: over the home it has none', () => {
    const first = renderToStaticMarkup(<PicksPicker value={null} onDone={() => {}} onEverything={() => {}} onBack={() => {}} />)
    const over = renderToStaticMarkup(<PicksPicker value={null} onDone={() => {}} onEverything={() => {}} />)
    expect(first.indexOf('actpick__back')).toBeGreaterThan(-1)
    expect(first.indexOf('actpick__back')).toBeLessThan(first.indexOf('actpick__title'))
    expect(over).not.toContain('actpick__back')
    expect(BACK_CONTROLS).toContain('.dpage__back')
  })
})
