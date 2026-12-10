import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { bestWeekDay, qualityWord, surfQualityTone, surfWeekRows, weekScale, type WeekDayIn } from '../src/core/surfWeekRows.ts'
import { MAX_ROWS } from '../src/lib/tapIn.ts'

/*
 * SURF › WEEK (Batch SIMPLE-4, Section 5.4): the tab drew seven bars and
 * nothing under them (rows were [] for every tab but Now, a9abd70), so half
 * the phone was empty and no day said its wind or quality.
 */
const kt = (n: number) => `${Math.round(n)} kt`
const call = (words: string, quality: string, confidence: 'firm' | 'guess' = 'firm') => ({ words, quality, confidence })
const WEEK: WeekDayIn[] = [
  { date: '2026-11-30', windKt: 8.4, side: 'offshore', call: call('1–2 ft', 'Fair') },
  { date: '2026-12-01', windKt: 17, side: 'onshore', call: call('2–3 ft', 'Poor · choppy') },
  { date: '2026-12-02', windKt: null, side: null, call: call('1–2 ft', 'Poor') },
  { date: '2026-12-03', windKt: 0, side: 'cross-shore', call: call('Flat', 'Poor') },
  { date: '2026-12-04', windKt: 5, side: null, call: call('1–2 ft', 'Poor-Fair', 'guess') },
  { date: '2026-12-05', windKt: null, side: null, call: null },
  { date: '2026-12-06', windKt: 12, side: 'offshore', call: call('2–3 ft', 'Good', 'guess') },
]

describe('Surf › Week, a row a day', () => {
  it('each day: its size and quality, then its wind and side', () => {
    const rows = surfWeekRows(WEEK, kt)
    expect(rows).toHaveLength(7)
    expect(rows[0]).toEqual({ label: 'Mon', value: '1–2 ft · Fair', detail: '8 kt offshore' })
    expect(rows[1]).toEqual({ label: 'Tue', value: '2–3 ft · Poor · choppy', detail: '17 kt onshore' })
  })

  it('never states what it does not know: no wind is "wind not forecast", no forecast a dash', () => {
    const rows = surfWeekRows(WEEK, kt)
    expect(rows[2].detail).toBe('wind not forecast')
    expect(rows[5]).toEqual({ label: 'Sat', value: '—', detail: 'the forecast did not say' })
    /* A real calm is said as a number; an absent one never is. */
    expect(rows[3].detail).toBe('0 kt cross-shore')
    expect(rows.filter((r) => /\b0 kt\b/.test(r.detail))).toHaveLength(1)
  })

  it('the later days say they are a rough guess, as the call is', () => {
    const rows = surfWeekRows(WEEK, kt)
    expect(rows[4].detail).toBe('5 kt · rough guess')
    expect(rows[6].detail).toBe('12 kt offshore · rough guess')
  })

  it('the Week tab draws them under the bars, all seven', () => {
    const page = readFileSync('src/components/SurfTapIn.tsx', 'utf8')
    expect(page).toContain("rows={tab === 'now' && !noForecast ? rows : tab === 'week' && !noForecast ? weekRows : []}")
    expect(page).toContain("maxRows={tab === 'week' ? 7 : undefined}")
    /* Without the raise the card would hold MAX_ROWS and drop two days. */
    expect(MAX_ROWS).toBeLessThan(7)
  })

  it('never says safe or clear', () => {
    expect(JSON.stringify(surfWeekRows(WEEK, kt))).not.toMatch(/\bsafe\b|\bclear\b/i)
  })
})

/*
 * SURF › WEEK, THE BARS READ (Addendum 5, F3; 6 Dec 8:32 AM, Sandbridge
 * beside Surfline): colour by quality, a 0 / 2 / 4 ft axis on the week's own
 * scale, each day its size and quality word, the best day marked.
 */
