/*
 * POLISH-3 1 and 2, read from the files themselves (src/components/polish3Home.test.tsx draws them).
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

describe('POLISH-3 1: the Surf home\'s third row', () => {
  it('the home puts the two tiles in the empty third row of the Surf home only, the tiles\' own grid', () => {
    const src = readFileSync('src/components/TileHome.tsx', 'utf8')
    expect(src).toMatch(/const surfRow = surfMode && !shootMode && rowsLeft >= 1/)
    expect(src).toMatch(/<HomeBuoyTile read=\{surf\} sea=\{surf\.sea\}/)
    expect(src).toMatch(/<HomeCamsTile spot=\{surf\.spot \?\? venue\}/)
  })
})

describe('POLISH-3 1: the big Map button is the home\'s one way to the map', () => {
  it('no "map ›" on the Weather, Wind or Sky tile', () => {
    const src = readFileSync('src/components/TileHome.tsx', 'utf8')
    expect(src).not.toContain("words: 'map ›'")
    expect(src).not.toContain('MapHintTag')
    expect(src).not.toContain("onOpen('clouds-map')")
    expect(src).not.toContain('data-weather-map="radar"')
    expect(readFileSync('src/styles/home-tiles.css', 'utf8')).not.toContain('.htile__maphint')
  })
})

describe('POLISH-3 1: the Sky tile keeps its last call', () => {
  it('an answer with no call never covers the last call shown on this phone', () => {
    expect(readFileSync('src/components/TileHome.tsx', 'utf8')).toMatch(/sky: \{ live: skyPart, settled: skySettled, valid: skyLive, dataAt: freshOf\.sky\.dataAt, empty: \(d: SkyPart \| null\) => d === null \|\| d\.step == null \}/)
  })
})

describe('POLISH-3 1: the Wind tile keeps its time words on a short tile', () => {
  it('the hour words are not hidden at 48 px any more; they go only under 2rem, and the arrows leave both rows room', () => {
    const css = readFileSync('src/styles/home-tiles.css', 'utf8')
    expect(css).not.toMatch(/@container \(max-height: 3rem\) \{\s*\.hpic__windowt,\s*\.hpic__arrowat \{\s*display: none/)
    expect(css).toMatch(/@container \(max-height: 2rem\) \{\s*\.hpic__arrowat \{\s*display: none;/)
    expect(css).toMatch(/calc\(100cqh - 2 \* var\(--text-xs\) - 1px\)/)
  })
})

describe('POLISH-3 1: an NWS day is said on the Surf page\'s day', () => {
  it('the Surf page\'s day says it', () => {
    const glass = readFileSync('src/components/SurfGlass.tsx', 'utf8')
    expect(glass).toMatch(/const dayNws = dayAlertLine\(strip\.days\[dayIndex\]\?\.advisories \?\? \[\]\)/)
    expect(glass).toMatch(/data-day-nws/)
  })
})

describe('POLISH-3 2: the strip\'s words never break or truncate', () => {
  it('the size wears the colour, the name and the chip stay on one line', () => {
    expect(readFileSync('src/styles/surf-quality.css', 'utf8')).toMatch(/\.hweek__size\[data-sq\] \{\s*color: var\(--sq\);/)
    const css = readFileSync('src/styles/surf-week-strip.css', 'utf8')
    expect(css).toMatch(/\.hweek__name \{[^}]*white-space: nowrap;/)
    expect(css).toMatch(/\.hweek__best \{[^}]*white-space: nowrap;/)
  })
})
