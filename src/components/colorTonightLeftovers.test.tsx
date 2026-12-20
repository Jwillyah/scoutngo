import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { rankSpots, scoreGrid, type PointSky, type SpotIn } from '../core/bestSky.ts'
import { colorEvent, colorMapTop, oneSkyCall } from '../core/oneSkyCall.ts'
import { formatClock } from '../core/timezone.ts'
import type { BestSky } from '../lib/useBestSky.ts'
import { BestSkyList } from './BestSkyList.tsx'
import { BestSkyMap } from './BestSkyMap.tsx'
import { BestSkySpot } from './BestSkySpot.tsx'
import { spotMarkSvg } from '../core/spotMark.ts'

/*
 * SIMPLE-8d-1, 3.6 (8d-1b, 3.1): THE FIXES LEFT FROM BEFORE, on Color tonight
 * and the Sky page.
 *   one color window time   the three pages said the sun's-clock window
 *                           (useBestSky nextColorEvent) while the Sky page said
 *                           the call's (fireOutlook lookWindow)
 *   one title               "Color tonight" turned "Where's the color?" on a swipe
 *   one marker style        you: dot and ring on the map, a blue ring on the
 *                           list, a white triangle on the spot page
 *   underline only links    the More details section kept the old button's
 *                           underline (sky.css .spage__more), so all its text was
 *                           underlined
 * The thin cloud band's words are tests/skyScene.test.ts's.
 */
let readFileSync: (p: string, e: string) => string = () => ''
beforeAll(async () => {
  const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (p: string, e: string) => string }
  readFileSync = fs.readFileSync
})

const TZ = 'America/New_York'
const VB = { lat: 36.85, lon: -75.98 }
const AZ = 241
const points: PointSky[] = []
for (let i = -2; i <= 2; i += 1) for (let j = -2; j <= 2; j += 1) points.push({ lat: VB.lat + i * 0.05, lon: VB.lon + j * 0.05, low: 10, mid: 100, high: 0 })
const grid = scoreGrid(points, AZ)
const spots: SpotIn[] = [{ id: 'lynnhaven', name: 'Lynnhaven Inlet', at: { lat: 36.91, lon: -76.09 }, facing: 300, openDeg: 60, water: true, silhouette: null }]
const ranked = rankSpots(grid, spots, AZ, VB)
const sunClock = { kind: 'sunset' as const, at: new Date('2026-12-14T21:48:00Z'), azimuth: AZ, colorFrom: new Date('2026-12-14T21:42:00Z'), colorTo: new Date('2026-12-14T22:04:00Z'), peak: new Date('2026-12-14T21:53:00Z'), setUp: new Date('2026-12-14T21:32:00Z'), dark: null }
/* The call's window, as the Sky page says it: 4:39–4:58 PM. */
const read = { colorFrom: new Date('2026-12-14T21:39:00Z'), colorTo: new Date('2026-12-14T21:58:00Z'), setUp: new Date('2026-12-14T21:29:00Z') }
const some = oneSkyCall({ call: 'Maybe', agree: 2, of: 5 })
const NOW = new Date('2026-12-14T19:00:00Z')
const clock = (d: Date) => formatClock(d, TZ)

describe('one color window: the call\'s, on every page', () => {
  it('the call has a window: it is the event\'s, set up and peak with it', () => {
    const ev = colorEvent(sunClock, read)
    expect([clock(ev.colorFrom), clock(ev.colorTo), clock(ev.setUp)]).toEqual([clock(read.colorFrom), clock(read.colorTo), clock(read.setUp)])
    expect(ev.peak >= ev.colorFrom && ev.peak <= ev.colorTo).toBe(true)
  })
  it('no window in the call: the sun\'s clock, as before', () => {
    expect(colorEvent(sunClock, { colorFrom: null, colorTo: null })).toBe(sunClock)
    expect(colorEvent(sunClock, null)).toBe(sunClock)
  })
  it('the map, the list and the spot page all say it', () => {
    const sky: BestSky = { status: 'ok', event: colorEvent(sunClock, read), grid, ranked, here: grid[12], asked: 1, satAt: null, satAsked: false, drift: null }
    const top = colorMapTop(some, ranked)
    const span = `${clock(read.colorFrom)}–${clock(read.colorTo)}`
    const list = renderToStaticMarkup(<BestSkyList venue={VB} placeName="Virginia Beach" radius={15} sky={sky} top={top} call={some} miles timeZone={TZ} now={NOW} chosen={top[0] ?? null} onPick={() => {}} onRadius={() => {}} onShowOnMap={() => {}} />)
    expect(list).toContain(`color ${span}`)
    const spot = renderToStaticMarkup(<BestSkySpot venue={VB} sky={sky} chosen={ranked[0]} call={some} none="" miles timeZone={TZ} now={NOW} onShowOnMap={() => {}} />)
    expect(spot).toContain(span)
    expect(readFileSync('src/components/BestSkyPage.tsx', 'utf8')).toContain('event: ev === null ? null : colorEvent(ev, readForEvent(one, ev))')
  })
})