describe('the week\'s bars: colour, scale, best day', () => {
  /* SIMPLE-7, S2.3: five steps, one source (src/core/surfWeekRows.ts surfQualityStep; src/components/surfGlass.test.tsx). */
  it('colour by quality, the five steps', () => {
    expect(surfQualityTone('Good')).toBe('q5')
    expect(surfQualityTone('Fair')).toBe('q4')
    expect(['Poor · choppy', 'Poor', 'Poor-Fair', 'Fair · textured'].map(surfQualityTone)).toEqual(['q1', 'q2', 'q3', 'q4'])
    /* One mapping: the Surf page's pill reads the same function. */
    expect(readFileSync('src/components/SurfPageV2.tsx', 'utf8')).toContain('dsurf__tag--${surfQualityTone(headCall.quality)}')
  })

  it('the quality word a narrow column has room for', () => {
    expect(qualityWord('Poor · choppy')).toBe('Poor')
    expect(qualityWord('Fair · textured')).toBe('Fair')
    expect(qualityWord('Poor-Fair')).toBe('Poor-Fair')
  })

  it('the axis: every foot under 4 ft (0 / 1 / 2 / 3 ft, SIMPLE-7b item 2), scaled to the week\'s max, never under 3 ft', () => {
    expect(weekScale([0.4, 1.2, null])).toEqual({ topFt: 3, ticks: [{ ft: 0, share: 0, text: '0' }, { ft: 1, share: 1 / 3, text: '1' }, { ft: 2, share: 2 / 3, text: '2' }, { ft: 3, share: 1, text: '3 ft' }] })
    expect(weekScale([]).topFt).toBe(3)
    expect(weekScale([3.6, 1]).ticks.map((t) => t.text)).toEqual(['0', '1', '2', '3', '4 ft'])
    expect(weekScale([6.5]).ticks.map((t) => t.text)).toEqual(['0', '2', '4', '6 ft'])
    expect(weekScale([13]).ticks.map((t) => t.text)).toEqual(['0', '4', '8', '12 ft'])
    /* Never more than five ticks, never one above the top. */
    for (let ft = 0; ft <= 40; ft += 0.5) {
      const s = weekScale([ft])
      expect(s.ticks.length).toBeLessThanOrEqual(5)
      expect(s.ticks.length).toBeGreaterThanOrEqual(2)
      expect(s.ticks.every((t) => t.share >= 0 && t.share <= 1)).toBe(true)
      expect(s.topFt).toBeGreaterThanOrEqual(Math.max(3, ft))
    }
  })

  it('best: the best quality, then the bigger day, then the earlier day', () => {
    const d = (quality: string | null, centerFt: number | null) => ({ quality, centerFt })
    /* Good beats a bigger Fair. */
    expect(bestWeekDay([d('Fair', 3), d('Good', 2), d('Fair', 4)])).toBe(1)
    /* Same quality: the bigger. */
    expect(bestWeekDay([d('Fair', 1.5), d('Fair', 2.5), d('Poor', 5)])).toBe(1)
    /* A chop call ranks under its plain word. */
    /* (SIMPLE-8b, 1.4: and a pick beats today by a colour step or a foot, so the plain Fair is a foot bigger here.) */
    expect(bestWeekDay([d('Fair · textured', 3), d('Fair', 4)])).toBe(1)
    expect(bestWeekDay([d('Poor · choppy', 3), d('Poor', 1)])).toBe(1)
    expect(bestWeekDay([d('Poor', 1), d('Poor-Fair', 1)])).toBe(1)
    /* Ties go to the earliest; SIMPLE-8b, 1.4: but a day no better than the next best is no pick. */
    expect(bestWeekDay([d('Poor', 1), d('Fair', 2), d('Fair', 2)])).toBe(1)
    expect(bestWeekDay([d('Fair', 2), d('Fair', 2), d('Poor', 2)])).toBeNull()
    /* A day not called is never best; no called day, no mark. */
    expect(bestWeekDay([d(null, 9), d('Poor', 0.5), d('Poor-Fair', 0.5)])).toBe(2)
    expect(bestWeekDay([d(null, null), d(null, 2)])).toBeNull()
    expect(bestWeekDay([])).toBeNull()
  })

  it('SIMPLE-7b item 2: every called day the same quality, no best (8 Dec: "Best" on Saturday among seven 0–1 ft Poor days)', () => {
    const d = (quality: string | null, centerFt: number | null) => ({ quality, centerFt })
    expect(bestWeekDay([d('Poor', 0.6), d('Poor', 0.5), d('Poor', 0.7), d('Poor', 0.6), d('Poor', 0.8), d('Poor', 0.9), d('Poor', 0.6)])).toBeNull()
    expect(bestWeekDay([d('Fair', 2), d('Fair', 2), d('Fair', 3)])).toBeNull()
    /* One called day is no better than another. */
    expect(bestWeekDay([d(null, 9), d('Poor', 0.5)])).toBeNull()
    /* Different words, though drawn in one colour, are still different qualities; SIMPLE-8b, 1.4: but one colour and under a foot apart is no pick. */
    expect(bestWeekDay([d('Fair · textured', 3), d('Fair', 4)])).toBe(1)
    expect(bestWeekDay([d('Fair · textured', 3), d('Fair', 2)])).toBeNull()
  })

  it('the fixture week: its one Good day is the best', () => {
    expect(bestWeekDay(WEEK.map((w) => ({ quality: w.call?.quality ?? null, centerFt: null })))).toBe(6)
  })
})
