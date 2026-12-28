import { createElement as h0, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_KIT } from '../src/core/kit.ts'
import { addPick, type KitState } from '../src/core/kitPick.ts'
import type { PlanWx } from '../src/core/planSteps.ts'
import { dayEvents } from '../src/core/shotMoments.ts'
import type { PlanMoment } from '../src/core/shootPlan.ts'
import { zonedTimeToUtc } from '../src/core/timezone.ts'
import { DEFAULT_UNITS } from '../src/lib/units.ts'
import { PIER, TZ, vbGround } from './planGroundFixture.ts'

vi.mock('react-dom', async (orig) => ({ ...(await orig<object>()), createPortal: (node: unknown) => node }))
vi.stubGlobal('document', { body: {} })
/* The page is TSX and this config has no JSX: loaded by a path tsc does not follow (as src/components/plannerReskin.test.tsx reads node:fs). */
const PAGE = ['..', 'src', 'components', 'PlanPage.tsx'].join('/')
const { PlanPage } = (await import(/* @vite-ignore */ PAGE)) as { PlanPage: (p: Record<string, unknown>) => ReactElement }

/*
 * THE PLAN AND ONE SPOT, DRAWN (PLAN A SHOOT v2, 3 and 4; patch plan2-34).
 * 23 Dec 2026 at the VB Pier, the full moonrise picked on Tue 22 at 11:30 AM,
 * a Sony a7 IV with the 200-600, the 16-35 and the 70-200, on the gate's own
 * recorded map tiles. Gusts over the Mini 4 Pro's limit are forecast.
 */
const NOW = zonedTimeToUtc('2026-12-22', '11:30', TZ)!
const ev = dayEvents('2026-12-23', PIER.lat, PIER.lon, TZ)
const MOMENT: PlanMoment = { kind: 'full-moonrise', at: ev.moonrise!.getTime(), timeZone: TZ }
const empty: KitState = { profile: DEFAULT_KIT, bag: { bodyIds: [], lensIds: [], droneIds: [], styleNotes: '' } }
const KIT = ['sony-fe-200-600', 'sony-fe-16-35-f4', 'sony-fe-70-200-f2.8'].reduce((k, id) => addPick(k, 'lens', id), addPick(empty, 'body', 'sony-a7iv'))
/* 16 m/s gusts (31 kt) over the window, cloud 20%, rain 10%. */
const WX_AT: Record<string, number> = { cloud_cover: 20, precipitation_probability: 10, wind_speed_10m: 9, wind_direction_10m: 30, wind_gusts_10m: 16 }
const WX: PlanWx = (name) => WX_AT[name] ?? null
const GROUND = vbGround()
const draw = (p: { kit: KitState; wx: PlanWx | null; ground: unknown; openSpot: number | null }) =>
  renderToStaticMarkup(h0(PlanPage, { spot: PIER, moment: MOMENT, units: DEFAULT_UNITS, onBack: () => {}, onMap: () => {}, onPositions: () => {}, onViewfinder: () => {}, clock: () => NOW, facing: 100, ...p }))

const page = (kit: KitState, openSpot: number | null = null, drone = false) =>
  draw({ kit: drone ? addPick(kit, 'drone', 'dji-mini-4-pro') : kit, wx: WX, ground: GROUND, openSpot })

const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&#x2019;/g, '’').replace(/\s+/g, ' ')

