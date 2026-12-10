import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { SpotPicker } from './SpotPicker.tsx'
import { keepHomeLine } from '../lib/homeLine.ts'

/*
 * SIMPLE-5 addendum 6, G4: "Where do you go?" is the title, the search, "Use
 * my location once" and Your spots; with no location there is nothing else
 * until typing (no Try chips, no tabs, no "nearest": with no location there
 * is none). Batch DRONE 6.6's mid-screen block is behind PICKER_FIRST_MIDSCREEN.
 */
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('the first run’s spot picker', () => {
  afterEach(() => keepHomeLine(null))

  it('nothing saved or near: title, search, location once, the Your spots empty state, and nothing else', () => {
    const html = renderToStaticMarkup(<SpotPicker title="Where do you go outside?" saved={[]} around={null} onPick={() => {}} />)
    expect(html).not.toContain('spick--first')
    expect(html).not.toContain('aria-label="Try"')
    expect(html).not.toContain('aria-label="Show"')
    expect(html).not.toMatch(/nearest|>Spots near/)
    expect(html).not.toContain('aria-label="Spots"')
    expect(html).toContain('data-empty="your-spots"')
    expect(html).not.toContain('class="spick__row')
    const t = text(html)
    const order = ['Where do you go outside?', 'Use my location once', 'Your spots', 'No spots yet.'].map((w) => t.indexOf(w))
    expect(order.every((i) => i >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(html.indexOf('spick__search')).toBeLessThan(html.indexOf('spick__locate'))
  })

  it('with a place to look around: the six nearest of our spots, each with its distance, then Your spots', () => {
    const html = renderToStaticMarkup(<SpotPicker title="Spot" saved={[]} around={{ lat: 36.85, lon: -75.98 }} onPick={() => {}} />)
    const near = html.slice(html.indexOf('aria-label="Nearby"'), html.indexOf('</ul>', html.indexOf('aria-label="Nearby"')))
    const names = [...near.matchAll(/class="spick__name">([^<]+)</g)].map((m) => m[1])
    /* Up to six spots (five at the oceanfront since SIMPLE-8b, 1.12 folded the two "Virginia Beach" cams into Croatan and North End), and the "Right here"-style row is not shown for the venue itself ('here'). */
    expect(names.length).toBeGreaterThanOrEqual(5)
    expect(names.length).toBeLessThanOrEqual(6)
    expect(names).toContain('Virginia Beach Pier')
    expect(names).toContain('Croatan')
    expect([...near.matchAll(/class="spick__sub">[^<]*· (\d+(\.\d)? mi|here)/g)]).toHaveLength(names.length)
    expect(html).toContain('Your spots')
  })

  it('the live line only under the spot the home already holds words for; none elsewhere', () => {
    keepHomeLine({ at: { lat: 36.8436, lon: -75.9713 }, when: Date.now(), surf: '0–1 ft', quality: 'Poor', wind: '9 kt', side: 'onshore' })
    const html = renderToStaticMarkup(<SpotPicker title="Spot" saved={[]} around={{ lat: 36.85, lon: -75.98 }} onPick={() => {}} />)
    const lines = [...html.matchAll(/data-live-line="">([^<]+)</g)].map((m) => m[1])
    expect(lines).toEqual(['0–1 ft · Poor · 9 kt onshore'])
    keepHomeLine(null)
    expect(renderToStaticMarkup(<SpotPicker title="Spot" saved={[]} around={{ lat: 36.85, lon: -75.98 }} onPick={() => {}} />)).not.toContain('data-live-line')
  })

  it('saved spots: listed under Your spots, no empty state', () => {
    const html = renderToStaticMarkup(<SpotPicker title="Where do you go outside?" saved={[{ id: 'a', name: 'My Dock', at: { lat: 36.9, lon: -76.1 } }]} around={null} onPick={() => {}} />)
    expect(html).toContain('My Dock')
    expect(html).not.toContain('data-empty="your-spots"')
  })
})
