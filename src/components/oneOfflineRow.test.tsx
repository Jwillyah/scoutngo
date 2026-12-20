import { renderToStaticMarkup } from 'react-dom/server'
import PLAN_SRC from './PlanMode.tsx?raw'
import { describe, expect, it, vi } from 'vitest'

/*
 * SIMPLE-8d-1b, 2: ONE SAVE-OFFLINE ROW on the plan sheet (11 Dec
 * walkthrough). The shoot card showed the "Save for offline" box and then
 * "This venue is saved for offline · Take this area offline · Saved on this
 * phone 6 areas". Now: "Saved for offline · 2.2 MB" with Manage inside it,
 * and the saved areas only under Manage.
 */
const PACK = {
  id: 'p1',
  lat: 36.8435,
  lon: -75.9713,
  name: 'Pier',
  day: '2026-12-19',
  timeZone: 'America/New_York',
  areaId: 'a1',
  savedAt: '2026-12-19T15:00:00Z',
  tileBytes: 2_000_000,
  dataBytes: 200_000,
  keys: [],
  data: { day: true, hours: true, marine: true, tideDays: 7, tideStation: 'Sewells Point', scan: false },
}
let saved = true
vi.mock('../lib/venuePack.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('../lib/venuePack.ts')>()
  return { ...real, packFor: () => (saved ? PACK : null) }
})
const { VenuePackCard } = await import('./VenuePackCard.tsx')

const props = {
  centre: { lat: PACK.lat, lon: PACK.lon },
  name: 'Pier',
  shootAt: new Date('2026-12-20T12:07:00Z'),
  timeZone: 'America/New_York',
  online: true,
}

describe('one Save for offline row', () => {
  it('saved: one line with the size and Manage inside it; the details only under Manage', () => {
    saved = true
    const html = renderToStaticMarkup(<VenuePackCard {...props} manage={{ open: false, onToggle: () => {} }} />)
    expect(html).toMatch(/Saved for offline · 2\.2 MB <button[^>]*data-offline-manage[^>]*>Manage<\/button>/)
    expect(html).not.toContain('Save again')
    const open = renderToStaticMarkup(<VenuePackCard {...props} manage={{ open: true, onToggle: () => {} }} />)
    expect(open).toContain('Save again')
  })
  it('not saved: the one Save for offline button, with Manage beside it', () => {
    saved = false
    const html = renderToStaticMarkup(<VenuePackCard {...props} manage={{ open: false, onToggle: () => {} }} />)
    expect(html.match(/Save for offline/g)).toHaveLength(1)
    expect(html).toContain('>Manage</button>')
  })
  it('the plan sheet shows the saved areas only under Manage', () => {
    const src = PLAN_SRC
    const card = src.slice(src.indexOf('const shootCard = ('), src.indexOf('const featureSwitches'))
    expect(card).toContain('{planOfflineRow}')
    expect(card).not.toContain('{offlineCards}')
    expect(src).toMatch(/\{offlineManage \? \(\s*<OfflineAreas/)
  })
})
