import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../App.tsx'
import { renderAll } from '../test/renderAll.tsx'
import { PICKER_EMPTY_FIRST, PICKER_PLACEHOLDER, SpotPicker } from './SpotPicker.tsx'
import { BACK_CONTROLS } from '../lib/systemBack.ts'
import { keepHomeLine } from '../lib/homeLine.ts'
import { PICKER_LOCATE_LIST } from '../config/flags.ts'

/*
 * SIMPLE-6, H2 ("Where do you go outside?") and H3 ("Use my location once"
 * goes straight home). The browser half (landing › Open › ‹ › landing, the
 * system Back the same; location once › the home with its tiles; the spot ⌄
 * with Nearby) is scripts/audit-briefing.mjs and scripts/audit-android.mjs.
 */
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')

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

describe('H2: the first run’s "Where do you go outside?"', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    keepHomeLine(null)
  })

  const first = renderToStaticMarkup(<SpotPicker title="Where do you go outside?" saved={[]} around={null} onPick={() => {}} onBack={() => {}} />)

  it('a round ‹ Back at the left of the title row, the pages’ own control, which the system Back presses', () => {
    const head = first.slice(first.indexOf('spick__head'), first.indexOf('spick__search'))
    expect(head).toMatch(/<button type="button" class="dpage__back spick__back" aria-label="Back">/)
    expect(head.indexOf('dpage__back')).toBeLessThan(head.indexOf('spick__title'))
    /* src/lib/systemBack.ts presses the first of these it finds on top. */
    expect(BACK_CONTROLS).toContain('.dpage__back')
  })

  it('the search says town first, the empty state is word for word, the privacy line stays', () => {
    expect(PICKER_PLACEHOLDER).toBe('Town, address, beach or park')
    expect(first).toContain(`placeholder="${PICKER_PLACEHOLDER}"`)
    const t = text(first)
    expect(t).toContain("No spots yet. Search above, or use your location once to see what's near you.")
    expect(PICKER_EMPTY_FIRST).toBe("No spots yet. Search above, or use your location once to see what's near you.")
    expect(t).toContain('Kept on this phone only.')
    expect(t).not.toMatch(/Search a beach, town or spot/)
  })

  it('no ‹ in the spot switcher (it has its ×)', () => {
    const sw = renderToStaticMarkup(<SpotPicker title="Find a spot" saved={[]} around={{ lat: 36.85, lon: -76.29 }} onPick={() => {}} onClose={() => {}} />)
    expect(sw).not.toContain('spick__back')
    expect(sw).toContain('spick__x')
  })

  it('in the app: landing not seen, the landing and no picker; seen with no place (and "What do you do outside?" answered, SIMPLE-8b 1.12), the picker titled "Where do you go outside?" with its ‹', async () => {
    vi.stubGlobal('localStorage', storage({}))
    const cover = await renderAll(<App />)
    expect(cover).toContain('land__go')
    expect(cover).not.toContain('class="spick')
    vi.stubGlobal('localStorage', storage({ 'scoutngo.landing.v1': 'true', 'scoutngo.homeShow.v1': JSON.stringify({ picks: ['surf'], tiles: ['sky', 'wind', 'tide', 'surf'] }) }))
    const where = await renderAll(<App />)
    expect(where).toContain('>Where do you go outside?<')
    expect(where).toContain('dpage__back spick__back')
    expect(where).not.toContain('land__go')
  })
})

describe('H3: the home’s spot ⌄ leads with Nearby', () => {
  afterEach(() => keepHomeLine(null))
  const NORFOLK = { lat: 36.85, lon: -76.29 }

  it('the list step after the location is off (PICKER_LOCATE_LIST)', () => {
    expect(PICKER_LOCATE_LIST).toBe(false)
  })

  /* SIMPLE-8b, 1.12: the search box at the top, in the pinned block with the title and the ×, above Nearby (it was under Your spots, mid-page). */
  it('the search at the top with the title and ×, then Nearby (rows with distance), then Your spots, then the location once', () => {
    const saved = [{ id: 'a', name: 'My Dock', at: { lat: 36.9, lon: -76.1 } }]
    const html = renderToStaticMarkup(<SpotPicker title="Find a spot" saved={saved} around={NORFOLK} onPick={() => {}} onClose={() => {}} />)
    const top = html.slice(html.indexOf('class="spick__top"'), html.indexOf('data-nearby'))
    expect(top).toContain('spick__x')
    expect(top).toContain('spick__search')
    const at = ['spick__search', '>Nearby<', 'aria-label="Your spots"', 'spick__locate'].map((w) => html.indexOf(w))
    expect(at.every((i) => i >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    const near = html.slice(html.indexOf('data-nearby'), html.indexOf('</ul>', html.indexOf('data-nearby')))
    const subs = [...near.matchAll(/class="spick__sub">([^<]+)</g)].map((m) => m[1])
    expect(subs.length).toBeGreaterThan(0)
    expect(subs.every((s) => /· (\d+(\.\d)? mi|here)\b/.test(s))).toBe(true)
  })

  it('the live line only from what the home already holds, under its own spot', () => {
    keepHomeLine({ at: { lat: 36.8436, lon: -75.9713 }, when: Date.now(), surf: '0–1 ft', quality: 'Poor', wind: '9 kt', side: 'onshore' })
    const html = renderToStaticMarkup(<SpotPicker title="Find a spot" saved={[]} around={{ lat: 36.85, lon: -75.98 }} onPick={() => {}} onClose={() => {}} />)
    expect([...html.matchAll(/data-live-line="">([^<]+)</g)].map((m) => m[1])).toEqual(['0–1 ft · Poor · 9 kt onshore'])
  })

  it('typing: the answers under the box, Nearby steps aside', () => {
    const html = renderToStaticMarkup(<SpotPicker title="Find a spot" saved={[]} around={{ lat: 36.85, lon: -75.98 }} initialQuery="Croatan" onPick={() => {}} onClose={() => {}} />)
    expect(html).not.toContain('data-nearby')
    expect(html).toContain('Croatan')
    expect(html.indexOf('spick__search')).toBeLessThan(html.indexOf('spick__group'))
  })

  it('far from every spot the app knows: no empty Nearby heading', () => {
    const html = renderToStaticMarkup(<SpotPicker title="Find a spot" saved={[]} around={{ lat: 39.74, lon: -104.99 }} onPick={() => {}} onClose={() => {}} />)
    expect(html).not.toContain('>Nearby<')
    expect(html).toContain('Your spots')
  })
})
