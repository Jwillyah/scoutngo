import { describe, expect, it } from 'vitest'
import { HOME_FISH_TILE } from '../src/config/flags.ts'
import { windSideWords } from '../src/core/homeDay.ts'
import { rainLine, type RainHour, type RainLineIn } from '../src/core/homeRainLine.ts'
import { cleanLine, HOME_ORDER, tileOrder } from '../src/core/homeTiles.ts'

/* Batch SIMPLE-5, Section 2 and addendum B5: the five-tile home, the Wind tile's side, the Surf tile's clean line, the Weather tile's one rain line. */
const TZ = 'America/New_York'
const HOUR = 3_600_000
const MIN = 60_000
/* 2 Dec 2026, 5:00 PM EST. */
const NOW = new Date('2026-12-02T22:00:00Z')
const t = (hhmm: string) => new Date(`2026-12-02T${hhmm}:00Z`).getTime()

describe('the five-tile home', () => {
  it('the Fish flag is off, and every persona gets Sky · Drone · Wind · Tide · Surf under Weather', () => {
    expect(HOME_FISH_TILE).toBe(false)
    for (const p of ['surf', 'shoot', 'fish', 'drone', 'weather', null] as const) {
      expect(tileOrder(p, HOME_FISH_TILE)).toEqual(['sky', 'drone', 'wind', 'tide', 'surf'])
    }
    expect([...HOME_ORDER]).not.toContain('fish')
    expect([...HOME_ORDER]).not.toContain('water')
  })
})

/* Virginia Beach faces 100° (src/data/cams.json: the pier, "facing":100, "facingIs":"sea"). */
describe('the Wind tile says which side the wind is on', () => {
  const VB = 100
  it('Virginia Beach: west is offshore, east onshore, north cross-shore, SW cross-offshore', () => {
    expect(windSideWords(280, VB)).toBe('offshore')
    expect(windSideWords(315, VB)).toBe('offshore')
    expect(windSideWords(100, VB)).toBe('onshore')
    expect(windSideWords(60, VB)).toBe('onshore')
    expect(windSideWords(10, VB)).toBe('cross-shore')
    expect(windSideWords(200, VB)).toBe('cross-offshore')
    expect(windSideWords(40, VB)).toBe('cross-onshore')
  })
  it('an inland spot (no beach angle) says nothing about offshore, and so does calm', () => {
    expect(windSideWords(280, null)).toBeNull()
    expect(windSideWords(100, null)).toBeNull()
    expect(windSideWords(null, VB)).toBeNull()
  })
})

describe('the Surf tile says "clean until 5p" from the one window', () => {
  const w = (from: string, to: string, words: string) => ({ from: t(from), to: t(to), words })
  it('on now: until the hour it ends', () => {
    /* 5 PM EST window to 10 PM UTC+... the window ends 22:00Z = 5p, started 14:00Z. */
    expect(cleanLine(w('14:00', '22:00', '9a–5p'), new Date('2026-12-02T18:00:00Z'), TZ)).toBe('clean until 5p')
  })
  it('still to come: the window in the Surf page\'s own words', () => {
    expect(cleanLine(w('23:00', '23:59', '6p–7p'), NOW, TZ)).toBe('clean 6p–7p')
  })
  it('no window, or one already over: nothing about clean', () => {
    expect(cleanLine(null, NOW, TZ)).toBeNull()
    expect(cleanLine(w('14:00', '21:00', '9a–4p'), NOW, TZ)).toBeNull()
  })
})

describe('the Weather tile\'s one rain line', () => {
  const quarters = (mm: (number | null)[]) => mm.map((v, i) => ({ from: NOW.getTime() + i * 15 * MIN, mm: v }))
  const dryQ = quarters(Array(8).fill(0))
  /* Open-Meteo's hour value is for the hour ENDING at its time: 6 PM EST to midnight, seven of them. */
  const hours = (mm: (number | null)[]): RainHour[] => mm.map((v, i) => ({ at: Math.floor(NOW.getTime() / HOUR) * HOUR + (i + 1) * HOUR, mm: v }))
  const line = (r: RainLineIn | null, h: RainHour[] | null) => rainLine(r, h, NOW, TZ)

  it('dry nowcast and dry hours: "Dry next 6 h"', () => {
    expect(line({ state: 'dry', startsAt: null, bars: dryQ }, hours(Array(7).fill(0)))).toEqual({ kind: 'dry', text: 'Dry next 6 h' })
  })
  it('rain starting: the nowcast\'s own time, formatClock', () => {
    const r = line({ state: 'starting', startsAt: t('23:40'), bars: dryQ }, null)
    expect(r).toEqual({ kind: 'starting', text: 'Rain starts ~6:40 PM' })
  })
  it('raining: when it stops, or "stops by" when the time is the radar\'s latest', () => {
    expect(line({ state: 'raining', startsAt: null, endsAt: t('00:15') + 24 * HOUR, bars: dryQ }, null)?.text).toBe('Raining · stops ~7:15 PM')
    expect(line({ state: 'raining', startsAt: null, endsAt: t('00:15') + 24 * HOUR, endsBy: true, bars: dryQ }, null)?.text).toBe('Raining · stops by ~7:15 PM')
    expect(line({ state: 'raining', startsAt: null, endsAt: null, bars: dryQ }, null)?.text).toBe('Raining')
  })
  it('dry for two hours, rain in the hourly forecast later: starts at that hour, never "Dry next 6 h"', () => {
    const h = hours([0, 0, 0.4, 0.2, 0, 0, 0])
    const r = line({ state: 'dry', startsAt: null, bars: dryQ }, h)
    expect(r?.kind).toBe('starting')
    expect(r?.text).toBe('Rain starts ~7:00 PM')
  })
  it('nothing known says nothing: no nowcast, unknown, nearby', () => {
    expect(line(null, hours(Array(7).fill(0)))).toBeNull()
    expect(line({ state: 'unknown', startsAt: null, bars: [] }, hours(Array(7).fill(0)))).toBeNull()
    expect(line({ state: 'nearby', startsAt: null, bars: dryQ }, hours(Array(7).fill(0)))).toBeNull()
  })
  it('never "Dry" for hours the forecast did not say', () => {
    /* A missing hour in the six: not "Dry next 6 h". The nowcast read two hours, so it says two. */
    const gap = hours([0, 0, null, 0, 0, 0, 0])
    expect(line({ state: 'dry', startsAt: null, bars: dryQ }, gap)?.text).toBe('Dry next 2 h')
    expect(line({ state: 'dry', startsAt: null, bars: dryQ }, null)?.text).toBe('Dry next 2 h')
    /* A nowcast with a missing quarter and no hours: nothing. */
    expect(line({ state: 'dry', startsAt: null, bars: quarters([0, 0, null, 0, 0, 0, 0, 0]) }, null)).toBeNull()
    /* Hours too short to reach six hours: not "Dry next 6 h". */
    expect(line({ state: 'dry', startsAt: null, bars: dryQ }, hours([0, 0, 0]))?.text).toBe('Dry next 2 h')
  })
  it('says neither "clear" nor "safe"', () => {
    const all = [line({ state: 'dry', startsAt: null, bars: dryQ }, hours(Array(7).fill(0))), line({ state: 'dry', startsAt: null, bars: dryQ }, null), line({ state: 'raining', startsAt: null, bars: dryQ }, null)]
    for (const r of all) expect(r?.text).not.toMatch(/clear|safe/i)
  })
})
