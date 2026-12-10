import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { spotStats } from '../src/core/spotSkill.ts'
import { surfBand, surfCall, surfQuality } from '../src/core/surfCall.ts'
import { rangeSizeWords } from '../src/core/surfReads.ts'
import { ANKLE_KNEE_WORDS, surfBodyWords, surfSizeWords } from '../src/core/surfSizeWords.ts'
import { bestWeekDay, surfQualityStep } from '../src/core/surfWeekRows.ts'
import { surfWhy } from '../src/core/surfWhy.ts'
import { SURF_SPOTS } from '../src/data/surfSpots.ts'
import { summaryWords } from '../src/lib/surfGlass.ts'
import { surfLine, surfNowFrom, type SurfDay } from '../src/lib/useSurfNow.ts'
import type { RangeHour } from '../src/lib/surfPageData.ts'
import { loadSurfMorning } from './surfMorning.ts'

/*
 * SIMPLE-8b, 1.4: SURF WORDS (9 Dec 10:10 AM, Sandbridge cam: glassy, a small
 * shorebreak, about ankle to knee; ours "1–2 ft · Poor–fair · ankle to knee ·
 * Calm · glassy", and "Tuesday is the pick: 1–2 ft, Poor-Fair" with today the
 * same).
 */

describe('the rating says its two reasons, size and surface', () => {
  it('the batch\'s three: "Poor · too small, but glassy", "Fair · good size, choppy", "Good"', () => {
    expect(surfWhy({ centerFt: 1.2, chop: false, shape: 'Clean', windKt: 3, periodS: 10 }).words).toBe('too small, but glassy')
    expect(surfWhy({ centerFt: 3, chop: true, shape: 'Bumpy', windKt: 11, side: 'onshore', periodS: 9 }).words).toBe('good size, choppy')
    expect(surfQuality(3, true, 'Bumpy', 9, { kt: 11, side: 'onshore' })).toBe('Fair · textured')
    expect(surfWhy({ centerFt: 4.5, chop: false, shape: 'Clean', windKt: 8, side: 'offshore', periodS: 12 }).words).toBeNull()
    expect(surfQuality(4.5, false, 'Clean', 12, { kt: 8, side: 'offshore' })).toBe('Good')
  })

  it('both wrong: "too small, choppy"; a short sea: "short period"; hard offshore: "blown out"; nothing known: the size alone', () => {
    expect(surfWhy({ centerFt: 1.5, chop: true, shape: 'Bumpy', windKt: 12 }).words).toBe('too small, choppy')
    expect(surfWhy({ centerFt: 2.5, chop: false, shape: 'Clean', windKt: 7, periodS: 5 }).words).toBe('short period, but clean')
    expect(surfWhy({ centerFt: 2.5, chop: false, shape: 'Clean', windKt: 8, drivingS: 6 }).size).toBe('short period')
    expect(surfWhy({ centerFt: 3, chop: false, shape: 'Clean', windKt: 22, side: 'offshore' }).words).toBe('good size, blown out')
    expect(surfWhy({ centerFt: 1.2, chop: false, shape: null }).words).toBe('too small')
    expect(surfWhy({ centerFt: 3, chop: false, shape: null }).words).toBeNull()
  })

  it('the same inputs as the pill: "too small" exactly where the pill is Poor at best; both good only where it is Fair or better', () => {
    for (const ft of [0.3, 0.8, 1.2, 1.7, 1.99, 2, 2.6, 3.5, 4.4, 6])
      for (const shape of ['Clean', 'Bumpy', 'Messy'] as const)
        for (const kt of [2, 7, 12, 21])
          for (const s of [5, 7, 10, 13]) {
            const chop = shape !== 'Clean' && kt >= 10
            const side = kt >= 20 ? 'offshore' : 'cross-shore'
            const q = surfQuality(ft, chop, shape, s, { kt, side }, s)
            const w = surfWhy({ centerFt: ft, chop, shape, windKt: kt, side, periodS: s, drivingS: s })
            const step = surfQualityStep(q)!
            if (w.size === 'too small') expect(step, `${ft} ${shape} ${kt} ${s}`).toBeLessThanOrEqual(2)
            if (w.words === null) expect(step, `${ft} ${shape} ${kt} ${s}`).toBeGreaterThanOrEqual(4)
          }
  })
})