describe('the plan (PS_Plan)', () => {
  it('is headed with the shot, the day, the spot, three spots and the window 4:36 to 5:21', () => {
    const h = page(KIT)
    console.log(text(h).slice(0, 1800))
    expect(h).toContain('Full moonrise · Wed 23')
    expect(h).toMatch(/VB Pier · 3 spots · 4:3[4-7]–5:2[0-2]p/)
    expect(h).not.toContain('—')
  })

  it('chips the moment, not now: moonrise and sunset on Wed 23, and one condition chip', () => {
    const h = page(KIT, null, true)
    const chips = [...h.matchAll(/data-chip="([a-z]+)"[^>]*>([^<]+)</g)].map((m) => [m[1], m[2]])
    expect(chips.map((c) => c[0])).toEqual(['moon', 'sun', 'condition'])
    expect(chips[0][1]).toMatch(/^Moonrise 4:2[0-3]p NE$/)
    expect(chips[1][1]).toMatch(/^Sunset 4:5[0-4]p WSW$/)
    expect(chips[2][1]).toBe('Gusts 31 kt · no drone')
    expect([...h.matchAll(/data-chip-day="([^"]+)"/g)].map((m) => m[1])).toEqual(['2026-12-23', '2026-12-23'])
  })

  it('without a drone the chip says the gusts and nothing about flying', () => {
    const h = page(KIT)
    expect(h).toContain('>Gusts 31 kt<')
    expect(h).not.toContain('no drone')
  })

  it('one card per position: the shot, best time, where to stand, body and lens at focal length, settings, support, light', () => {
    const h = page(KIT)
    const cards = [...h.matchAll(/data-plan-spot="(\d)" data-role="([a-z]+)" data-light="([a-z]+)"/g)].map((m) => [m[1], m[2], m[3]])
    expect(cards).toEqual([
      ['1', 'lineup', 'front'],
      ['2', 'wide', 'front'],
      ['3', 'mid', 'front'],
    ])
    const t = text(h)
    expect(t).toContain('The moon sitting on the pier end')
    expect(t).toContain('Sony a7 IV · Sony FE 200-600mm f/5.6-6.3 G at 600mm')
    expect(t).toContain('Sony FE 16-35mm f/4 at 16mm')
    expect(t).toContain('Sony FE 70-200mm f/2.8 GM II at 200mm')
    expect(t).toMatch(/Waterline, about \d+ ft south of the pier, so the pier end sits at 57°\. Slide about \d+ ft north every 5 min to keep the moon on it\./)
    expect(t).toContain('1/125 · f/11 · ISO 100 (a starting point, not an answer)')
    expect(t).toContain('Tripod')
    expect((h.match(/data-open-spot=/g) ?? []).length).toBe(3)
    expect(h).toContain('Steps, settings and the line-up ›')
    expect(h).toContain('aria-pressed="true" data-plan-cones')
  })

  it('with no lens it still places the positions and says what is missing, never a focal length made up', () => {
    const h = page(empty)
    expect(h).toContain('2 spots')
    expect(text(h)).toContain('No lens in the kit: add one to plan a focal length')
  })

  it('with the map tiles unavailable it places nothing and says so', () => {
    const h = draw({ kit: KIT, wx: null, ground: 'unavailable', openSpot: null })
    expect(h).toContain('0 spots')
    expect(text(h)).toContain('could not be loaded, so no positions were placed')
    expect(h).toContain('>Forecast –<')
  })
})

describe('the drone spot (PS_Drone, plan2-78)', () => {
  const CALM_AT: Record<string, number> = { cloud_cover: 20, precipitation_probability: 10, wind_speed_10m: 4, wind_gusts_10m: 6, wind_speed_120m: 7, temperature_2m: 8 }
  const CALM: PlanWx = (name) => CALM_AT[name] ?? null
  const withDrone = (id: string, wx: PlanWx) =>
    renderToStaticMarkup(h0(PlanPage, { spot: PIER, moment: MOMENT, units: DEFAULT_UNITS, onBack: () => {}, onMap: () => {}, onPositions: () => {}, onViewfinder: () => {}, onPreflight: () => {}, clock: () => NOW, facing: 100, kit: addPick(KIT, 'drone', id), wx, ground: GROUND, openSpot: null, air: 'outside-us', ratedMin: 45 }))

  it('a calm evening with the Air 3S: one drone card with every row, Add to calendar and Preflight', () => {
    const h = withDrone('dji-air-3s', CALM)
    const t = text(h)
    console.log(t.slice(t.indexOf('Top-down'), t.indexOf('Top-down') + 900))
    expect((h.match(/data-drone-spot/g) ?? []).length).toBe(1)
    expect(t).toContain('Top-down of the pier’s shadow')
    expect(t).toMatch(/4:13–4:26p · 13 min/)
    expect(t).toContain('400 ft')
    expect(t).toMatch(/\d{3} × \d{3} ft on the ground, Air 3S wide 24mm straight down, the long side along the pier/)
    expect([...h.matchAll(/data-wind-ft="(\d+)"/g)].map((m) => m[1])).toEqual(['400', '300', '200', '100', '0'])
    expect(t).toContain('DJI Air 3S limit 23 kt')
    expect(h).toContain('data-drone-airspace="unknown"')
    expect(h).toContain('href="https://tfr.faa.gov/"')
    expect(t).toMatch(/~\d+ min a battery \(45 min rated, 46°F\) · 1 for the 13 min window/)
    expect(h).toContain('data-drone-calendar')
    expect(h).toContain('data-drone-preflight')
    expect(h).not.toContain('no drone')
    expect(h).not.toContain('—')
  })

  it('gusts over the Mini 4 Pro limit: no drone card, and the chip says why', () => {
    const h = withDrone('dji-mini-4-pro', WX)
    expect(h).not.toContain('data-drone-spot')
    expect(h).toContain('>Gusts 31 kt · no drone<')
  })

  it('no drone in the kit: no card and nothing said about flying', () => {
    const h = page(KIT)
    expect(h).not.toContain('data-drone-spot')
    expect(h).not.toContain('data-drone-none')
  })
})

describe('one spot (PS_Shot)', () => {
  it('says where to stand, the kit, the moon in the frame, the steps, the weather risk, the calendar and the Viewfinder', () => {
    const h = page(KIT, 1)
    const t = text(h)
    console.log(t.slice(0, 2400))
    expect(h).toContain('data-one-spot="1"')
    expect(t).toMatch(/Waterline, about \d+ ft south of the pier, so the pier end sits at 57°/)
    expect(t).toMatch(/The moon is \d+(\.\d)?% of the frame’s height at 600mm on full frame\./)
    const steps = [...h.matchAll(/data-step="([^"]+)"/g)].map((m) => m[1])
    expect(steps).toEqual(['Arrive', 'Moonrise', 'Clears the haze', 'Sunset', 'Darker', 'Last light'])
    expect(t).toMatch(/4:00p Arrive/)
    expect(t).toMatch(/4:2[0-3]p Moonrise/)
    expect(t).toMatch(/4:3[4-7]p Clears the haze/)
    expect(t).toMatch(/4:5[0-4]p Sunset/)
    expect(t).toMatch(/5:2[0-2]p Last light/)
    expect(t).toContain('bracket +2 stops (1/30) for the pier')
    expect(t).toContain('bracket +4 stops (1/8) for the pier')
    expect(t).toContain('Weather is the risk')
    expect(t).toContain('Windy at 4:36p.')
    expect(t).toContain('gusts to 31 kt')
    expect(t).toMatch(/look again Wed 23 at 1:3[4-7]p/)
    expect(h).toContain('data-add-calendar')
    expect(h).toContain('data-viewfinder')
    expect(t).toContain('Saved on this phone')
  })
})
