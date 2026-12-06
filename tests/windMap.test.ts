import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { WIND_PAGE_OLD_FIRST } from '../src/config/flags.ts'

/*
 * Batch SIMPLE-2, Section 5: Wind = the map. The wiring the browser audits
 * (scripts/audit-wind.mjs, audit-map-layers.mjs) replay, held here too, so a
 * refactor that drops a link fails in the unit tests first.
 */
const map = readFileSync(new URL('../src/components/MapView.tsx', import.meta.url), 'utf8')
const plan = readFileSync(new URL('../src/components/PlanMode.tsx', import.meta.url), 'utf8')

describe('the sun and moon lines step aside for a weather layer (5.4)', () => {
  it('the dashed axis through the pin has no azimuth without the lines (it ignored the Sun switch and stayed over the radar)', () => {
    expect(map).toMatch(/const lineAzimuth = !sunLines \? null :/)
  })
  it('the rays, pills and labels read showSun and showArc gated by the same rule', () => {
    expect(map).toMatch(/const showSun = showSunIn && sunLines/)
    expect(map).toMatch(/const showArc = showArcIn && sunLines/)
  })
  it('the plan hands the map the rule for its weather layer, not a copy of it', () => {
    /* Batch SIMPLE-4, Section 2.4: the same rule, widened to the storm layers and to what else is drawn from the pin (src/core/mapLines.ts pinExtrasShown). */
    expect(plan).toMatch(/const extrasShown = pinExtrasShown\(weatherLayer, stormLayersOn\)/)
    expect(plan).toMatch(/sunLines=\{extrasShown\}/)
    expect(plan).not.toMatch(/showSun=\{showSun && weatherLayer/)
  })
})

/* Batch SIMPLE-4, Section 2.4 (src/core/mapLines.ts pinExtrasShown). */
describe('everything drawn from the pin steps aside for any weather layer', () => {
  it('the plan hands the map one answer for the lines, the shadows, the positions and their cones', () => {
    expect(plan).toMatch(/sunLines=\{extrasShown\}/)
    expect(plan).toMatch(/shadowFeatures=\{extrasShown \? shadowFeatures : null\}/)
    expect(plan).toMatch(/shadowPaint=\{extrasShown \? shadowPaint : null\}/)
    expect(plan).toMatch(/plan=\{extrasShown \? visiblePlan : NO_POSITIONS\}/)
    expect(plan).toMatch(/conePlan=\{extrasShown \? conePlan : NO_POSITIONS\}/)
    /* The needle's own shadow draw, which goes around the props while the ruler moves. */
    expect(plan).toMatch(/if \(!extrasOn\.current\) return/)
    expect(plan).toMatch(/extrasOn\.current = extrasShown/)
  })
})

/* Batch SIMPLE-4, Section 2.5 (src/core/markerReadout.ts seaLine, isOffNow). */
describe('the wind readout off now', () => {
  const layer = readFileSync(new URL('../src/components/WindLayerV3.tsx', import.meta.url), 'utf8')
  it('the surf call is asked at the spot at every hour, not only while the one wind now stands for it', () => {
    expect(layer).toMatch(/const surfSpot = spot !== null && centre !== null && distanceMeters\(spot, centre\) <= 3000 \? spot : null/)
    expect(layer).not.toMatch(/surfSpot = headline/)
  })
  it('the sea line is the one rule, and the station line goes off now', () => {
    expect(layer).toMatch(/seaLine\(\{ atSpot: surfSpot !== null, hourCall: surfHere\?\.call \?\? null, dayCall: surfDay, swell \}\)/)
    expect(layer).not.toMatch(/swellLine\(/)
    expect(layer).toMatch(/const offNow = isOffNow\(when, nowAt\)/)
    expect(layer).toMatch(/const stationText = read === null \|\| offNow \? null :/)
  })
})

describe('Wind opens the map (5.1, 5.2)', () => {
  it('the old Wind page is not what Wind opens (flag off: hidden, not deleted)', () => {
    expect(WIND_PAGE_OLD_FIRST).toBe(false)
  })
  it('the wind request is not a page request (a page request keeps the map off screen until a page opens)', () => {
    expect(plan).toMatch(/\.\.\.\(WIND_PAGE_OLD_FIRST \? \['wind'\] : \[\]\)/)
  })
  it('the request opens the wind view on the map', () => {
    expect(plan).toMatch(/cardRequest\.kind === 'wind' && !WIND_PAGE_OLD_FIRST\) \{\s*\/\*[^*]*\*\/\s*openWind\('map'\)/)
  })
  it('opening the wind view: the wind layer, now, the marker on the spot, the sheet down, no page, no 3D', () => {
    /* Batch SIMPLE-5, B3: one opener for the Weather map on any layer; Wind is it on 'wind'. */
    expect(plan).toContain("const openWind = useCallback((v: 'map' | 'charts') => openWeatherNow.current('wind', v), [])")
    /* G7 (addendum 6): a way in (no time given) is now, and held there; only a restore passes a time. */
    const body = plan.slice(plan.indexOf('openWeatherNow.current = (layer, v, at) => {'), plan.indexOf('const openWind = useCallback'))
    for (const step of ['pickWeather(layer)', 'scrubTo(new Date(at ?? Date.now()))', 'pinNow.current = at === undefined','setMarkerAt(null)', "setSheet('peek')", 'setPage(null)', 'setThreeD(false)', 'setCard(HOME)']) expect(body).toContain(step)
  })
  it('Map | Charts only switches the view: no planner, no shoot setup in its handlers', () => {
    const top = plan.slice(plan.indexOf('<div className="windtop"'), plan.indexOf('THE PILL NAMES THE PLACE'))
    expect(top).toContain('onClick={() => setWindView(t.id)}')
    expect(top).not.toMatch(/openPlanner|onShootSetup|setup/i)
    const charts = plan.slice(plan.indexOf('<WindCharts'), plan.indexOf('/>', plan.indexOf('<WindCharts')))
    expect(charts).toContain("onMap={() => setWindView('map')}")
    expect(charts).not.toMatch(/openPlanner|onShootSetup/)
  })
})
