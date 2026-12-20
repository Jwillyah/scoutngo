import { renderToStaticMarkup } from 'react-dom/server'
import { getPosition } from 'suncalc'
import { describe, expect, it } from 'vitest'
import { HOME_PLANS_MAX, TileHome } from './TileHome.tsx'
import TILEHOME_SRC from './TileHome.tsx?raw'
import APP_SRC from '../App.tsx?raw'
import { showEverything, showForPicks, type HomeShow } from '../core/homePicks.ts'
import { goldenNext } from '../core/goldenNext.ts'
import { lightCell } from '../core/statStrip.ts'
import { goldenWords } from '../lib/goldenChip.ts'
import { homePlans, type Spot } from '../lib/spots.ts'
import { EMPTY_VENUE } from '../lib/venue.ts'
import type { CameraPosition } from '../lib/plan.ts'

/*
 * SIMPLE-8b 1.3: Shoot mode on the home, no new pages. "Plan a shoot" under the
 * tiles (the planner's existing door), Your plans under it, the Tide tile, the
 * golden time on the Sky tile, and no mode pill.
 */
const NOW = new Date('2026-11-19T19:30:00Z')
const UNITS = { wind: 'kt', distance: 'ft', clock: 12, temperature: 'F' } as const
const VB = { lat: 36.92, lon: -76.1 }
const PLANS = [
  { id: 'p1', name: 'Rudee Inlet jetty', meta: '25 Oct 2026 · 3 positions' },
  { id: 'p2', name: 'Atlantic Park', meta: '2 positions' },
  { id: 'p3', name: 'Lake Smith', meta: '1 position' },
  { id: 'p4', name: 'First Landing', meta: '4 positions' },
]
const home = (show: HomeShow | null, extra: Partial<Parameters<typeof TileHome>[0]> = {}) =>
  renderToStaticMarkup(
    <TileHome venue={VB} placeName="Chic's Beach" timeZone="America/New_York" units={UNITS} drone={null} now={NOW} persona={null} show={show} onClose={() => {}} onOpenMap={() => {}} onMenu={() => {}} onSwitchSpot={() => {}} onPersona={() => {}} onOpen={() => {}} onPlanShoot={() => {}} plans={PLANS} onOpenPlan={() => {}} {...extra} />,
  )
const tiles = (h: string) => [...h.matchAll(/data-tile="([a-z]+)"/g)].map((m) => m[1])

describe('Shoot mode on the home', () => {
  it('Shoot: Weather, Sky and Tide, then one "Plan a shoot" under the tiles', () => {
    const h = home(showForPicks(['shoot']))
    expect(tiles(h)).toEqual(['weather', 'sky', 'tide'])
    expect(h.match(/data-plan-shoot/g)).toHaveLength(1)
    expect(h).toContain('Plan a shoot')
    /* Under the tiles: after the last tile in the grid. */
    expect(h.indexOf('data-plan-shoot')).toBeGreaterThan(h.lastIndexOf('data-tile="tide"'))
    /* No mode pill (SHOOT FIRST), SIMPLE-8 3.1's rule. */
    expect(h).not.toContain('data-persona-pill')
    expect(h).not.toMatch(/Shoot first/i)
  })

  it('Shoot with Drone too keeps the door; no Shoot pick, no door and no plans', () => {
    expect(home(showForPicks(['drone', 'shoot']))).toContain('data-plan-shoot')
    for (const s of [showForPicks(['drone']), showForPicks(['surf']), showEverything()]) {
      const h = home(s)
      expect(h).not.toContain('data-plan-shoot')
      expect(h).not.toContain('data-your-plans')
    }
  })

  it('Your plans under the button, newest first as given, at most HOME_PLANS_MAX, each one tap', () => {
    const h = home(showForPicks(['shoot']))
    const ids = [...h.matchAll(/data-plan-id="([a-z0-9]+)"/g)].map((m) => m[1])
    expect(ids).toEqual(['p1', 'p2', 'p3'].slice(0, HOME_PLANS_MAX))
    expect(h.indexOf('data-your-plans')).toBeGreaterThan(h.indexOf('data-plan-shoot'))
    expect(h).toContain('Your plans')
    expect(h).toContain('25 Oct 2026 · 3 positions')
  })

  it('Your plans take only the rows the tiles leave: one row left, the newest; none left, the button alone', () => {
    /* Sky, Tide, Drone, Wind: two rows, one left. */
    const one = home(showForPicks(['shoot', 'drone']))
    expect([...one.matchAll(/data-plan-id="([a-z0-9]+)"/g)].map((m) => m[1])).toEqual(['p1'])
    /* Sky, Tide, Drone, Wind, Surf: three rows, none left. */
    const none = home({ picks: ['shoot', 'drone', 'surf'], tiles: ['sky', 'tide', 'drone', 'wind', 'surf'] })
    expect(none).toContain('data-plan-shoot')
    expect(none).not.toContain('data-your-plans')
  })

  it('no saved plans: the button alone, no empty list and nothing padded in', () => {
    const h = home(showForPicks(['shoot']), { plans: [] })
    expect(h).toContain('data-plan-shoot')
    expect(h).not.toContain('data-your-plans')
  })

  it('the taps: the button opens the planner, a plan its own id (handlers passed straight through; static markup cannot click)', () => {
    expect(TILEHOME_SRC).toContain('data-plan-shoot onClick={onPlanShoot}')
    expect(TILEHOME_SRC).toContain('onClick={() => onOpenPlan(pl.id)}')
  })
})

