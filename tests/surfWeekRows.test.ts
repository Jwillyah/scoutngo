import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { surfWeekRows, type WeekDayIn } from '../src/core/surfWeekRows.ts'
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
