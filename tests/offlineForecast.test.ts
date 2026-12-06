import { describe, expect, it } from 'vitest'
import { forecastAge, nowcastValid, offlineLine, oldForecastWords, sunMoonWords } from '../src/core/offlineForecast.ts'

/*
 * Addendum A4: airplane mode at +1 h, +12 h, +30 h and +4 days after a
 * forecast saved at 4:02 PM on Fri 4 Dec 2026 (Virginia Beach), the labels and
 * the fading, each time. The home's half is TileHome's data-aged.
 */
const TZ = 'America/New_York'
const SAVED = Date.parse('2026-12-04T21:02:00Z')
const H = 3_600_000
const at = (h: number) => new Date(SAVED + h * H)

describe('the saved forecast, offline', () => {
  it('+1 h: as it is, labelled with the time it is from', () => {
    expect(forecastAge(SAVED, at(1), false)).toBe('fresh')
    expect(offlineLine(SAVED, at(1), TZ)).toBe('Offline · forecast from 4:02 PM · may have changed')
  })
  it('+12 h: still as it is; the label names the day, as it is no longer today', () => {
    expect(forecastAge(SAVED, at(12), false)).toBe('fresh')
    expect(offlineLine(SAVED, at(12), TZ)).toBe('Offline · forecast from Fri 4:02 PM · may have changed')
  })
  it('+30 h: dimmed, the label kept', () => {
    expect(forecastAge(SAVED, at(30), false)).toBe('dim')
    expect(offlineLine(SAVED, at(30), TZ)).toBe('Offline · forecast from Fri 4:02 PM · may have changed')
  })
  it('+4 days: old, behind a tap, "Old forecast · 4 days"', () => {
    expect(forecastAge(SAVED, at(96), false)).toBe('old')
    expect(oldForecastWords(SAVED, at(96))).toBe('Old forecast · 4 days')
    expect(oldForecastWords(SAVED, at(73))).toBe('Old forecast · 3 days')
  })
  it('online, or nothing saved: nothing fades', () => {
    expect(forecastAge(SAVED, at(96), true)).toBe('fresh')
    expect(forecastAge(null, at(96), false)).toBe('fresh')
    expect(offlineLine(null, at(1), TZ)).toBe('Offline')
  })
})

describe('a saved nowcast is never shown as live', () => {
  it('offline: inside its window (an hour past the saved time) it may be said; after, not', () => {
    expect(nowcastValid(SAVED, at(0.5), false)).toBe(true)
    expect(nowcastValid(SAVED, at(1), false)).toBe(true)
    expect(nowcastValid(SAVED, at(1.01), false)).toBe(false)
    expect(nowcastValid(null, at(0), false)).toBe(false)
  })
  it('online it is the live one', () => {
    expect(nowcastValid(SAVED, at(30), true)).toBe(true)
  })
})

describe('the sun and moon, computed on the phone', () => {
  it('Virginia Beach, 8 Dec: sunrise and sunset in the morning and the evening, and the moon', () => {
    const w = sunMoonWords({ lat: 36.85, lon: -75.98 }, at(96), TZ)
    expect(w).toMatch(/^Sunrise [67]:\d\d AM · sunset 4:\d\d PM · moon \d{1,3}%$/)
  })
})
