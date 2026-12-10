import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SpotPicker } from './SpotPicker.tsx'

/*
 * SIMPLE-8b, 1.11 (9 Dec 5:58 PM): the answers were in sections (Spots, Beach
 * accesses, Towns, Places, Businesses), so a business came last however near.
 * Now one list, eight rows and then More, each row with a small word saying
 * what it is. The rows here are our own spots, found on the phone.
 */
describe('Find a spot, "beach" typed at the oceanfront', () => {
  const html = renderToStaticMarkup(<SpotPicker title="Find a spot" saved={[]} around={{ lat: 36.85, lon: -75.98 }} initialQuery="beach" onPick={() => {}} onClose={() => {}} />)
  const rows = [...html.matchAll(/<li data-group="/g)].length

  it('one list, no section headings', () => {
    expect([...html.matchAll(/class="spick__group"/g)]).toHaveLength(1)
    expect(html).toContain('data-results')
    for (const h of ['>Spots<', '>Beach accesses<', '>Towns<', '>Places<', '>Businesses<']) expect(html).not.toContain(h)
  })

  it('eight rows, then More', () => {
    expect(rows).toBe(8)
    expect(html).toMatch(/class="spick__more"[^>]*>More</)
  })

  it('each row says what it is in a small word', () => {
    expect([...html.matchAll(/class="spick__kind">[A-Z][^<]*</g)]).toHaveLength(rows)
  })

  it('the box is in the pinned top block, and Nearby steps aside while typing', () => {
    expect(html.indexOf('class="spick__top"')).toBeLessThan(html.indexOf('spick__search'))
    expect(html.indexOf('spick__search')).toBeLessThan(html.indexOf('data-results'))
    expect(html).not.toContain('data-nearby')
  })
})
