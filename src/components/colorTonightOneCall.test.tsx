import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { rankSpots, scoreGrid, type PointSky, type SpotIn } from '../core/bestSky.ts'
import { colorWords } from '../core/homeDay.ts'
import { colorMapTop, colorMapWords, oneSkyCall, readForEvent } from '../core/oneSkyCall.ts'
import { SPOT_MARK, spotMarkSvg } from '../core/spotMark.ts'
import { skyStep } from '../core/skyStep.ts'
import type { BestSky } from '../lib/useBestSky.ts'
import { BestSkyMap } from './BestSkyMap.tsx'

/*
 * SIMPLE-8c, 8 (11 Dec): ONE SKY COLOR CALL FOR THE EVENING. The home's Sky
 * tile said "Some color ●●●○○" while Color tonight's map said "Flat to a
 * little anywhere within 60 mi". The tile and the Sky page read the one sky
 * call (skyStep of its read); the map read its grid's own score bands
 * (src/core/bestSky.ts). Here a grid that scores Little everywhere (a lid of
 * mid cloud, 100%) beside a call of Maybe: the two words the phone showed.
 * Now all three say the call's word, through src/core/oneSkyCall.ts.
 */
let readFileSync: (p: string, e: string) => string = () => ''
beforeAll(async () => {
  const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (p: string, e: string) => string }
  readFileSync = fs.readFileSync
})

const VB = { lat: 36.85, lon: -75.98 }
const SUNSET_AZ = 241
/* A 5 x 5 grid round the spot under a full mid deck: nothing for the sun to light, no gap. */
const points: PointSky[] = []
for (let i = -2; i <= 2; i += 1) for (let j = -2; j <= 2; j += 1) points.push({ lat: VB.lat + i * 0.05, lon: VB.lon + j * 0.05, low: 10, mid: 100, high: 0 })
const grid = scoreGrid(points, SUNSET_AZ)
const spots: SpotIn[] = [{ id: 'rudee', name: 'Rudee Inlet', at: { lat: 36.83, lon: -75.97 }, facing: 240, openDeg: 60, water: true, silhouette: null }]
const ranked = rankSpots(grid, spots, SUNSET_AZ, VB)
/* The call's read: Maybe, the models split (the step rule: Maybe is 3). */
const read = { call: 'Maybe' as const, agree: 1, of: 3 }
const event = { kind: 'sunset' as const, at: new Date('2026-12-11T21:48:00Z'), azimuth: SUNSET_AZ, colorFrom: new Date('2026-12-11T21:42:00Z'), colorTo: new Date('2026-12-11T22:04:00Z'), peak: new Date('2026-12-11T21:53:00Z'), setUp: new Date('2026-12-11T21:32:00Z'), dark: null }
const sky: BestSky = { status: 'ok', event, grid, ranked, here: grid[12], asked: 1, satAt: null, satAsked: false, drift: null }

describe('the two sources the phone showed side by side', () => {
  it('the grid says Little everywhere (the map\'s "Flat to a little") while the call says Some color', () => {
    expect(grid.every((g) => g.word === 'Little')).toBe(true)
    expect(ranked.every((r) => r.word === 'Little')).toBe(true)
    expect(skyStep(read)).toBe(3)
    expect(colorWords(read)).toBe('Some color')
  })
})

