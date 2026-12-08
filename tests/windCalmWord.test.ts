import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { WIND_CALM_WORD_KT, windCalmSide, windSideAt, windSideWords, windTileLine } from '../src/core/homeDay.ts'
import { calmDirection, CALM_MPS } from '../src/core/markerWind.ts'
import { CALM_GLASSY_KT, isCalmGlassy } from '../src/core/surfCall.ts'

/*
 * D1.3, THE CALM WORD (SIMPLE-5 addendum, D1 item 3; done in SIMPLE-7,
 * Section 0.4). 3 kt WSW at Virginia Beach is offshore; under 5 kt the Wind
 * tile says "Calm · offshore" in the line under the value.
 */
const KT = 1852 / 3600
const VB_FACING = 95
const WSW = 247.5

describe('D1.3: the Wind tile says "Calm · offshore" under 5 kt', () => {
  it('3 kt WSW at Virginia Beach: the value keeps its direction, the line reads "Calm · offshore"', () => {
    /* 3.2 kt reads "3 kt WSW"; at CALM_KT (3) and over the vane keeps its direction. */
    const mps = 3.2 * KT
    const from = calmDirection(mps, WSW)
    expect(from).toBe(WSW)
    const side = windSideAt(from, VB_FACING, null)
    expect(side).toBe('offshore')
    expect(windTileLine('gusts 6 kt', windCalmSide(side, mps))).toEqual([{ text: 'Calm · offshore' }, { text: '· gusts 6 kt', give: true }])
  })

  it('the calm word leads whichever side it is, named a little inland too', () => {
    expect(windCalmSide('onshore', 4 * KT)).toBe('Calm · onshore')
    expect(windCalmSide('offshore at Virginia Beach', 4.9 * KT)).toBe('Calm · offshore at Virginia Beach')
  })

  it('at 5 kt and over: the side alone, as before', () => {
    expect(windCalmSide('offshore', 5 * KT)).toBe('offshore')
    expect(windCalmSide('cross-onshore', 12 * KT)).toBe('cross-onshore')
  })

  it('no side (under 3 kt the vane has no direction; no beach) or no speed: nothing added', () => {
    expect(calmDirection(CALM_MPS * 0.9, WSW)).toBeNull()
    expect(windCalmSide(windSideWords(null, VB_FACING), 1 * KT)).toBeNull()
    expect(windCalmSide(null, 4 * KT)).toBeNull()
    expect(windCalmSide('offshore', null)).toBe('offshore')
    expect(windCalmSide('offshore', Number.NaN)).toBe('offshore')
  })

  it('the same calm as the Surf tile\'s "Calm · glassy": the two tiles agree on the hour', () => {
    expect(WIND_CALM_WORD_KT).toBe(CALM_GLASSY_KT)
    for (const kt of [2.9, 3, 4.9, 4.99, 5, 5.1, 8]) expect(windCalmSide('offshore', kt * KT) !== 'offshore').toBe(isCalmGlassy(kt))
  })

  it('the home Wind tile puts it in its line (src/components/TileHome.tsx)', () => {
    const src = readFileSync('src/components/TileHome.tsx', 'utf8')
    expect(src).toMatch(/line: windTileLine\(gustWords\(wind, units\.wind\), windCalmSide\(side, wind\?\.mps \?\? null\)\)/)
  })
})
