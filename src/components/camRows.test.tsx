/* SIMPLE-5 addendum 5, F4: Surf › Cams is one list; a row is one tap to the owner's page (src/core/camRows.ts, SurfCams.tsx CamRows). */
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { CamAt, CamEntry } from '../core/camPick.ts'
import { camRows } from '../core/camRows.ts'
import type { HomeLine } from '../core/spotLiveLine.ts'
import { CamRows } from './SurfCams.tsx'

const NOW = new Date(Date.UTC(2026, 11, 6, 14, 0))
const cam = (id: string, over: Partial<CamEntry> = {}): CamEntry => ({
  id,
  name: `Cam ${id}`,
  lat: 36.85,
  lon: -75.97,
  source: 's',
  operator: 'The Owner',
  url: `https://owner.example/${id}`,
  access: 'free',
  tags: ['surf'],
  facing: 100,
  facingIs: 'sea',
  embed: false,
  ...over,
})
const LIST: CamAt[] = [
  { cam: cam('a'), km: 0.4 },
  { cam: cam('b', { facing: null, facingIs: null, access: 'paid', operator: 'Paid Owner', lat: 36.7, lon: -75.92 }), km: 17 },
  { cam: cam('c', { lat: 36.95 }), km: 11 },
]
const HELD: HomeLine = { at: { lat: 36.85, lon: -75.97 }, when: NOW.getTime() - 5 * 60_000, surf: '0–1 ft', quality: 'Poor', wind: '12 kt', side: 'onshore' }

describe('camRows', () => {
  it('nearest first, and the remembered cam moves to the top with a star', () => {
    expect(camRows(LIST, null, NOW, true, null).map((r) => [r.id, r.star])).toEqual([['a', false], ['b', false], ['c', false]])
    expect(camRows(LIST, 'c', NOW, true, null).map((r) => [r.id, r.star])).toEqual([['c', true], ['a', false], ['b', false]])
  })
  it('a remembered id no longer in reach stars nothing', () => {
    expect(camRows(LIST, 'gone', NOW, true, null).some((r) => r.star)).toBe(false)
  })
  it('name, distance, owner and "paid" for a paid cam', () => {
    const b = camRows(LIST, null, NOW, true, null)[1]
    expect(b).toMatchObject({ name: 'Cam b', distance: '11 mi', owner: 'Paid Owner · paid', url: 'https://owner.example/b' })
    expect(camRows(LIST, null, NOW, false, null)[1].distance).toBe('17 km')
  })
  it('a missing facing: no facing words, no horizon', () => {
    const b = camRows(LIST, null, NOW, true, null)[1]
    expect(b.facing).toBeNull()
    expect(b.horizon).toBeNull()
    const h = renderToStaticMarkup(<CamRows rows={[b]} onOpen={() => {}} />)
    expect(h).not.toMatch(/Looks|toward the|data-cam-horizon|out to sea/)
  })
  /* SIMPLE-7, S2.3: the horizon drawing is gone from the rows (src/config/flags.ts CAM_HORIZON_ART); the words stay. */
  it('a recorded facing: the words, and no drawn horizon', () => {
    const a = camRows(LIST, null, NOW, true, null)[0]
    expect(a.facing).toBe('Looks E, out to sea · toward the sunrise')
    expect(a.faces).toBe('faces E')
    const h = renderToStaticMarkup(<CamRows rows={[a]} onOpen={() => {}} />)
    expect(h).toContain('Looks E, out to sea')
    expect(h).not.toContain('data-cam-horizon')
  })
  it('the live line only for a cam at the home’s spot, from what the home holds', () => {
    const rows = camRows(LIST, null, NOW, true, HELD)
    expect(rows[0].live).toBe('0–1 ft · Poor · 12 kt onshore')
    expect(rows[1].live).toBeNull()
    expect(rows[2].live).toBeNull()
    expect(camRows(LIST, null, NOW, true, null)[0].live).toBeNull()
  })
})

/* Walk a React element tree (function components called) to the first element matching `hit`. */
function find(node: ReactNode, hit: (e: ReactElement<Record<string, unknown>>) => boolean): ReactElement<Record<string, unknown>> | null {
  if (Array.isArray(node)) {
    for (const n of node) {
      const f = find(n, hit)
      if (f !== null) return f
    }
    return null
  }
  if (!isValidElement(node)) return null
  const e = node as ReactElement<Record<string, unknown>>
  if (hit(e)) return e
  if (typeof e.type === 'function') return find((e.type as (p: unknown) => ReactNode)(e.props), hit)
  return find(e.props.children as ReactNode, hit)
}

describe('one tap', () => {
  const rows = camRows(LIST, 'c', NOW, true, null)
  it('the row IS the link: an anchor to the owner’s page, new tab, no referrer, and no button to pick first', () => {
    const h = renderToStaticMarkup(<CamRows rows={rows} onOpen={() => {}} />)
    expect((h.match(/<a /g) ?? []).length).toBe(3)
    expect(h).not.toContain('<button')
    expect(h).not.toContain('<iframe')
    expect(h).not.toContain('<img')
    expect(h).toContain('href="https://owner.example/c" target="_blank" rel="noreferrer noopener"')
    expect(h.indexOf('owner.example/c')).toBeLessThan(h.indexOf('owner.example/a'))
    expect(h).toContain('★')
  })
  it('the tap on the link is also what remembers the cam', () => {
    const opened: string[] = []
    const a = find(CamRows({ rows, onOpen: (id) => opened.push(id) }), (e) => e.type === 'a' && e.props['data-cam-row'] === 'a')
    expect(a).not.toBeNull()
    expect(a!.props.href).toBe('https://owner.example/a')
    ;(a!.props.onClick as () => void)()
    expect(opened).toEqual(['a'])
  })
})
