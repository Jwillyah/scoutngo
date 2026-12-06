import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import App from '../App.tsx'
import { DEFAULT_KIT } from '../core/kit.ts'
import { addFromCatalog, CATALOG_BODIES, CATALOG_DRONES, CATALOG_LENSES } from '../core/kitCatalog.ts'
import { placeBlockedBy } from '../core/platformFilter.ts'
import { defaultSelection } from '../lib/kitSelection.ts'
import { TEST_KIT } from '../test/testKit.ts'
import { KitProfile } from './KitProfile.tsx'
import { KitStart } from './KitStart.tsx'

/*
 * Batch SIMPLE-5, addendum 6, G1: A NEW USER'S KIT IS EMPTY. The first open
 * of Kit is a generic list to pick from, or Skip; nothing is anybody's.
 */
const noop = () => {}

describe('the first open of an empty kit', () => {
  const html = renderToStaticMarkup(
    <KitProfile value={defaultSelection(DEFAULT_KIT)} onChange={noop} kit={DEFAULT_KIT} onKitChange={noop} onImportKit={() => ''} />,
  )

  it('is the generic list, with Skip and Import kit', () => {
    expect(html).toContain('Pick what you shoot with')
    for (const item of [...CATALOG_BODIES, ...CATALOG_LENSES, ...CATALOG_DRONES]) expect(html).toContain(item.name)
    expect(html).toContain('>Skip<')
    expect(html).toContain('Import kit')
    expect(html).toContain('type="file"')
  })

  it('ticks nothing for the user', () => {
    expect(html).not.toContain('aria-pressed="true"')
  })

  /* The wind limit belongs to a drone the user has; none is chosen yet. */
  it('shows no drone wind limit', () => {
    expect(html).not.toMatch(/rated|m\/s|\bkt\b|knots/)
  })
})

describe('Kit with gear says what it needs where something is missing', () => {
  const onlyLens = { ...DEFAULT_KIT, lenses: [TEST_KIT.lenses[0]] }
  const html = renderToStaticMarkup(
    <KitProfile value={defaultSelection(onlyLens)} onChange={noop} kit={onlyLens} onKitChange={noop} />,
  )

  it('opens on the kit, not the list, once there is gear', () => {
    expect(html).not.toContain('Pick what you shoot with')
    expect(html).toContain(TEST_KIT.lenses[0].name)
  })

  it('names the missing camera and drone instead of inventing them', () => {
    expect(html).toContain('No camera yet')
    expect(html).toContain('No drone. Add yours')
    expect(html).toContain('Pick from the list')
  })

  it('says what lens picks need when there is no lens', () => {
    const noLens = { ...DEFAULT_KIT, drones: [TEST_KIT.drones[0]] }
    const out = renderToStaticMarkup(<KitProfile value={defaultSelection(noLens)} onChange={noop} kit={noLens} onKitChange={noop} />)
    expect(out).toContain('Add a lens to get lens picks')
  })
})

describe('picking from the list', () => {
  it('copies the picked entries into the kit, once each', () => {
    const pick = { bodyIds: ['other-apsc'], lensIds: ['zoom-24-70-f2.8'], droneIds: ['dji-mini-4-pro'] }
    const once = addFromCatalog(DEFAULT_KIT, pick)
    expect(once.bodies.map((b) => b.id)).toEqual(['other-apsc'])
    expect(once.lenses.map((l) => l.id)).toEqual(['zoom-24-70-f2.8'])
    expect(once.drones.map((d) => d.id)).toEqual(['dji-mini-4-pro'])
    expect(addFromCatalog(once, pick)).toEqual(once)
    /* A copy: editing the kit never edits the catalog. */
    expect(once.drones[0]).not.toBe(CATALOG_DRONES[0])
  })

  it('records a published wind limit with its source, or none', () => {
    for (const drone of CATALOG_DRONES) {
      if (drone.maxWindMps === null) expect(drone.maxWindSource).toBe('')
      else expect(drone.maxWindSource).toMatch(/^DJI published specs, dji\.com\//)
    }
  })

  it('renders as a list with nothing ticked and Add disabled', () => {
    const html = renderToStaticMarkup(<KitStart kit={DEFAULT_KIT} value={defaultSelection(DEFAULT_KIT)} onKitChange={noop} onChange={noop} onClose={noop} />)
    expect(html).toMatch(/<button type="button" class="btn btn--small btn--primary" disabled="">Add these<\/button>/)
  })
})

describe('placing a position with an empty kit', () => {
  it('is refused with what is needed, never placed on an invented lens', () => {
    expect(placeBlockedBy(false, false, false)).toBe('Add a lens or a drone in Kit to place a camera.')
    expect(placeBlockedBy(false, false, true)).toBe('No lens in the kit. Add one in Kit, or switch to Air.')
    expect(placeBlockedBy(true, false, true)).toBeNull()
    expect(placeBlockedBy(false, true, false)).toBeNull()
  })
})

/* The whole app, first open, empty storage: none of the owner's gear or words. */
describe('a fresh app', () => {
  it('renders without anybody else\'s kit', () => {
    const html = renderToStaticMarkup(<App />)
    for (const needle of ['Sony a7IV', 'Sony a7III', 'a6300', 'DJI Air 3S', 'Sigma 28-75', 'Tight and compressed', 'Drone heavy', 'as asked on']) {
      expect(html).not.toContain(needle)
    }
  })
})
