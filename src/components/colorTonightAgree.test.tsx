import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { rankSpots, scoreGrid, type PointSky, type RankedSpot, type SpotIn } from '../core/bestSky.ts'
import { calendarMarked, calendarWord, colorMapChosen, colorMapTop, colorMapWash, colorMapWords, noSpotWords, oneSkyCall, remindShown } from '../core/oneSkyCall.ts'
import type { BestSky } from '../lib/useBestSky.ts'
import { BestSkyActions } from './BestSkyList.tsx'
import { BestSkyMap } from './BestSkyMap.tsx'
import { BestSkySpot } from './BestSkySpot.tsx'

/*
 * SIMPLE-8d-1, 3.1 and 3.5 (docs/design/found-2026-12-14.md 11 and 12). On a
 * flat night page 2 said "Flat here · no better spot within 15 mi" while page
 * 3 promoted Lynnhaven Inlet "Flat to a little" (BestSkyPage fell back to
 * the grid's first spot), the map washed pink where no spot was named, and
 * "Remind me 4:23 PM" was offered for a Flat call. Now page 3 shows a spot
 * the map names or says "No spot worth driving to tonight"; the wash is only
 * round a named spot that scores higher than here; no reminder on Flat.
 */
let readFileSync: (p: string, e: string) => string = () => ''
beforeAll(async () => {
  const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (p: string, e: string) => string }
  readFileSync = fs.readFileSync
})

const VB = { lat: 36.85, lon: -75.98 }
const AZ = 241
const points: PointSky[] = []
for (let i = -2; i <= 2; i += 1) for (let j = -2; j <= 2; j += 1) points.push({ lat: VB.lat + i * 0.05, lon: VB.lon + j * 0.05, low: 10, mid: 100, high: 0 })
const grid = scoreGrid(points, AZ)
const spots: SpotIn[] = [{ id: 'lynnhaven', name: 'Lynnhaven Inlet', at: { lat: 36.91, lon: -76.09 }, facing: 300, openDeg: 60, water: true, silhouette: null }]
const ranked = rankSpots(grid, spots, AZ, VB)
const event = { kind: 'sunset' as const, at: new Date('2026-12-14T21:48:00Z'), azimuth: AZ, colorFrom: new Date('2026-12-14T21:42:00Z'), colorTo: new Date('2026-12-14T22:04:00Z'), peak: new Date('2026-12-14T21:53:00Z'), setUp: new Date('2026-12-14T21:32:00Z'), dark: null }
const sky: BestSky = { status: 'ok', event, grid, ranked, here: grid[12], asked: 1, satAt: null, satAsked: false, drift: null }
const flat = oneSkyCall({ call: 'Skip', agree: 0, of: 5, meanLit: false })
const some = oneSkyCall({ call: 'Maybe', agree: 2, of: 5 })
const NOW = new Date('2026-12-14T19:00:00Z')

describe('page 3 agrees with page 2 on a flat night', () => {
  it('page 2 names no better spot, so page 3 promotes none', () => {
    expect(ranked[0].spot.name).toBe('Lynnhaven Inlet')
    const top = colorMapTop(flat, ranked)
    expect(colorMapWords(flat, top, null, 15, true).none).toBe('Flat here ●○○○○ · no better spot within 15 mi')
    expect(colorMapChosen(top, null)).toBeNull()
    /* Even a spot picked before (a stale id): page 3 shows only a spot the map names. */
    expect(colorMapChosen(top, 'lynnhaven')).toBeNull()
    const html = renderToStaticMarkup(<BestSkySpot venue={VB} sky={sky} chosen={colorMapChosen(top, null)} call={flat} none={noSpotWords('tonight')} miles timeZone="America/New_York" now={NOW} onShowOnMap={() => {}} />)
    expect(html).toContain('No spot worth driving to tonight')
    expect(html).not.toContain('Lynnhaven')
    expect(readFileSync('src/components/BestSkyPage.tsx', 'utf8')).toContain('const chosen = colorMapChosen(top, picked)')
  })
})