describe('one selector, three readers', () => {
  const call = oneSkyCall(read)
  it('the selector: the call\'s step, word and dots', () => {
    expect(call).toEqual({ step: 3, word: 'Some color', dots: '●●●○○' })
    expect(oneSkyCall(null)).toEqual({ step: null, word: null, dots: null })
  })
  it('the home\'s Sky tile and the Sky page read it (colorWords, the tile\'s step)', () => {
    expect(colorWords(read)).toBe(call.word)
    const home = readFileSync('src/components/TileHome.tsx', 'utf8')
    expect(home).toContain('step: oneSkyCall(call.read).step')
    const day = readFileSync('src/core/homeDay.ts', 'utf8')
    expect(day).toContain('return oneSkyCall(read).word')
    const page = readFileSync('src/components/SkyPage.tsx', 'utf8')
    expect(page).toContain('call={oneSkyCall(read)}')
  })
  it('Color tonight says the call here, never "Flat to a little" against it', () => {
    const said = colorMapWords(call, colorMapTop(call, ranked), 'Flat to a little', 60, true)
    expect(said.best).toBeNull()
    expect(said.none).toBe('Some color here ●●●○○ · no better spot within 60 mi')
    expect(said.you).toBe('some color here')
    const html = renderToStaticMarkup(<BestSkyMap venue={VB} radius={60} sky={sky} top={colorMapTop(call, ranked)} call={call} miles timeZone="America/New_York" onPick={() => {}} onRadius={() => {}} />)
    expect(html).toContain('Some color here ●●●○○ · no better spot within 60 mi')
    expect(html).toContain('You · some color here')
    expect(html).not.toContain('Flat to a little')
    for (const f of ['src/components/BestSkyPage.tsx', 'src/components/SkyGlassParts.tsx']) expect(readFileSync(f, 'utf8'), f).toMatch(/colorMapTop\(call, /)
  })
  it('the map names a spot Best only at the call\'s step or above', () => {
    const good = { ...ranked[0], word: 'Likely' as const, score: 0.6 }
    const some = { ...ranked[0], word: 'Possible' as const, score: 0.3 }
    expect(colorMapWords(oneSkyCall({ call: 'Go', agree: 3, of: 3 }), [some], null, 15, true).best).toBeNull()
    expect(colorMapWords(oneSkyCall(read), [good], null, 15, true).best?.word).toBe('Likely')
    expect(colorMapTop(oneSkyCall({ call: 'Go', agree: 3, of: 3 }), [good, some]).map((r) => r.word)).toEqual(['Likely'])
  })
  it('no call: the grid\'s own words, as before', () => {
    expect(colorMapWords(oneSkyCall(null), [], 'Flat to a little', 15, true)).toMatchObject({ best: null, none: 'Flat to a little anywhere within 15 mi', you: 'flat to a little here' })
  })
  it('the call speaks for Color tonight\'s event only when it is the same event (within 30 min)', () => {
    const calls = { sunrise: null, sunset: { event: new Date(event.at.getTime() + 10 * 60_000), read } }
    expect(readForEvent(calls, event)).toBe(read)
    expect(readForEvent({ ...calls, sunset: { event: new Date(event.at.getTime() + 31 * 60_000), read } }, event)).toBeNull()
    expect(readForEvent(calls, { kind: 'sunrise', at: event.at })).toBeNull()
  })
})

describe("Color tonight's You is the planner's dot and ring (SIMPLE-8c, 8)", () => {
  it('one shape: the planner\'s .pin--venue::before is the SPOT_MARK the SVG draws', () => {
    const css = readFileSync('src/styles/app.css', 'utf8')
    const ring = /\n\.pin--venue::before \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(ring).toContain(`width: ${SPOT_MARK.size}px`)
    expect(ring).toContain(`border: ${SPOT_MARK.border}px solid var(--white)`)
    expect(ring).toContain(SPOT_MARK.radius * 2 === SPOT_MARK.size ? 'border-radius: 50%' : `border-radius: ${SPOT_MARK.radius}px`)
    expect(ring).toContain(`var(--white) 0 ${SPOT_MARK.dot}px`)
    expect(ring).toContain(`0 0 0 ${SPOT_MARK.edge}px`)
  })
  it('the map draws the ring and the dot centred on you, and no square', () => {
    const call = oneSkyCall(read)
    const html = renderToStaticMarkup(<BestSkyMap venue={VB} radius={15} sky={sky} top={[]} call={call} miles timeZone="America/New_York" onPick={() => {}} onRadius={() => {}} />)
    const mark = /<g class="bsky__you" transform="translate\(([-\d.]+) ([-\d.]+)\)" data-spot-mark="true"[^>]*>(.*?)<\/g>/.exec(html)
    expect(mark).not.toBeNull()
    const s = spotMarkSvg()
    expect(mark?.[3]).toContain(`<rect class="spotmark__ring" x="${s.ring.x}" y="${s.ring.y}" width="${s.ring.w}" height="${s.ring.w}" rx="${s.ring.rx}" stroke-width="${SPOT_MARK.border}"`)
    expect(mark?.[3]).toContain(`<circle class="spotmark__dot" r="${SPOT_MARK.dot}"`)
    /* The old mark: an 18 px rounded square, rx 5, filled blue. */
    expect(html).not.toMatch(/<rect[^>]*width="18" height="18" rx="5"/)
  })
})
