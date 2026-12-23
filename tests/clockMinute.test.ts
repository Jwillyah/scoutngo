import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { keepMinute } from '../src/core/clockMinute.ts'

/*
 * THE SAME MINUTE IS THE SAME CLOCK (SIMPLE-8d-2f 1, tap paint): opening a
 * page put the page clock right with a new Date in the same minute, and the
 * home behind the Weather page ran its surf week and forecast memos again in
 * a 105-115 ms task after the page's first frame (Chromium trace at 4x CPU).
 */
describe('keepMinute', () => {
  const at = (iso: string) => new Date(iso)
  it('keeps the Date it has while the minute is the same', () => {
    const was = at('2026-11-02T20:00:05Z')
    expect(keepMinute(was, at('2026-11-02T20:00:59.999Z'))).toBe(was)
  })
  it('takes the new Date once the minute has turned, and an old clock is put right', () => {
    const next = at('2026-11-02T20:01:00Z')
    expect(keepMinute(at('2026-11-02T20:00:59Z'), next)).toBe(next)
    const later = at('2026-11-02T23:17:30Z')
    expect(keepMinute(at('2026-11-02T20:00:05Z'), later)).toBe(later)
  })
})

describe('the page clock in src/App.tsx', () => {
  const src = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
  it('is never set to a bare new Date (a new value in the same minute reruns every memo keyed on it)', () => {
    expect(src).not.toMatch(/setBriefNow\(new Date\(\)\)/)
    expect(src.match(/setBriefNow\(\(was\) => keepMinute\(was, new Date\(\)\)\)/g)?.length).toBe(3)
  })
})
