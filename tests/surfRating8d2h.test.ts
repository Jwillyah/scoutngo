import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { SurfCall } from '../src/core/surfCall.ts'
import { dayHeader, type ViewHourIn } from '../src/core/surfDayView.ts'
import { surfTileState } from '../src/core/stormWords.ts'
import { todayRating } from '../src/lib/useSurfNow.ts'

/*
 * SIMPLE-8d-2h, 4: the home's Surf chip and the Surf page's Today give one
 * rating for the same hour. 23 Dec 12:24, VB: the chip "Poor · choppy", the
 * page "Very poor" (the day's best part by step, step 1's word).
 */
const call = (quality: string): SurfCall => ({ words: '2–3 ft', quality, size: 'Poor', confidence: 'firm' }) as unknown as SurfCall
const hour = (h: number, quality: string): ViewHourIn => ({ at: new Date(Date.UTC(2026, 11, 23, h + 5)), hour: h, centerFt: 2.5, windKt: 15, call: { words: '2–3 ft', quality } })

describe('today\'s surf rating, one answer', () => {
  it('the chip and the page\'s Today say the same word for the hour now', () => {
    const week = [{ call: call('Poor · choppy') }]
    const hours = [8, 9, 10, 11, 12, 13, 14, 15, 16].map((h) => hour(h, 'Poor · choppy'))
    const chip = surfTileState({ surf: null }, todayRating(week), null).tag
    expect(chip).toBe('Very poor')
    expect(dayHeader('Today', '2–3 ft', hours, todayRating(week))).toBe('Today · 2–3 ft · Very poor')
  })
  it('the page\'s Today follows the hour now, not the day\'s best part (the chip\'s hour)', () => {
    const week = [{ call: call('Fair') }]
    const hours = [8, 9, 10, 11, 12, 13, 14, 15, 16].map((h) => hour(h, h < 14 ? 'Poor' : 'Good'))
    /* Before: the parts' word, "Good by afternoon", over a chip of Fair. */
    expect(dayHeader('Today', '2–3 ft', hours)).toBe('Today · 2–3 ft · Good by afternoon')
    expect(dayHeader('Today', '2–3 ft', hours, todayRating(week))).toBe(`Today · 2–3 ft · ${surfTileState(null, todayRating(week), null).tag}`)
    expect(todayRating([])).toBeNull()
  })
  it('both screens read todayRating', () => {
    expect(readFileSync('src/components/TileHome.tsx', 'utf8')).toMatch(/surfTileState\(storm, todayRating\(surf\.week\), surfWin\)/)
    expect(readFileSync('src/components/SurfGlass.tsx', 'utf8')).toMatch(/dayIndex === 0 \? todayRating\(week\) : null/)
  })
})
