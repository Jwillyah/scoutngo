/*
 * SIMPLE-8d-1, Section 1, items 7, 8 and 9 (done in 8d-1b):
 *   7  "Fun or better" / "Surf picks up" come from the pill
 *      (src/core/surfCall.ts surfFun), never the size alone, never beside choppy
 *   8  who the size is for: "Overhead · experienced only", "small · good for learning"
 *   9  a wind sea from the land side says "blowing out to sea"
 */
import { describe, expect, it } from 'vitest'
import { surfCall, surfFun } from '../src/core/surfCall.ts'
import { LEARNING_NOTE, OVERHEAD_NOTE, surfSizeNote } from '../src/core/surfSizeWords.ts'
import { OUT_TO_SEA, partRowWords } from '../src/core/surfReads.ts'
import { surfOn, surfTag } from '../src/core/surf.ts'

describe('8d-1 item 7: Fun or better is the rating', () => {
  const hour = (centerFt: number, periodS: number, chop = false) => surfCall({ centerFt, shape: 'Clean', side: 'offshore', chop, periodS, windKt: 6, drivingS: periodS }, 0)
  it('a 3.5 ft clean 9 s hour is Fun by size and Fun by the rating', () => {
    expect(surfOn(surfTag(3.5, 'Clean'))).toBe(true)
    expect(surfFun(hour(3.5, 9))).toBe(true)
  })
  it('a 2.5 ft 7 s hour was Fun by size alone (the old rule); the rating says Poor-Fair (the 7 s short-drive cap), so not Fun', () => {
    expect(surfOn(surfTag(2.5, 'Clean'))).toBe(true)
    expect(hour(2.5, 7)?.quality).toBe('Poor-Fair')
    expect(surfFun(hour(2.5, 7))).toBe(false)
  })
  it('never beside choppy', () => {
    const c = hour(4.5, 10, true)
    expect(c?.choppy).toBe(true)
    expect(surfFun(c)).toBe(false)
    expect(surfFun(null)).toBe(false)
  })
})

describe('8d-1 item 8: who the size is for', () => {
  it('overhead from 8 ft, learning from 0.5 to under 1.5, nothing between or when not known', () => {
    expect(surfSizeNote(8)).toBe(OVERHEAD_NOTE)
    expect(surfSizeNote(12)).toBe('Overhead · experienced only')
    expect(surfSizeNote(7.9)).toBeNull()
    expect(surfSizeNote(3)).toBeNull()
    expect(surfSizeNote(1.49)).toBe(LEARNING_NOTE)
    expect(surfSizeNote(0.5)).toBe('small · good for learning')
    expect(surfSizeNote(0.4)).toBeNull()
    expect(surfSizeNote(1.5)).toBeNull()
    expect(surfSizeNote(null)).toBeNull()
    expect(surfSizeNote(Number.NaN)).toBeNull()
  })
})

describe('8d-1 item 9: wind sea blowing out to sea', () => {
  it('a NW wind chop at a beach facing 80 says so; an E swell does not; no facing, nothing said', () => {
    expect(partRowWords({ name: 'Wind waves', periodS: 4, fromDeg: 315 }, 80)).toBe(`wind chop · ${OUT_TO_SEA}`)
    expect(partRowWords({ name: 'Swell', periodS: 9, fromDeg: 90 }, 80)).toBe('swell')
    expect(partRowWords({ name: 'Wind waves', periodS: 4, fromDeg: 315 }, null)).toBe('wind chop')
    expect(partRowWords({ name: 'Wind waves', periodS: 4, fromDeg: 170 }, 80)).toBe('wind chop')
    expect(partRowWords({ name: 'Wind waves', periodS: 4, fromDeg: 171 }, 80)).toBe('wind chop · blowing out to sea')
  })
})
