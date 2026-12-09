import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buoyFaceFt, spotStats } from '../src/core/spotSkill.ts'
import { surfBand } from '../src/core/surfCall.ts'
import { surfSizeWords } from '../src/core/surfSizeWords.ts'
import { SURF_SPOTS } from '../src/data/surfSpots.ts'
import { surfNowFrom } from '../src/lib/useSurfNow.ts'
import { loadSurfMorning } from './surfMorning.ts'

/*
 * VIRGINIA BEACH, WED 9 DEC 8:25-8:32 AM (SIMPLE-8, 4.11 and 4.13; a MISS).
 *
 *   ours       home and Surf header "1–2 ft" Poor–Fair (North End, the surf
 *              spot "at North End"); the Surf page's Buoys tab, the same
 *              minute, "≈ 0.2 ft at this beach, forecast ≈ 0.3 ft"
 *   Surfline   North End Flat (0.4 ft)
 *   buoys      44099 0.6 m 13 s from 89-104°, split 0.3 m 12.5 s swell and
 *              0.5 m 8-10 s wind sea; 44100 and 44056 0.7 m 13 s and 9-11 s
 *
 * The fixture (tests/data/surf-mornings/2026-12-09-0907-vb-north-end, kept by
 * scripts/keep-surf-morning.mjs at 9:07 asking the 8 AM hour): the sea and the
 * wind are the CDN's copy (STALE, 3833 s old), what phones in that square got
 * from about 8:03; the buoys are NDBC's files, cut here to the rows stamped by
 * 8:32 AM (13:32Z).
 *
 * WHERE THE 1–2 CAME FROM. Not a floor and not rounding up. The forecast at
 * North End (facing 100°) was 0.84 ft of face; the three buoys agreed, all
 * swell at 13 s, worked to 1.40 (44099), 1.72 (44100) and 1.66 ft (44056) at
 * that beach, and the lean followed them whole (the SIMPLE-7 "follow" rule for
 * agreeing swell): +0.78 ft, centre 1.62, "1–2 ft". The Buoys tab worked the
 * same 44099 reading at the VENUE's facing from the map tiles, about 345° (the
 * bay side): 0.17 ft, forecast 0.26. Two numbers for two beaches on one page.
 * Now the tab reads the surf spot (src/components/SurfGlass.tsx), and under a
 * foot the size is said in words (src/core/surfSizeWords.ts). That the
 * transform reads 0.6 m of 13 s swell as 1.4 ft at North End while Surfline
 * saw 0.4 ft is the miss that is left, logged, not tuned on one morning.
 */
const MORNING = loadSurfMorning('tests/data/surf-mornings/2026-12-09-0907-vb-north-end')
const NOW = new Date('2026-12-09T13:32:00Z')
const NORTH_END = SURF_SPOTS.find((s) => s.id === 'vb-north-end')!
const NONE = spotStats([], NOW.getTime())
const sea = MORNING.seaAt(NORTH_END, { at: NOW })
const read = surfNowFrom(sea, NONE, NOW, 'America/New_York')

describe('VB, 9 Dec 8:32 AM: the fixture is the morning it claims to be', () => {
  it('the sea is the copy phones got; 44099 read 0.6 m at 13 s, its swell 0.3 m 12.5 s', () => {
    const meta = JSON.parse(readFileSync(`${MORNING.dir}/meta.json`, 'utf8')) as { forecast: { marine: { cache: string } } }
    expect(meta.forecast.marine.cache).toBe('STALE')
    expect(MORNING.phonesCopy).toBe(true)
    const b = MORNING.buoyAt('44099', NOW)
    expect(b.waveM).toBe(0.6)
    expect(b.periodS).toBe(13)
    expect(b.split).toMatchObject({ swellM: 0.3, swellS: 12.5 })
  })
})

describe('the cause, in numbers', () => {
  it('the call: forecast 0.84 ft at North End, leaned +0.78 by three agreeing buoys to 1.62: "1–2 ft"', () => {
    const h = read.now!
    expect(h.forecastFt.toFixed(2)).toBe('0.84')
    expect(h.leanFt.toFixed(2)).toBe('0.78')
    expect(h.centerFt.toFixed(2)).toBe('1.62')
    expect(read.week[0].call?.words).toBe('1–2 ft')
  })
  it('the old Buoys tab: the same reading at the venue\'s bay-side facing (345°) is 0.17 ft; at North End\'s 100°, 1.40', () => {
    const b = MORNING.buoyAt('44099', NOW)
    expect(buoyFaceFt(b, 345, sea.factor)?.toFixed(2)).toBe('0.17')
    expect(buoyFaceFt(b, NORTH_END.facing, sea.factor)?.toFixed(2)).toBe('1.40')
  })
})

describe('now: the header and the Buoys tab read one beach', () => {
  it('the Buoys tab\'s "≈ at this beach" (the surf spot\'s facing and factor) falls in the header\'s band', () => {
    const b = MORNING.buoyAt('44099', NOW)
    const tab = buoyFaceFt(b, sea.facing, sea.factor) as number
    const [lo, hi] = surfBand(read.now!.centerFt)
    expect(tab).toBeGreaterThanOrEqual(lo)
    expect(tab).toBeLessThan(hi)
    expect(surfSizeWords(read.now!.centerFt, read.week[0].call?.words)).toBe('1–2 ft')
  })
  it('without the buoys the same morning is under a foot: "Ankle high", never a range', () => {
    const alone = surfNowFrom(MORNING.seaAt(NORTH_END, { buoys: false, at: NOW }), NONE, NOW, 'America/New_York')
    expect(alone.now!.centerFt).toBeLessThan(1)
    expect(surfSizeWords(alone.now!.centerFt, alone.week[0].call?.words)).toBe('Ankle high')
  })
})

describe('the source: one size, one beach', () => {
  const read = (f: string) => readFileSync(f, 'utf8')
  it('the home tile, the Surf header, the menu (nowWords) and the tap-in header say the size through surfSizeWords', () => {
    expect(read('src/components/TileHome.tsx')).toMatch(/text: surfSizeWords\(surf\.week\[0\]\?\.hour\?\.centerFt, surfCall\.words\)/)
    expect(read('src/components/SurfGlass.tsx')).toMatch(/const sizeSaid = surfSizeWords\(read\.week\[0\]\?\.hour\?\.centerFt, call\?\.words\)/)
    expect(read('src/lib/useSurfNow.ts')).toMatch(/nowWords: surfSizeWords\(read\.now\?\.centerFt, surfWords\(read\.now\)\)/)
    expect(read('src/lib/surfTapIn.ts')).toMatch(/surfSizeWords\(hour\?\.centerFt, call\.words\)/)
  })
  it('the Surf page\'s Buoys tab asks and works the surf spot, at its facing', () => {
    const s = read('src/components/SurfGlass.tsx')
    expect(s).toContain('useBuoyPage(spot, ')
    expect(s).toMatch(/<BuoysBody venue=\{spot\}[^>]*facing=\{sea\.facing \?\? buoyPage\.facing\}/)
  })
})
