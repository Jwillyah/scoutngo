import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DRY_TO_CLEAR, FADE_MS, heldRain, rainUpdates, type RainCall } from '../src/core/rainHold.ts'
import { rainGoneMoment, rainMoment } from '../src/core/homeTiles.ts'
import { nowcastWetHour, rainBarsDrawn, weatherStrip } from '../src/core/homeWeather.ts'
import { keepRainCall, rainRecord, RAIN_RECORD_KEY } from '../src/lib/rainRecord.ts'

/*
 * SIMPLE-8, 4.8 and 4.9, 9 Dec 8:15–8:19 AM in Virginia Beach: the card said
 * "Rain in 39 min · Light · from 8:55 AM" while the strip's 9a showed a plain
 * cloud; at 8:19 the card had gone (one nowcast update lost the echo); and a
 * row of dry quarter-hour stubs drew a stray dashed line under the tile.
 */
const ZONE = 'America/New_York'
const T = (hhmm: string) => Date.parse(`2026-12-09T${String(Number(hhmm.slice(0, 2)) + 5).padStart(2, '0')}:${hhmm.slice(3)}:00Z`)
const call = (hhmm: string, state: string, starts: string | null = null): RainCall => ({ at: T(hhmm), state, startsAt: starts === null ? null : T(starts), intensity: state === 'starting' ? 'light' : null })
const card = (log: RainCall[], hhmm: string) => {
  const h = heldRain(log, T(hhmm))
  const now = new Date(T(hhmm))
  return rainGoneMoment(h.gone, now, ZONE, FADE_MS) ?? (h.call === null ? null : rainMoment({ state: h.call.state, startsAt: h.call.startsAt === null ? null : new Date(h.call.startsAt), intensity: h.call.intensity }, now, ZONE))
}

describe('the rain card holds through a flip-flop (4.9)', () => {
  const log = [call('08:15', 'starting', '08:55'), call('08:19', 'dry')]
  it('8:19, one update says dry: the card still says rain from 8:55', () => {
    expect(card(log, '08:19')?.eyebrow).toMatch(/^Rain in \d+ min$/)
    expect(card(log, '08:19')?.line).toBe('Light · from 8:55 AM')
  })
  it('a redraw a minute later is not a second update', () => {
    expect(rainUpdates([...log, call('08:20', 'dry')]).length).toBe(2)
    expect(card([...log, call('08:20', 'dry')], '08:20')?.line).toBe('Light · from 8:55 AM')
  })
  it('an unknown or showers-nearby call neither clears it', () => {
    expect(card([...log, call('08:25', 'unknown'), call('08:31', 'nearby')], '08:31')?.line).toBe('Light · from 8:55 AM')
  })
  it(`the next ${DRY_TO_CLEAR} updates dry: "Rain no longer expected", then nothing`, () => {
    const two = [...log, call('08:25', 'dry')]
    expect(card(two, '08:25')).toMatchObject({ eyebrow: 'Rain no longer expected', line: 'It was due 8:55 AM' })
    /* SIMPLE-8c, 9: two minutes, "never lingers" (it was ten). */
    expect(card(two, '08:26')?.eyebrow).toBe('Rain no longer expected')
    expect(card(two, '08:27')).toBeNull()
  })
  it('a new rain call after that is shown at once', () => {
    expect(card([...log, call('08:25', 'dry'), call('08:40', 'starting', '09:20')], '08:40')?.line).toBe('Light · from 9:20 AM')
  })
})

describe('the rain record stays on the phone (4.9: both calls kept)', () => {
  const store = new Map<string, string>()
  beforeEach(() => {
    store.clear()
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) })
  })
  afterEach(() => vi.unstubAllGlobals())
  it('keeps each change and each update, not each redraw', () => {
    const spot = { lat: 36.8436, lon: -75.9713 }
    keepRainCall(spot, call('08:15', 'starting', '08:55'))
    keepRainCall(spot, call('08:16', 'starting', '08:55'))
    keepRainCall(spot, call('08:19', 'dry'))
    expect(rainRecord(spot).map((c) => c.state)).toEqual(['starting', 'dry'])
    expect(Object.keys(JSON.parse(store.get(RAIN_RECORD_KEY) ?? '{}'))).toEqual(['36.84,-75.97'])
  })
})

describe('the strip agrees with the card (4.8)', () => {
  const Q = 15 * 60_000
  /* 8:15 AM: the nowcast's quarters, rain from 8:55 (the 8:45–9:00 quarter on is wet). */
  const bars = Array.from({ length: 8 }, (_, k) => ({ from: T('08:15') + k * Q, mm: T('08:15') + k * Q >= T('08:45') ? 0.2 : 0 }))
  it('9a is a wet hour, 8a too (its last quarter), 10a by its first quarter; 11a is past the nowcast', () => {
    expect(nowcastWetHour(bars, T('09:00'))).toBe(true)
    expect(nowcastWetHour(bars, T('08:00'))).toBe(true)
    expect(nowcastWetHour(bars, T('10:00'))).toBe(true)
    expect(nowcastWetHour(bars, T('11:00'))).toBe(false)
  })
  it("the strip's 9a shows rain and the forecast's own chance, even under 20%", () => {
    const slots = weatherStrip({ now: new Date(T('08:15')), timeZone: ZONE, lat: 36.84, lon: -75.97, hours: 4, nowcast: bars, hour: () => ({ icon: 'cloud', tC: 8, rainPct: 15 }) })
    const nine = slots.find((s) => s.kind === 'hour' && s.at === T('09:00'))
    expect(nine).toMatchObject({ icon: 'rain', rainPct: 15 })
    const eleven = slots.find((s) => s.kind === 'hour' && s.at === T('11:00'))
    expect(eleven).toMatchObject({ icon: 'cloud', rainPct: null })
  })
  it('without the nowcast the strip is the forecast\'s, as before', () => {
    const slots = weatherStrip({ now: new Date(T('08:15')), timeZone: ZONE, lat: 36.84, lon: -75.97, hours: 2, hour: () => ({ icon: 'cloud', tC: 8, rainPct: 15 }) })
    expect(slots.filter((s) => s.kind === 'hour').map((s) => [s.icon, s.rainPct])).toEqual([['cloud', null], ['cloud', null]])
  })
  it('a dry quarter draws nothing (the stray dashed line)', () => {
    const drawn = rainBarsDrawn(bars)
    expect(drawn.map((b) => b.slot)).toEqual([2, 3, 4, 5, 6, 7])
    expect(rainBarsDrawn(bars.map((b) => ({ ...b, mm: 0 })))).toEqual([])
  })
})