describe('one title, one mark for you', () => {
  it('the page keeps its title on every swipe', () => {
    const src = readFileSync('src/components/BestSkyPage.tsx', 'utf8')
    expect(src).not.toContain(": \"Where's the color?\"")
    expect(src).toContain("const title = ev === null ? 'Color tonight' : `Color ${when}`")
  })
  it('the map, the list and the spot page draw you with the same dot and ring', () => {
    const sky: BestSky = { status: 'ok', event: sunClock, grid, ranked, here: grid[12], asked: 1, satAt: null, satAsked: false, drift: null }
    const top = colorMapTop(some, ranked)
    const map = renderToStaticMarkup(<BestSkyMap venue={VB} radius={15} sky={sky} top={top} call={some} miles timeZone={TZ} onPick={() => {}} onRadius={() => {}} />)
    const list = renderToStaticMarkup(<BestSkyList venue={VB} placeName="Virginia Beach" radius={15} sky={sky} top={top} call={some} miles timeZone={TZ} now={NOW} chosen={null} onPick={() => {}} onRadius={() => {}} onShowOnMap={() => {}} />)
    const spot = renderToStaticMarkup(<BestSkySpot venue={VB} sky={sky} chosen={ranked[0]} call={some} none="" miles timeZone={TZ} now={NOW} onShowOnMap={() => {}} />)
    for (const html of [map, list, spot]) expect(html).toContain('data-spot-mark')
    expect(spot).not.toContain('bsky__youmark')
  })
})

describe('underline only real links', () => {
  it('the More details section carries no underline', () => {
    const css = readFileSync('src/styles/sky.css', 'utf8')
    const blocks = [...css.matchAll(/\.spage__more\s*\{([^}]*)\}/g)].map((m) => m[1])
    expect(blocks.length).toBeGreaterThan(0)
    for (const b of blocks) expect(b).not.toMatch(/text-decoration[^;]*underline/)
  })
})

/*
 * THE BROWN STRIP (SIMPLE-8d-1c 3). Color tonight is a night page (PageShell
 * ground "night") laid over the home, whose SkyGlass stays mounted and sets
 * --sky-foot; html:has(.skyglass.skyglass):not(:has(.mode-plan)) then painted
 * the document under the page's bottom safe area the home's sky foot.
 */
describe('the brown strip', () => {
  it('a night page with no sky of its own paints the document its own ground, after the sky-foot rule', () => {
    const css = readFileSync('src/styles/look-d.css', 'utf8')
    const sky = css.indexOf('html:has(.skyglass.skyglass):not(:has(.mode-plan)) body {')
    const own = css.indexOf('html:has(.dpage.home--night:not(:has(.skyglass))) body {')
    expect(sky).toBeGreaterThan(0)
    expect(own).toBeGreaterThan(sky)
    expect(css.slice(own, own + 120)).toContain('background: var(--d-night-low)')
  })
  it('its selector weighs as much as the sky-foot rule, so being later wins', () => {
    /* (ids, classes and pseudo-classes, types); :has() and :not() weigh their argument. */
    const weigh = (sel: string): number => {
      const cls = (sel.match(/\.[\w-]+/g) ?? []).length + (sel.match(/:(?!has|not)[\w-]+/g) ?? []).length
      return cls * 100 + (sel.match(/^html/) ? 1 : 0)
    }
    expect(weigh('html:has(.dpage.home--night:not(:has(.skyglass)))')).toBeGreaterThanOrEqual(weigh('html:has(.skyglass.skyglass):not(:has(.mode-plan))'))
  })
  it('Color tonight is that page: a night ground, no SkyGlass', () => {
    const src = readFileSync('src/components/BestSkyPage.tsx', 'utf8')
    expect(src).toContain('ground="night"')
    expect(src).not.toContain('<SkyGlass')
  })
})

/* SIMPLE-8d-1c 3: WHY HERE's "you" sat centred on x 244, its "y" under the mark at 230 (half size, 7.5 px out). */
describe('the "you" mark clears its word', () => {
  it('the label starts past the mark\'s rim, anchored at its start', () => {
    const sky: BestSky = { status: 'ok', event: sunClock, grid, ranked, here: grid[12], asked: 1, satAt: null, satAsked: false, drift: null }
    const spot = renderToStaticMarkup(<BestSkySpot venue={VB} sky={sky} chosen={ranked[0]} call={some} none="" miles timeZone={TZ} now={NOW} onShowOnMap={() => {}} />)
    const g = spot.match(/<g transform="translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+)\)"><g class="bsky__you"/)
    const t = spot.match(/<text x="([\d.]+)" y="[\d.]+" class="([^"]+)" data-you-label/)
    expect(g).not.toBeNull()
    expect(t).not.toBeNull()
    const e = spotMarkSvg().edge
    const rim = Number(g![1]) + (e.x + e.w + e.stroke / 2) * Number(g![3])
    expect(Number(t![1])).toBeGreaterThanOrEqual(rim + 2)
    expect(t![2]).toContain('bsky__plab--start')
    expect(readFileSync('src/styles/bestsky-spot.css', 'utf8')).toMatch(/\.bsky__plab--start \{\s*text-anchor: start;/)
  })
})
