import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { WIND_CHARTS_MORE, WIND_DIAL_INLAND, WIND_ONE_PAGE, WIND_PAGE_OLD_FIRST, WIND_TAB_DATA_PAGE } from '../src/config/flags.ts'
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
    expect(src).toMatch(/const to = detailSwitch\(id, page, WIND_TAB_DATA_PAGE \|\| WIND_PAGE_OLD_FIRST( \|\| WIND_ONE_PAGE)?\)[\s\S]{0,200}setMapFrom\(to\.back\)\s*openWind\('charts'\)/)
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

/*
 * SIMPLE-8, 4.12 (9 Dec, 8:34 AM): three wind pages were still there (Wind
 * Map | Charts, Surf › Wind with Data | Map and the compass, the old page
 * behind Charts' "More details ›"). Now ONE: Map | Charts, and Surf › Wind is
 * Charts' body in the Surf · Tide · Wind · Buoys shell, the beach first.
 */
describe('4.12 · one Wind page for everyone', () => {
  const plan = readFileSync('src/components/PlanMode.tsx', 'utf8')
  const app = readFileSync('src/App.tsx', 'utf8')
  const tiles = readFileSync('src/components/TileHome.tsx', 'utf8')
  const v2 = readFileSync('src/components/WindPageV2.tsx', 'utf8')
  it('the one page is on, its "More details ›" off (the code kept behind the flag)', () => {
    expect(WIND_ONE_PAGE).toBe(true)
    expect(WIND_CHARTS_MORE).toBe(false)
    expect(readFileSync('src/components/WindCharts.tsx', 'utf8')).toMatch(/onMore=\{WIND_CHARTS_MORE \? onMore : undefined\}/)
  })
  it('Surf › Wind: the tabs\' Wind is the page "wind", which draws the one body with the beach first, no Data | Map, the map icon the Wind map', () => {
    expect(detailSwitch('wind', 'surf', WIND_TAB_DATA_PAGE || WIND_PAGE_OLD_FIRST || WIND_ONE_PAGE)).toEqual({ kind: 'page', page: 'wind' })
    expect(plan).toContain('detailSwitch(id, page, WIND_TAB_DATA_PAGE || WIND_PAGE_OLD_FIRST || WIND_ONE_PAGE)')
    expect(v2).toMatch(/WIND_ONE_PAGE \? <WindPageOne/)
    const one = v2.slice(v2.indexOf('function WindPageOne'), v2.indexOf('function WindPageV2Old'))
    expect(one).toContain('<WindPageBody')
    expect(one).toContain('beachFirst')
    expect(one).toContain('onMap={onWindMap ?? onMap}')
    expect(one).not.toContain('dwind__mode')
  })
  it('the home Wind tile opens the one Wind page in every home mode: one door, no persona in it', () => {
    /* Everything / Surf first: the tile grid; Weather first: the Weather page's tiles; both call the same onOpen('wind'). */
    expect(tiles).toMatch(/<Tile key=\{k\} kind=\{k\}[^\n]*onOpen=\{\(\) => onOpen\(k\)\}/)
    expect(tiles).toMatch(/onTile=\{\(t\) => onOpen\(t\)\}/)
    const door = app.slice(app.indexOf('const tileOpenNow'), app.indexOf('const openWeatherMap'))
    /* POLISH-3 1: the tile opens the Wind page itself (the .dpage--wind page), never the map's wind layer; Back is the home. */
    const wind = door.slice(door.indexOf("case 'wind':"), door.indexOf('return', door.indexOf("case 'wind':")))
    expect(wind).toContain("kind: 'windpage'")
    expect(wind).toContain('setPageFromHome(true)')
    expect(wind).not.toMatch(/openWeatherMap|openWind/)
    expect(door).not.toMatch(/persona/)
    /* PlanMode turns the request into the Wind page (page 'wind'), counted as a page so the map is not mounted under it first. */
    const req = plan.slice(plan.indexOf("cardRequest.kind === 'windpage'"), plan.indexOf("cardRequest.kind === 'windpage'") + 200)
    expect(req).toContain("setPage('wind')")
    expect(plan).toMatch(/PAGE_REQUESTS[^\n]*'windpage'/)
  })
})
