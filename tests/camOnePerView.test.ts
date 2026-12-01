import { describe, expect, it } from 'vitest'
import { oneCamPerView, sameCamView } from '../src/core/camIdentity.ts'
import { surfCams, type CamEntry } from '../src/core/camPick.ts'
import { camsNear, foldRoads } from '../src/core/skyCams.ts'
import { COAST_CAMS } from '../src/data/coastCams.ts'
import { VDOT_CAMS } from '../src/data/vdotCams.ts'
import { readFileSync } from 'node:fs'
import { skyNowCams } from '../src/lib/skyNowCams.ts'

const CAMS: unknown = JSON.parse(readFileSync('src/data/cams.json', 'utf8'))

/*
 * ONE CAM PER VIEW (Batch SIMPLE-4, Section 5.5; field, 30 Nov: Sky › Now
 * listed Sandbridge twice and the Virginia Beach pier twice). Surfchex and
 * Surfline both list those two places, on the same coordinate with the same
 * facing, and the build named the second "-2", so no id check could see it.
 * The identity is computed (src/core/camIdentity.ts).
 */
const LIST = CAMS as unknown as CamEntry[]
const PIER = { lat: 36.8435575, lon: -75.9713104 }
const SANDBRIDGE = { lat: 36.72, lon: -75.94 }
const SUNSET = new Date('2026-11-30T21:50:00Z')
const base = (x: string) => x.split(/[,(]/)[0].trim().replace(/ Beach$/, '')

describe('the Sky › Now cams, one per view', () => {
  for (const [label, spot] of [['the Virginia Beach pier', PIER], ['Sandbridge', SANDBRIDGE]] as const) {
    it(`${label}: every sky cam once`, () => {
      const c = skyNowCams(spot, LIST, SUNSET)
      const sky = [c.big, ...c.others].filter((x) => x !== null)
      /* Assert the precondition: the list examined holds both places. */
      expect(sky.length).toBeGreaterThanOrEqual(2)
      const names = sky.map((x) => base(x.cam.name))
      expect(names.filter((n) => n === 'Virginia Beach Pier')).toHaveLength(1)
      expect(names.filter((n) => n === 'Sandbridge')).toHaveLength(1)
      for (const a of sky) for (const b of sky) if (a !== b) expect(sameCamView({ at: a.cam, facing: a.cam.facing, operator: a.cam.operator, access: a.cam.access }, { at: b.cam, facing: b.cam.facing, operator: b.cam.operator, access: b.cam.access })).toBe(false)
      /* The one kept is the free one. */
      expect(sky.filter((x) => /^(Virginia Beach Pier|Sandbridge)/.test(x.cam.name)).every((x) => x.cam.access === 'free')).toBe(true)
    })
  }

  it('the raw list does hold the two owners for one pier (the cause, held so the test cannot pass on a cleaned list)', () => {
    const pier = LIST.filter((c) => c.name === 'Virginia Beach Pier')
    expect(pier.map((c) => c.operator).sort()).toEqual(['Surfchex', 'Surfline'])
    expect(new Set(pier.map((c) => `${c.lat},${c.lon},${c.facing}`)).size).toBe(1)
  })

  it('one owner never lists one cam twice: a pier’s North, South and T cams all stay', () => {
    const surfCity = surfCams({ lat: 34.428, lon: -77.546 }, LIST, 2)
    const chex = surfCity.filter((x) => x.cam.operator === 'Surfchex').map((x) => x.cam.name)
    expect(chex).toEqual(expect.arrayContaining(['Surf City Fishing Pier', 'Surf City Pier, North', 'Surf City Pier, South', 'Surf City Pier, The T']))
    /* Surfline's "Surf City Pier" is on Surfchex's Fishing Pier coordinate: the paid one goes. */
    expect(surfCity.some((x) => x.cam.id === 'nc-surf-city-pier')).toBe(false)
  })

  it('the rule: different owners, within 60 m, the same facing; the app-showable, then the free one, is kept', () => {
    const at = { lat: 36.8, lon: -75.9 }
    const v = (operator: string, access: 'free' | 'paid', facing: number | null, embed = false, dLat = 0) => ({ at: { lat: at.lat + dLat, lon: at.lon }, facing, operator, access, embed })
    expect(sameCamView(v('A', 'free', 100), v('B', 'paid', 110))).toBe(true)
    expect(sameCamView(v('A', 'free', 100), v('B', 'paid', 200))).toBe(false)
    expect(sameCamView(v('A', 'free', 100), v('A', 'paid', 100))).toBe(false)
    expect(sameCamView(v('A', 'free', 100), v('B', 'paid', 100, false, 0.001))).toBe(false)
    expect(sameCamView(v('A', 'free', null), v('B', 'paid', 100))).toBe(false)
    const list = [v('Paid', 'paid', 100), v('Free', 'free', 100), v('Shown', 'paid', 100, true)]
    expect(oneCamPerView(list, (x) => x).map((x) => x.operator)).toEqual(['Shown'])
    expect(oneCamPerView(list.slice(0, 2), (x) => x).map((x) => x.operator)).toEqual(['Free'])
  })
})

describe('Menu › Cams near here', () => {
  it('lists the pier once under All, and folds the road cams under one closed row', () => {
    const all = camsNear(PIER, 'all', [...COAST_CAMS, ...VDOT_CAMS], 245, 100)
    expect(all.length).toBeGreaterThan(0)
    expect(all.filter((x) => x.cam.name === 'Virginia Beach Pier')).toHaveLength(1)
    const f = foldRoads(all)
    expect(f.cams.every((x) => x.cam.facingIs !== 'lanes')).toBe(true)
    expect(f.roads.every((x) => x.cam.facingIs === 'lanes')).toBe(true)
    expect(f.cams.length + f.roads.length).toBe(all.length)
  })
})
