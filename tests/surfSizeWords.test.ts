import { describe, expect, it } from 'vitest'
import { SURF_SMALL_FT, surfTag } from '../src/core/surf.ts'
import { surfCall } from '../src/core/surfCall.ts'
import { ANKLE_WORDS, FLAT_WORDS, sizeHasFeet, surfSizeWords, SURF_WORDS_UNDER_FT } from '../src/core/surfSizeWords.ts'
import { surfHero } from '../src/lib/surfTapIn.ts'
import { DEFAULT_UNITS } from '../src/lib/units.ts'

/* SIMPLE-8, 4.13: under a foot of face the size is a word, by the number (src/core/surfSizeWords.ts). */
describe('the surf size under a foot', () => {
  const words = (c: number) => surfSizeWords(c, surfCall({ centerFt: c, shape: 'Clean', side: null }, 0)?.words)
  /* SIMPLE-8c, 8: Flat under 0.5 ft (it was 0.6): knee-high lines are not Flat. */
  it('under 0.5 ft "Flat", 0.5 to under 1 ft "Ankle high", 1 ft and up the range', () => {
    expect(SURF_SMALL_FT).toBe(0.5)
    expect(SURF_WORDS_UNDER_FT).toBe(1)
    expect(words(0)).toBe(FLAT_WORDS)
    expect(words(0.2)).toBe('Flat')
    expect(words(0.49)).toBe('Flat')
    expect(words(0.5)).toBe(ANKLE_WORDS)
    expect(words(0.99)).toBe('Ankle high')
    /* SIMPLE-8b, 1.4: 1 to under 1.5 ft is "Ankle to knee", the body word's own size. */
    expect(words(1)).toBe('Ankle to knee')
    expect(words(1.49)).toBe('Ankle to knee')
    expect(words(1.5)).toBe('1–2 ft')
    expect(words(1.7)).toBe('1–2 ft')
    expect(words(4.2)).toBe('4–6 ft')
  })
  it('"Flat" exactly where the tag says Flat: the word and the tag never disagree', () => {
    for (let c = 0; c < 1; c += 0.05) expect(words(c) === 'Flat').toBe(surfTag(c, 'Clean') === 'Flat')
  })
  it('never "0–1" or "1–2" under a foot', () => {
    for (let c = 0; c < 1; c += 0.05) expect(words(c)).not.toMatch(/\d/)
  })
  it('no call, no words; no centre, the call\'s own range', () => {
    expect(surfSizeWords(0.2, null)).toBeNull()
    expect(surfSizeWords(null, '0–1 ft')).toBe('0–1 ft')
  })
  it('the unit goes with a range only', () => {
    expect(sizeHasFeet('1–2 ft')).toBe(true)
    expect(sizeHasFeet('Flat')).toBe(false)
    expect(sizeHasFeet('Ankle high')).toBe(false)
  })
  it('the Surf header (surfHero) says it the same way, and shares it', () => {
    const call = surfCall({ centerFt: 0.3, shape: 'Clean', side: 'offshore' }, 0)
    const hero = surfHero(call, { centerFt: 0.3, windKt: null, shape: 'Clean', chop: false } as never, null, null, DEFAULT_UNITS)
    expect(hero.value).toBe('Flat')
    expect(hero.shared).toBe('Flat')
  })
})
