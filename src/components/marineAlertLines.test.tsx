import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

/*
 * SIMPLE-8d-2c, 6.1: the Surf and Drone pages' marine line, drawn from the
 * Gale Watch of 22 Dec 2026 (tests/data/alerts-2026-12-22-gale-watch.json,
 * the ANZ656/658 one); nothing drawn when there is no alert or none was read.
 */
const hold = vi.hoisted(() => ({ list: null as unknown }))
vi.mock('../lib/coastData.ts', async (orig) => ({ ...(await orig<object>()), useMarineAlerts: () => hold.list }))

const { parseMarineAlerts } = await import('../lib/coastData.ts')
const { MarineAlertLines } = await import('./MarineAlertLines.tsx')
const GALE = (await import('../../tests/data/alerts-2026-12-22-gale-watch.json')).default as { features: unknown[] }
const NOW = new Date('2026-12-22T13:00:00-05:00')
const draw = (wind: 'kt' | 'mph') => renderToStaticMarkup(<MarineAlertLines at={{ lat: 36.92, lon: -76 }} now={NOW} timeZone="America/New_York" units={{ wind }} className="sglass__watch" />)

describe('the marine line on Surf and Drone', () => {
  it('says the watch, its window and its wind', () => {
    hold.list = parseMarineAlerts({ features: [GALE.features[1]] } as never, 'ANZ656')
    expect(draw('kt')).toContain('data-marine-alert')
    expect(draw('kt')).toContain('Gale Watch, Wed 7 PM to Thu 1 PM: south winds 25 to 30 kt, gusts to 40 kt')
    expect(draw('mph')).toContain('south winds 29 to 35 mph, gusts to 46 mph')
  })
  it('draws nothing with no alert, or none read: never a clear line', () => {
    hold.list = []
    expect(draw('kt')).toBe('')
    hold.list = null
    expect(draw('kt')).toBe('')
  })
})
