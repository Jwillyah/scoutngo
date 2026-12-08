import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { WIND_DIAL_INLAND, WIND_PAGE_OLD_FIRST, WIND_TAB_DATA_PAGE } from '../src/config/flags.ts'
import { dialShown } from '../src/core/windDial.ts'
import { detailSwitch } from '../src/lib/detailTabs.ts'

/*
 * SIMPLE-5 addendum 4, E2: "Wind: keep Map + Charts, ONE Charts page". The
 * Surf · Tide · Wind · Buoys tabs' Wind opened its own "Data" page (the Wind
 * page v2) while the home's Wind tile opened Map | Charts: two data pages for
 * one wind. Now the tab opens the same Wind page on Charts, and Back returns
 * to the tab it came from; the compass circle is drawn only at a real beach.
 */
describe('E2 · one Wind page', () => {
  it('the flags that bring the old ways back are off', () => {
    expect(WIND_TAB_DATA_PAGE).toBe(false)
    expect(WIND_PAGE_OLD_FIRST).toBe(false)
    expect(WIND_DIAL_INLAND).toBe(false)
  })

  it('the tabs’ Wind opens Charts, with Back to the page it was tapped on', () => {
    expect(detailSwitch('wind', 'surf', false)).toEqual({ kind: 'wind-charts', back: 'surf' })
    expect(detailSwitch('wind', 'tides', false)).toEqual({ kind: 'wind-charts', back: 'tides' })
    expect(detailSwitch('wind', 'buoys', false)).toEqual({ kind: 'wind-charts', back: 'buoys' })
  })

  it('the other tabs are pages, the Tide tab the one Tide page', () => {
    expect(detailSwitch('surf', 'tides', false)).toEqual({ kind: 'page', page: 'surf' })
    expect(detailSwitch('tide', 'surf', false)).toEqual({ kind: 'page', page: 'tides' })
    expect(detailSwitch('buoys', 'surf', false)).toEqual({ kind: 'page', page: 'buoys' })
  })

  it('with the old flag on, Wind is the v2 page again; on that page its own tab stays put', () => {
    expect(detailSwitch('wind', 'surf', true)).toEqual({ kind: 'page', page: 'wind' })
    expect(detailSwitch('wind', 'wind', false)).toEqual({ kind: 'page', page: 'wind' })
  })

  it('the planner routes the tabs through detailSwitch and opens Charts over the map', () => {
    const src = readFileSync('src/components/PlanMode.tsx', 'utf8')
    expect(src).toMatch(/const to = detailSwitch\(id, page, WIND_TAB_DATA_PAGE \|\| WIND_PAGE_OLD_FIRST\)[\s\S]{0,200}setMapFrom\(to\.back\)\s*openWind\('charts'\)/)
    expect(src).not.toContain("onSwitch: (id: DetailId) => setPage(id === 'tide' ? 'tides' : id)")
  })

  it('the compass circle only at a real beach (a facing read from the sea), never inland or while asking', () => {
    expect(dialShown(118, false)).toBe(true)
    expect(dialShown(0, false)).toBe(true)
    expect(dialShown(null, false)).toBe(false)
    expect(dialShown(Number.NaN, false)).toBe(false)
    expect(dialShown(null, true)).toBe(true)
    const src = readFileSync('src/components/WindPageV2.tsx', 'utf8')
    /* Both places the circle is drawn ask dialShown first. */
    expect(src.match(/<Dial /g)?.length).toBe(2)
    expect(src.match(/dialShown\(face, WIND_DIAL_INLAND\)/g)?.length).toBe(2)
  })
})
