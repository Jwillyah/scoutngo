import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { labelFits, labelHalfWidth } from '../core/timeBarLabels.ts'
import { TimeBar } from './TimeBar.tsx'

/*
 * THE PLANNER MAP IS THE WEATHER MAP'S LOOK (Batch SIMPLE-8b, 1.2). A reskin:
 * the engine's numbers are held by tests/plannerGolden.test.ts; this holds the
 * look. The time bar's hour labels are whole or hidden ("AM" and "1 P" were
 * cut at the strip's ends), the past on it is shaded with a line at now, the
 * spot's mark is the Weather map's dot and ring centred on the spot, the
 * satellite is the Weather map's dark one, and the chip row's wind at now is
 * the home's one number.
 */
const NY = 'America/New_York'
/* Read as text the way src/components/layerMarker.test.tsx does: this tsconfig has no node types. */
let readFileSync: (p: string, e: string) => string = () => ''
beforeAll(async () => {
  const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (p: string, e: string) => string }
  readFileSync = fs.readFileSync
})
const WIDTH = 360 // TimeBar's width before a ResizeObserver reports one (jsdom has none)

/** Every hour label the bar renders, with where it lands in the strip and whether it is shown. */
function labels(at: Date) {
  const html = renderToStaticMarkup(<TimeBar at={at} lat={36.84} lon={-75.97} timeZone={NY} moon={false} onAt={() => {}} onReset={() => {}} />)
  const slide = Number(/<g transform="translate\((-?[\d.]+) 0\)"/.exec(html)?.[1])
  expect(Number.isFinite(slide)).toBe(true)
  return [...html.matchAll(/<text x="([-\d.]+)"[^>]*data-tick-x="[-\d.]+"( style="visibility:hidden")?[^>]*>([^<]+)<\/text>/g)].map((m) => ({ x: Number(m[1]) + slide, shown: m[2] === undefined, text: m[3] }))
}

describe('the planner map, reskinned (SIMPLE-8b 1.2)', () => {
  it('no hour label is ever cut by the strip ends: whole, or hidden', () => {
    let hidden = 0
    let shown = 0
    /* Every 7 minutes across a day, so labels land at every distance from both ends. */
    for (let t = Date.parse('2026-10-29T10:00:00Z'); t < Date.parse('2026-10-30T10:00:00Z'); t += 7 * 60_000) {
      for (const l of labels(new Date(t))) {
        const half = labelHalfWidth(l.text)
        const inside = l.x - half >= 0 && l.x + half <= WIDTH
        if (l.shown) {
          shown += 1
          expect(inside, `${l.text} at ${l.x.toFixed(1)} is cut`).toBe(true)
        } else if (l.x > -half && l.x < WIDTH + half) hidden += 1
      }
    }
    /* The check can fail: labels did reach the ends and were hidden there, and most were shown. */
    expect(hidden).toBeGreaterThan(10)
    expect(shown).toBeGreaterThan(hidden)
  })

  it('labelFits: whole inside the strip with 2 px either side', () => {
    expect(labelFits(180, '12 PM', 360)).toBe(true)
    expect(labelFits(4, '10 AM', 360)).toBe(false)
    expect(labelFits(356, '1 PM', 360)).toBe(false)
  })

  it('the past is shaded and now has its line', () => {
    const html = renderToStaticMarkup(<TimeBar at={new Date()} lat={36.84} lon={-75.97} timeZone={NY} moon={false} onAt={() => {}} onReset={() => {}} />)
    expect(html).toContain('data-past')
    expect(html).toContain('data-now-line')
    /* The bar's own Now pill stays (scripts/audit-surface.mjs). */
    expect(html).toMatch(/class="tbar__reset"[^>]*>Now<\/button>/)
  })

  it("the spot's mark is the Weather map's dot and ring, centred on the spot", () => {
    const map = readFileSync('src/components/MapView.tsx', 'utf8')
    expect(map).toMatch(/makeMarkerElement\('pin pin--venue'\)[\s\S]{0,300}anchor: 'center'/)
    const css = readFileSync('src/styles/app.css', 'utf8')
    const rule = /\n\.pin--venue \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(rule).not.toContain('clip-path')
    /* A 44 px box for the thumb, the ring drawn 26 px inside it (small enough not to read as a building's detail: scripts/audit-buildings.mjs). */
    expect(rule).toContain('width: 44px')
    expect(rule).toContain('background: transparent')
    const ring = /\n\.pin--venue::before \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(ring).toContain('width: 26px')
    expect(ring).toContain('border: 3px solid var(--white)')
    /* SIMPLE-8c, 1.3: round, the Weather map's marker's ring exactly (one marker on every layer and the planner). */
    expect(ring).toContain('border-radius: 50%')
    const wm = readFileSync('src/styles/weathermap.css', 'utf8')
    const dot = /\n\.lmark--dot \.lmark__ring \{([^}]*)\}/.exec(wm)?.[1] ?? ''
    for (const k of ['width: 26px', 'height: 26px', 'border: 3px solid var(--white)', 'border-radius: 50%']) expect(dot).toContain(k)
  })

  it("the planner map's satellite is the Weather map's dark one, under building zoom only", () => {
    const plan = readFileSync('src/components/PlanMode.tsx', 'utf8')
    expect(plan).toContain('groundDark={!weatherMapOn}')
    const map = readFileSync('src/components/MapView.tsx', 'utf8')
    /* Jwilly, 10 Dec: no dark ground at building zoom. The rain's paint under BUILDINGS_MIN_ZOOM, the plain photo from it in; the rain keeps its own. */
    expect(map).toContain('if (radarMs === null && groundDark) {')
    expect(map).toContain("m.setPaintProperty(id, 'raster-brightness-max', ['step', ['zoom'], UNDER_RAIN_PAINT['raster-brightness-max'], BUILDINGS_MIN_ZOOM, PLAIN_IMAGERY_PAINT['raster-brightness-max']])")
    expect(map).toContain("m.setPaintProperty(id, 'raster-saturation', ['step', ['zoom'], UNDER_RAIN_PAINT['raster-saturation'], BUILDINGS_MIN_ZOOM, PLAIN_IMAGERY_PAINT['raster-saturation']])")
    expect(map).toContain('const paint = radarMs === null ? PLAIN_IMAGERY_PAINT : UNDER_RAIN_PAINT')
  })

  it("the chip row's wind at now is the home's one number (windAt, the station-leaned briefing)", () => {
    const plan = readFileSync('src/components/PlanMode.tsx', 'utf8')
    const chips = plan.slice(plan.indexOf('const chips: Chip[] = useMemo'), plan.indexOf('const skyBand = goesBandFor'))
    /* SIMPLE-8d-1c, 2: through src/lib/planChips.ts chipWindNow, which is windAt (src/lib/planChips.test.tsx). */
    expect(chips).toMatch(/const homeWind = atNow && [^\n]*chipWindNow\(briefWx\.wx, new Date\(\), stationObs\)/)
    expect(chips).toContain('const groundWind = homeWind?.mps ?? wind?.speedMps ?? null')
    /* One sky word: the home's word for the spot at now (src/lib/skyWordNow.ts). */
    expect(chips).toContain('skyWordNowFor(venue)')
    /* Off wind mode the briefing is only read when the home's answer is already held, never asked by the map (scripts/audit-weather.mjs's budget of five). */
    expect(plan).toContain('if (!windMode && weatherFetchedAt(briefWindUrl(venue)) === null) return')
    expect(plan).toContain('void fetchBriefWind(venue, windMode ? {} : { maxAgeMs: KEEP_MS })')
  })
})
