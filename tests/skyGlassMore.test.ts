import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * SIMPLE-7, S2.10: on the Sky Glass page, Sunset / Sunrise keep no rows of
 * their own; the light rows, the why lines (with the opposite sky) and the
 * drawing move into More details, before its window line, the cross-section
 * strip and the cloud lines. The page's order: src/components/skyGlassPage.test.tsx.
 */
const order = (src: string, marks: string[]) => {
  const at = marks.map((m) => src.indexOf(m))
  marks.forEach((m, i) => expect(at[i], m).toBeGreaterThan(-1))
  for (let i = 1; i < at.length; i += 1) expect(at[i], `${marks[i - 1]} before ${marks[i]}`).toBeGreaterThan(at[i - 1])
}

describe('Sky › Sunset / Sunrise, More details', () => {
  it('More details holds the light rows, the why lines and the drawing (moved, not dropped)', () => {
    const src = readFileSync('src/components/SkyPage.tsx', 'utf8')
    const glass = src.slice(src.indexOf('if (SKY_GLASS_PAGE) {\n      /*\n       * SIMPLE-7, S2.10 (mockup sky_A.png)'), src.indexOf('    return {\n      hero: {\n        eyebrow: event === null ? word'))
    expect(glass).toContain('rows: [],')
    expect(glass).toContain('after: moreOpen ? moreSection(kind, { rows: lightRows, why: callWhy(true), picture }) : undefined')
    const more = src.slice(src.indexOf('function moreSection('), src.indexOf('function nightView('))
    order(more, ['moved.rows.map', '{moved.why}', '{moved.picture}', 'details.window', 'show="strip"', 'details.why.map'])
  })
})

describe('one sky engine: the home, the Weather page and the Sky page (S2.9 item 3)', () => {
  it('the home draws W1\'s engine, fed as the Sky page feeds it; the old drawing behind its flag', () => {
    const home = readFileSync('src/components/TileHome.tsx', 'utf8')
    expect(home).toMatch(/const glassSky = useSkyGlassNow\(venue, now, at\('weather_code', now\), cover, cond\?\.word \?\? null\)/)
    expect(home).toMatch(/HOME_SKY_GLASS \? <SkyGlass scene=\{glassSky\} \/> : <LiveSkyDraw sky=\{live\} \/>/)
    const sky = readFileSync('src/components/SkyPage.tsx', 'utf8')
    expect(sky).toMatch(/\{SKY_GLASS_PAGE \? \(\s*<>\s*<SkyGlass scene=\{glass\} \/>\s*\{pageKids\}/)
  })
  it('7 Dec 4:44 PM near Norfolk, partly cloudy: warm (golden), never the grey of a deck; sun first, clouds second', async () => {
    const { skyGlassAt } = await import('../src/lib/useSkyGlassNow.ts')
    const at = new Date(Date.UTC(2026, 11, 7, 21, 44))
    const s = skyGlassAt({ lat: 36.85, lon: -76.29 }, at, 2, { low: 20, mid: 30, high: 60 }, 'Partly cloudy')
    expect(s.band).toBe('golden')
    const night = skyGlassAt({ lat: 36.85, lon: -76.29 }, new Date(Date.UTC(2026, 11, 8, 2, 30)), 0, { low: 0, mid: 0, high: 0 }, 'Clear')
    expect(night.band).toBe('night')
    expect(night.stars.count).toBeGreaterThan(0)
  })
})

/* SIMPLE-8: the Now tab's Rare light row is the door to the week's list (the map's status line opens it). */
describe('the Rare light row on Now', async () => {
  const { rareRowShown } = await import('../src/core/skyNow.ts')
  it('shown when a rare light fires now', () => expect(rareRowShown(true, [])).toBe(true))
  it('shown when the week holds one ahead, even with nothing now', () => expect(rareRowShown(false, [{}])).toBe(true))
  it('hidden with nothing now and nothing in the week, or the week not read yet', () => {
    expect(rareRowShown(false, [])).toBe(false)
    expect(rareRowShown(false, null)).toBe(false)
    expect(rareRowShown(false, 'loading')).toBe(false)
  })
})