describe("the Sky tile's golden time in Shoot mode: the planner's own cell", () => {
  it('goldenWords is lightCell(goldenNext(...)) at now, as the planner strip reads it at its bar', () => {
    for (const at of ['2026-11-19T15:00:00Z', '2026-11-19T19:30:00Z', '2026-11-19T21:20:00Z', '2026-11-20T02:00:00Z']) {
      const t = new Date(at)
      const alt = (d: Date) => getPosition(d, VB.lat, VB.lon).altitude
      expect(goldenWords(VB, t, 'America/New_York')).toBe(lightCell(goldenNext(alt, t), t, alt(t), 'America/New_York'))
    }
    /* 2:30 PM EST on 19 Nov: the evening's golden light to come, said as the chip says it. */
    expect(goldenWords(VB, NOW, 'America/New_York')).toMatch(/^Golden \d{1,2}:\d{2}p$/)
  })

  it('the Sky tile carries it only in Shoot mode, as a line of its own', () => {
    /* SIMPLE-8d-1, 3.4 / 8d-1b 3.2: with the sun behind cloud passed, the planner's own selector (src/lib/useSkyCalls.ts sunHiddenAt). */
    expect(TILEHOME_SRC).toContain("golden: shootMode && golden !== null ? golden.goldenWords(venue, now, timeZone, sunHiddenAt(venue, now, at('cloud_cover_low', now), at('cloud_cover_mid', now))) : null")
    /* Its own download, asked for in Shoot mode only: not in the home's first download (tap paint, 10 Dec). */
    expect(TILEHOME_SRC).not.toMatch(/^import [^\n]*goldenChip/m)
    expect(TILEHOME_SRC).toContain("import('../lib/goldenChip.ts')")
    expect(TILEHOME_SRC).toContain('data-golden-line')
  })
})

describe('Your plans: the planner saves, not the places', () => {
  const pos = { id: 'a' } as CameraPosition
  const spot = (id: string, savedAt: string, positions: CameraPosition[], date = '2026-10-25'): Spot => ({ id, name: id, savedAt, venue: { ...EMPTY_VENUE, date }, kit: { bodyIds: [], lensIds: [], droneIds: [], styleNotes: '' }, positions })
  it('only spots with positions, newest first, with the day and the count', () => {
    const list = homePlans([spot('star', '2026-12-09T00:00:00Z', []), spot('old', '2026-11-01T00:00:00Z', [pos]), spot('new', '2026-12-01T00:00:00Z', [pos, pos], '')])
    expect(list.map((p) => p.id)).toEqual(['new', 'old'])
    expect(list[0].meta).toBe('2 positions')
    expect(list[1].meta).toBe('25 Oct 2026 · 1 position')
  })
})

describe("App hands the home its Shoot door through one stable hook (tap paint, 10 Dec)", () => {
  it('no new plans array or new taps in App on every render', () => {
    const app = APP_SRC
    /* Inline, the Weather tile's tap painted its page ~30 ms later at 4x CPU (longest task 100 -> 150 ms). */
    expect(app).not.toContain('plans={homePlans(spots)}')
    expect(app).toContain('useHomePlanDoor(spots,')
    expect(app).toContain('{...homeDoor}')
  })
})