describe('Remind me is hidden on a Flat call', () => {
  const spot: RankedSpot = { ...ranked[0], word: 'Possible', score: 0.3 }
  it('Flat: no reminder', () => {
    expect(remindShown(flat)).toBe(false)
    expect(renderToStaticMarkup(<BestSkyActions sky={sky} chosen={spot} call={flat} timeZone="America/New_York" now={NOW} onShowOnMap={() => {}} />)).not.toContain('Remind me')
  })
  it('Some color: the reminder, as before', () => {
    expect(remindShown(some)).toBe(true)
    expect(renderToStaticMarkup(<BestSkyActions sky={sky} chosen={spot} call={some} timeZone="America/New_York" now={NOW} onShowOnMap={() => {}} />)).toContain('Remind me')
  })
})

describe('pink only round a named spot that scores higher', () => {
  /* Patches the grid calls Possible: the four corners, one near the spot. */
  const patched = grid.map((g, i) => (i === 0 || i === 4 || i === 20 || i === 24 ? { ...g, word: 'Possible' as const, score: 0.3 } : g))
  const nearSpot = patched.filter((g) => g.word === 'Possible')
  const lit: RankedSpot = { ...ranked[0], spot: { ...ranked[0].spot, at: { lat: nearSpot[0].lat, lon: nearSpot[0].lon } }, word: 'Possible', score: 0.3 }
  it('no named spot: no wash, whatever the grid calls Possible', () => {
    expect(colorMapWash(flat, patched, colorMapTop(flat, ranked))).toEqual([])
    const html = renderToStaticMarkup(<BestSkyMap venue={VB} radius={15} sky={{ ...sky, grid: patched }} top={colorMapTop(flat, ranked)} call={flat} miles timeZone="America/New_York" onPick={() => {}} onRadius={() => {}} />)
    expect(/<g class="bsky__wash"[^>]*>(.*?)<\/g>/.exec(html)?.[1] ?? '').not.toContain('<circle')
  })
  it('a named spot that scores higher: the wash round it only, and the spot is pinned', () => {
    const top = colorMapTop(flat, [lit])
    expect(top.map((r) => r.spot.name)).toEqual(['Lynnhaven Inlet'])
    const wash = colorMapWash(flat, patched, top)
    expect(wash).toHaveLength(1)
    expect(wash[0]).toMatchObject({ lat: nearSpot[0].lat, lon: nearSpot[0].lon })
  })
  it('a spot at the call\'s own step is no reason for pink', () => {
    expect(colorMapWash(some, patched, colorMapTop(some, [lit]))).toEqual([])
  })
  it('no call: the grid\'s own wash, as before', () => {
    expect(colorMapWash(oneSkyCall(null), patched, [])).toHaveLength(patched.length)
  })
})

describe('the calendar says the call for the event it speaks for', () => {
  const dayOf = (t: Date) => t.toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
  const flatCall = { event: event.at, read: { call: 'Skip' as const, agree: 0, of: 5, meanLit: false } }
  const goodCall = { event: event.at, read: { call: 'Go' as const, agree: 4, of: 5 } }
  it('14 Dec, the cloud rule marked colour but the call is Flat: no mark, the word Flat', () => {
    expect(calendarMarked(true, flatCall, '2026-12-14', dayOf)).toBe(false)
    expect(calendarWord(true, true, flatCall, '2026-12-14', dayOf)).toBe('Flat')
  })
  it('the call Good: the mark, the word Good', () => {
    expect(calendarMarked(false, goodCall, '2026-12-14', dayOf)).toBe(true)
    expect(calendarWord(true, false, goodCall, '2026-12-14', dayOf)).toBe('Good')
  })
  it('another day: the calendar\'s own rule, as before', () => {
    expect(calendarMarked(true, flatCall, '2026-12-16', dayOf)).toBe(true)
    expect(calendarWord(true, false, flatCall, '2026-12-16', dayOf)).toBe('Flat to a little')
    expect(calendarWord(false, true, flatCall, '2026-12-16', dayOf)).toBeNull()
  })
  it('the calendar page reads it', () => {
    const page = readFileSync('src/components/CalendarPage.tsx', 'utf8')
    expect(page).toContain('calendarWord(pickedDay.forecast')
    expect(page).toContain('useSkyCalls(useBriefing(venue, timeZone, openedAt, true), venue, openedAt, timeZone)')
  })
})
