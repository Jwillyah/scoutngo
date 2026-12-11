import { describe, expect, it } from 'vitest'
import { bestWhen, dayParts, dayQualityWords, type PartHourIn } from '../src/core/surfDayParts.ts'
import { surfCall, surfQuality, VERY_POOR_UNDER_FT } from '../src/core/surfCall.ts'
import { surfTag, SURF_SMALL_FT } from '../src/core/surf.ts'
import { FLAT_WORDS, surfSizeWords } from '../src/core/surfSizeWords.ts'
import { bestWeekDay, surfQualityStep, surfWeekRows } from '../src/core/surfWeekRows.ts'
import { swellWatch } from '../src/core/swellWatch.ts'
import { partKindWord } from '../src/core/surfReads.ts'
import { summaryWords, windTileWords } from '../src/lib/surfGlass.ts'
import { dayCall, type SurfDay } from '../src/lib/useSurfNow.ts'

/*
 * SIMPLE-8c, 6 (10 Dec 7:32 PM, Long Beach Island beside Surfline; 11 Dec
 * 7:30 AM, Virginia Beach). The week said Tue "6–8 · Very poor" from its
 * biggest hour while Surfline had it orange in the morning and green after;
 * today said "0–1 · Poor" where Surfline said Very poor; "Flat" sat over a
 * "Poor" badge; the watch line was buried; the Wind tile said calm twice and
 * the Swell tile never said which part was which.
 */

/* A storm day: blown out 5-10 AM, cleaning up at midday, clean and offshore after 3 PM. */
const STORM_TUE: PartHourIn[] = [
  ...[5, 6, 7, 8, 9, 10].map((hour) => ({ hour, quality: 'Poor · choppy' })),
  ...[11, 12, 13, 14].map((hour) => ({ hour, quality: 'Fair · textured' })),
  ...[15, 16, 17, 18, 19, 20].map((hour) => ({ hour, quality: 'Good' })),
]

describe('a day in three parts, the day word its best part', () => {
  it('AM / midday / PM, each its own step; the day "Good by afternoon"', () => {
    const parts = dayParts(STORM_TUE)
    expect(parts.map((p) => [p.name, p.step])).toEqual([
      ['AM', 1],
      ['midday', 4],
      ['PM', 5],
    ])
    expect(bestWhen(parts)).toBe('by afternoon')
    expect(dayQualityWords(parts)).toBe('Good by afternoon')
  })
  it('the best part the morning: the word alone, no "by"', () => {
    const parts = dayParts([...[5, 6, 7].map((hour) => ({ hour, quality: 'Fair' })), ...[15, 16].map((hour) => ({ hour, quality: 'Poor' }))])
    expect(dayQualityWords(parts)).toBe('Fair')
  })
  it('a part says what most of its hours say; a tie goes to the worse step, never the kind one', () => {
    const [am] = dayParts([5, 6, 7, 8].map((hour, i) => ({ hour, quality: i < 2 ? 'Good' : 'Poor' })))
    expect(am.step).toBe(2)
  })
  it('a part with no hour called has no step, and says nothing', () => {
    const parts = dayParts([{ hour: 6, quality: 'Fair' }])
    expect(parts.map((p) => p.step)).toEqual([4, null, null])
    expect(dayParts([]).every((p) => p.step === null)).toBe(true)
    expect(dayQualityWords(dayParts([]))).toBeNull()
  })
  it('the day after today takes its best part\'s quality, its size still its biggest hour\'s; today stays the hour now', () => {
    const peak = surfCall({ centerFt: 6.4, shape: 'Messy', side: 'onshore', chop: true, windKt: 22 }, 2)!
    expect(peak.quality).toBe('Poor · choppy')
    const tue = dayCall(peak, dayParts(STORM_TUE), 2)!
    expect(tue.words).toBe('6–8 ft')
    expect(tue.quality).toBe('Good')
    expect(dayCall(peak, dayParts(STORM_TUE), 0)).toBe(peak)
  })
  it('the week row and the pick say when: "Tue 6–8 · Good by afternoon"', () => {
    const rows = surfWeekRows([{ date: '2026-12-15', windKt: 12, side: 'offshore', call: { words: '6–8 ft', quality: 'Good', confidence: 'firm' }, when: 'by afternoon' }], (kt) => `${kt} kt`)
    expect(`${rows[0].label} ${rows[0].value}`).toBe('Tue 6–8 ft · Good by afternoon')
    const call = (centerFt: number, quality: 'Poor' | 'Good', i: number) => ({ ...surfCall({ centerFt, shape: 'Clean', side: 'offshore' }, i)!, quality })
    const week: SurfDay[] = ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'].map((date, i) => ({ date, hour: null, call: i === 2 ? call(6.4, 'Good', i) : call(1.2, 'Poor', i), bestWhen: i === 2 ? 'by afternoon' : null }))
    const { pick } = summaryWords(null, null, week, new Date('2026-12-13T15:00:00Z'), 'America/New_York')
    expect(pick).toBe('Tuesday is the pick: 6–8 ft, Good by afternoon.')
  })
})

