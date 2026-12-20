import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SENSORS } from '../core/fov.ts'
import { framingRoom, MAX_PICKS, MIN_PICKS, suggestPositions, whyNoPositions, type SuggestInput } from '../core/suggest.ts'
import { nearestWalkStep, nextWalkStep, WALK_STEPS_METERS } from '../core/radius.ts'
import { showsPlatformTabs } from '../core/platformFilter.ts'
import { facesLine } from '../core/field.ts'
import { doneSuggests } from '../core/shootDone.ts'
import { summarise } from '../lib/suggestRun.ts'
import { DEFAULT_UNITS } from '../lib/units.ts'
import { PlanStatus } from './PlanStatus.tsx'

/*
 * SIMPLE-8d-1b, 2: DONE ALWAYS LANDS WITH POSITIONS (the 11 Dec 8:23 PM
 * walkthrough). Done on step 3 landed on "6:03 AM–7:45 AM · 0 positions ·
 * That window is not now" with a small Suggest button. Now Done runs Suggest,
 * which places two to four; while it works the card says "Finding spots…";
 * when nothing qualifies it says why with one fix, never "0 positions".
 */
const SUBJECT = { lat: 36.8466, lon: -75.9767 }
const OPEN: SuggestInput = {
  subject: SUBJECT,
  subjectHeightMeters: 1.6,
  subjectWidthMeters: 30,
  reach: { centre: SUBJECT, radiusMeters: 2000 },
  optics: [
    { id: 'sigma-28-75', name: 'Sigma 28-75', kind: 'lens', minFocalLength: 28, maxFocalLength: 75, sensor: SENSORS.fullFrame },
    { id: 'sony-70-200', name: 'Sony 70-200', kind: 'lens', minFocalLength: 70, maxFocalLength: 200, sensor: SENSORS.fullFrame },
  ],
  platforms: ['ground'],
  airAltitudeFeet: 200,
  sun: { azimuth: 250, altitude: 20 } as SuggestInput['sun'],
  footprints: [],
  water: [],
  airspace: [],
  marks: [],
  date: '2026-12-11',
}

const units = DEFAULT_UNITS

describe('two to four positions', () => {
  it('an open field with a whole bag: at least two, never more than four', () => {
    const r = suggestPositions(OPEN)
    expect(MIN_PICKS).toBe(2)
    expect(MAX_PICKS).toBe(4)
    expect(r.picked.length).toBeGreaterThanOrEqual(2)
    expect(r.picked.length).toBeLessThanOrEqual(4)
  })
  it('the hero push counts inside the four', () => {
    expect(framingRoom(true)).toBe(3)
    expect(framingRoom(false)).toBe(4)
  })
})

describe('nothing qualified: why, and one fix', () => {
  it('a reach too short for any lens: says the reach and offers to walk farther', () => {
    const r = suggestPositions({ ...OPEN, reach: { centre: SUBJECT, radiusMeters: 3 } })
    expect(r.picked).toHaveLength(0)
    const why = whyNoPositions(r, '10 ft', true)
    expect(why).toEqual({ line: 'Nothing in the bag frames the subject from within 10 ft', fix: 'walk-farther' })
    /* At the last walk step there is no walking fix to offer. */
    expect(whyNoPositions(r, '1 mi', false)?.fix).toBeNull()
  })
  it('a run that placed something has no reason to give', () => {
    expect(whyNoPositions(suggestPositions(OPEN), '1 mi', true)).toBeNull()
  })
})

describe('the card while it works and when nothing qualified', () => {
  const noop = () => {}
  const base = { onFixBlock: noop, planCoverage: null, siteNote: null, terrainNote: null, positionNote: null }
  it('working: "Finding spots…"', () => {
    const html = renderToStaticMarkup(<PlanStatus {...base} generation={{ status: 'working', stage: 'positions' }} />)
    expect(html).toContain('Finding spots…')
  })
  it('done with none: the reason and Walk farther, never "0 positions" or "No position survived"', () => {
    const r = suggestPositions({ ...OPEN, reach: { centre: SUBJECT, radiusMeters: 3 } })
    const empty = whyNoPositions(r, '10 ft', true) ?? undefined
    const summary = { ...summarise(r, units), ...(empty === undefined ? {} : { empty }) }
    const html = renderToStaticMarkup(
      <PlanStatus {...base} onEmptyFix={noop} generation={{ status: 'done', count: 0, dropped: 0, summary }} />,
    )
    expect(html).toContain('Nothing in the bag frames the subject from within 10 ft · walk farther?')
    expect(html).toContain('>Walk farther</button>')
    expect(html).not.toMatch(/\b0 positions?\b/)
    expect(html).not.toContain('No position survived')
  })
})

describe('placed: the cards carry the why', () => {
  it('the picks are not listed a second time under the cards', () => {
    const r = suggestPositions(OPEN)
    const summary = summarise(r, units)
    const html = renderToStaticMarkup(
      <PlanStatus generation={{ status: 'done', count: r.picked.length, dropped: 0, summary }} onFixBlock={() => {}} planCoverage={null} siteNote={null} terrainNote={null} positionNote={null} />,
    )
    expect(summary.picked.length).toBeGreaterThan(0)
    expect(html).not.toContain('suggested__picks')
  })
})

describe('the rest of Done', () => {
  it('the walk steps are round: 500 ft, a quarter, a half, a mile', () => {
    expect(WALK_STEPS_METERS.map((m) => Math.round(m / 0.3048))).toEqual([500, 1320, 2640, 5280])
    expect(nextWalkStep(152)).toBeCloseTo(402.336)
    expect(nextWalkStep(400)).toBeCloseTo(402.336)
    expect(nextWalkStep(1609.344)).toBeNull()
    /* The old 400 m default shows as a quarter mile. */
    expect(nearestWalkStep(400)).toBe(1)
    expect(nearestWalkStep(152)).toBe(0)
  })
  it('the Both · Ground · Air tabs only when the plan holds both', () => {
    expect(showsPlatformTabs({ ground: 3, air: 0 })).toBe(false)
    expect(showsPlatformTabs({ ground: 0, air: 2 })).toBe(false)
    expect(showsPlatformTabs({ ground: 2, air: 1 })).toBe(true)
  })
  it('the card says which way the camera faces', () => {
    expect(facesLine(245)).toBe('faces 245° WSW')
    expect(facesLine(null)).toBeNull()
  })
  it('Done suggests unless a position was placed by hand', () => {
    expect(doneSuggests([])).toBe(true)
    expect(doneSuggests([{ origin: 'suggested' }])).toBe(true)
    expect(doneSuggests([{ origin: 'suggested' }, { origin: 'manual' }])).toBe(false)
  })
})