describe('the size header matches the body word: one centre for both', () => {
  const said = (c: number) => {
    const call = surfCall({ centerFt: c, shape: 'Clean', side: null }, 0)!
    return { header: surfSizeWords(c, call.words), body: surfBodyWords(c, call.lowFt, call.highFt) }
  }
  it('9 Dec Sandbridge, ankle to knee: under 1.5 ft the header says it in words, not "1–2 ft"', () => {
    expect(said(1.2)).toEqual({ header: ANKLE_KNEE_WORDS, body: 'ankle to knee' })
    expect(said(1.49).header).toBe('Ankle to knee')
  })
  it('the old pair: 1.2 ft said "1–2 ft" over "ankle to knee" (the band and its ends)', () => {
    const [lo, hi] = surfBand(1.2)
    expect(`${lo}–${hi} ft`).toBe('1–2 ft')
    expect(rangeSizeWords(lo, hi)).toBe('ankle to knee')
  })
  it('"1–2 ft" is never over "ankle to knee"; from 1.5 ft it is "knee to thigh" (10 Dec Surfline: 1–2 ft knee to thigh)', () => {
    for (let c = 0; c <= 6; c += 0.05) {
      const s = said(c)
      if (s.header === '1–2 ft') expect(s.body, String(c)).toBe('knee to thigh')
      if (s.body === 'ankle to knee') expect(s.header, String(c)).toBe('Ankle to knee')
    }
    expect(said(1.7)).toEqual({ header: '1–2 ft', body: 'knee to thigh' })
    expect(said(2.5)).toEqual({ header: '2–3 ft', body: rangeSizeWords(2, 3) })
  })
  it('9 Dec North End, the kept morning: header 1–2 ft (1.62), the home line "knee to thigh", never "ankle to knee"', () => {
    const NORTH_END = SURF_SPOTS.find((s) => s.id === 'vb-north-end')!
    const m = loadSurfMorning('tests/data/surf-mornings/2026-12-09-0907-vb-north-end')
    const at = new Date('2026-12-09T13:32:00Z')
    const sea = m.seaAt(NORTH_END, { at })
    const read = surfNowFrom(sea, spotStats([], at.getTime()), at, 'America/New_York')
    expect(surfSizeWords(read.now!.centerFt, read.week[0].call!.words)).toBe('1–2 ft')
    const line = surfLine(sea, read.now, at)!
    expect(line.startsWith('knee to thigh · ')).toBe(true)
  })
})

describe('no pick unless a day is a colour step or a foot better', () => {
  const d = (quality: string | null, centerFt: number | null) => ({ quality, centerFt })
  it('9 Dec: today 1–2 Poor-Fair, Tuesday the same, a Poor day between: no pick (it said "Tuesday is the pick")', () => {
    expect(bestWeekDay([d('Poor-Fair', 1.5), d('Poor', 0.8), d('Poor-Fair', 1.6)])).toBeNull()
  })
  it('a step better, or a foot bigger at the same step, is a pick', () => {
    expect(bestWeekDay([d('Poor-Fair', 1.5), d('Poor', 0.8), d('Fair', 2.2)])).toBe(2)
    expect(bestWeekDay([d('Fair', 2.1), d('Poor', 0.8), d('Fair', 3.1)])).toBe(2)
    expect(bestWeekDay([d('Fair', 2.1), d('Poor', 0.8), d('Fair', 2.9)])).toBeNull()
  })
  it('today the best: only when it beats the next best day the same way', () => {
    expect(bestWeekDay([d('Fair', 2.5), d('Poor-Fair', 2), d('Poor', 1)])).toBe(0)
    expect(bestWeekDay([d('Fair', 2.5), d('Fair', 2.2), d('Poor', 1)])).toBeNull()
  })
  it('the summary sentence reads the same rule', () => {
    const day = (date: string, quality: string, centerFt: number): SurfDay => ({ date, hour: { centerFt } as RangeHour, call: { words: '1–2 ft', quality, confidence: 'firm', lowFt: 1, highFt: 2 }, readings: [] }) as unknown as SurfDay
    const now = new Date('2026-12-09T15:10:00Z')
    expect(summaryWords(null, null, [day('2026-12-09', 'Poor-Fair', 1.5), day('2026-12-10', 'Poor', 0.8), day('2026-12-11', 'Poor-Fair', 1.6)], now, 'America/New_York').pick).toBeNull()
  })
})

describe('the 24 h bars are the legend\'s colours', () => {
  it('solid: the tap-in bar class\'s 0.45 fill-opacity is overridden on the Surf page\'s hours', () => {
    expect(readFileSync('src/styles/tapin-surf.css', 'utf8')).toMatch(/\.sbars__bar \{\n {2}fill: var\(--d-surf\);\n {2}fill-opacity: 0\.45;/)
    expect(readFileSync('src/styles/surf-glass.css', 'utf8')).toMatch(/\.sglass__hbar\.sbars__bar \{\n {2}fill-opacity: 1;\n\}/)
    expect(readFileSync('src/components/SurfGlass.tsx', 'utf8')).toMatch(/className="sglass__hbar sbars__bar"[^>]*data-sq=\{h\.step/)
  })
})