describe('under a foot is Very poor; Flat only under 0.5 ft and always Very poor', () => {
  it('10 Dec, LBI "0–1 · Poor" (Surfline Very poor): under a foot never rates above Very poor, whatever the wind or period', () => {
    for (const ft of [0, 0.3, 0.6, 0.9, 0.99]) {
      expect(surfQuality(ft, false, 'Clean', 13, { kt: 2, side: 'offshore' }, 13), `${ft}`).toBe('Very poor')
      expect(surfQuality(ft, true, 'Bumpy', 5, { kt: 12, side: 'onshore' }, 5), `${ft}`).toBe('Very poor')
    }
    expect(surfQualityStep('Very poor')).toBe(1)
    expect(surfQuality(VERY_POOR_UNDER_FT, false, 'Clean', 10)).toBe('Poor')
  })
  it('11 Dec, VB: knee-high lines are not Flat; Flat only under 0.5 ft', () => {
    expect(SURF_SMALL_FT).toBe(0.5)
    expect(surfSizeWords(0.55, '0–1 ft')).toBe('Ankle high')
    expect(surfTag(0.55, 'Clean')).toBe('Small')
    expect(surfSizeWords(0.45, '0–1 ft')).toBe(FLAT_WORDS)
  })
  it('the word and the badge never disagree: every Flat is Very poor', () => {
    for (let ft = 0; ft < 0.5; ft += 0.05) {
      expect(surfSizeWords(ft, '0–1 ft')).toBe(FLAT_WORDS)
      expect(surfQualityStep(surfCall({ centerFt: ft, shape: 'Clean', side: 'offshore', windKt: 3 }, 0)!.quality)).toBe(1)
    }
  })
  it('a Very poor day ranks with the other first-step day, under Poor', () => {
    expect(bestWeekDay([{ quality: 'Very poor', centerFt: 0.5 }, { quality: 'Poor', centerFt: 1.2 }])).toBe(1)
  })
})

describe('the watch, the wind and the swell tiles say it plainly', () => {
  it('models disagree on a big swell: "Big swell possible Tue · models disagree"', () => {
    const days = ['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15'].map((date, i) => ({
      date,
      callHighFt: 2,
      readings: i === 4 ? [{ model: 'GFS-Wave', read: 'part by part', faceFt: 8.5 }, { model: 'ECMWF WAM', read: 'the whole sea as one', faceFt: 3 }] : [],
    }))
    const w = swellWatch(days, (iso) => new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`)))
    expect(w?.words).toBe('Big swell possible Tue · models disagree')
  })
  it('calm says its speed once: "Calm · 4 kt N", nothing under it', () => {
    expect(windTileWords(4, '4 kt N', 'offshore', null, 100, 0)).toEqual({ lead: 'Calm · 4 kt N', side: null, small: '' })
    expect(windTileWords(4, '4 kt N', null, 'onshore by 5p', 100, 0).small).toBe('onshore by 5p')
    /* No speed known: where the light air comes from, and "under 5 kt". */
    expect(windTileWords(4, null, null, null, 100, 0)).toEqual({ lead: 'Calm · light N', side: null, small: 'under 5 kt' })
  })
  it('each swell row says its kind: "groundswell 0.7 ft · 12 s", "wind chop 2.3 ft · 4 s"', () => {
    expect(partKindWord({ name: 'Swell', periodS: 12 })).toBe('groundswell')
    expect(partKindWord({ name: 'Wind waves', periodS: 4 })).toBe('wind chop')
    expect(partKindWord({ name: 'Swell', periodS: 8 })).toBe('swell')
    expect(partKindWord({ name: 'Swell', periodS: 5 })).toBe('wind chop')
    expect(partKindWord({ name: 'Wind waves', periodS: null })).toBe('wind chop')
  })
})
