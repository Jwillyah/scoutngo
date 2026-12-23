import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CACHED_SAY_MS, cachedPaintAt, cachedPaintWords, clearHomeSnapshots, holdPart } from '../lib/homeSnapshot.ts'
import { TileHome } from './TileHome.tsx'

/*
 * ONE HOME, NOT TWO (SIMPLE-8d-2h, 1). 23 Dec 12:23, VB, two homes in the
 * same minute (State A: 65°, "High cloud", gusts 37 kt, "Storm surf"; State
 * B: 68° "Oceana 11:56 AM", gusts 22 kt). The cause (src/components/TileHome.tsx,
 * stationIn): the station-reading parts settled on the forecast alone and that
 * state was kept and painted first. Here: the same payload drawn as this
 * session's answer and as the cold start's cached first paint (read back from
 * the phone) gives the same words, tile for tile; the age is said over 15 min.
 */
const HOUR = 3_600_000
const VENUE = { lat: 36.85, lon: -75.98 }
const SPOT = `${VENUE.lat.toFixed(3)},${VENUE.lon.toFixed(3)}`
/* 12:23 PM EST, 23 Dec. */
const NOW = new Date('2026-12-23T17:23:00Z')
const UNITS = { wind: 'kt' as const, distance: 'ft' as const, clock: 12 as const, temperature: 'F' as const }
const home = () => renderToStaticMarkup(<TileHome venue={VENUE} placeName="Virginia Beach" timeZone="America/New_York" units={UNITS} drone={null} now={NOW} persona="surf" onClose={() => {}} onOpenMap={() => {}} onMenu={() => {}} onSwitchSpot={() => {}} onPersona={() => {}} onOpen={() => {}} />)
const words = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
const tilesOf = (h: string) => {
  const i = h.indexOf('<main')
  return words(h.slice(i))
}

/* State B's payload, as the parts hold it. */
const weather = { tempC: 20, cond: 'Mostly cloudy', hiC: 20.5, loC: 15, tempSrc: 'Oceana · 11:56 AM', strip: Array.from({ length: 30 }, (_, k) => ({ kind: 'hour' as const, at: Math.floor(NOW.getTime() / HOUR) * HOUR + (k - 8) * HOUR, dayBreak: false, icon: null, tC: 18, rainPct: null, sun: null })), fog: null, rain: null, rainHours: null }
const wind = { value: { text: '12 kt' }, line: [{ text: 'S · gusts 22 kt' }], steps: null }
const surf = { value: { text: '2–3 ft' }, tag: 'Poor', line: [{ text: 'choppy' }], bars: [], window: null, fun: null, coast: true }

function fakeStorage() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() }
}

beforeEach(() => vi.stubGlobal('localStorage', fakeStorage()))
afterEach(() => {
  clearHomeSnapshots()
  vi.unstubAllGlobals()
})

const hold = (at: number) => {
  holdPart(SPOT, 'weather', weather, at)
  holdPart(SPOT, 'wind', wind, at)
  holdPart(SPOT, 'surf', surf, at)
}

describe('one home: the cached first paint and this session\'s answer, the same payload, the same words', () => {
  it('drawn from this session\'s answer, then cold from the phone\'s copy: identical tile text', () => {
    hold(NOW.getTime() - 5 * 60_000)
    const live = tilesOf(home())
    /* A cold start: nothing in memory, only what the phone saved. */
    clearHomeSnapshots()
    const cached = tilesOf(home())
    expect(cached).toBe(live)
    expect(live).toContain('68°')
    expect(live).toContain('gusts 22 kt')
    expect(live).toContain('Poor')
    expect(live).not.toMatch(/Storm surf/)
  })
  it('a cached paint over 15 min old says its age, once, at the top; under 15 min it says nothing', () => {
    expect(CACHED_SAY_MS).toBe(15 * 60_000)
    hold(NOW.getTime() - 40 * 60_000)
    clearHomeSnapshots()
    const h = home()
    expect(h).toContain('data-refresh-line="cached"')
    expect(words(h)).toContain('Showing 11:43 AM · 40 min ago · updating')
    expect(cachedPaintWords(NOW.getTime() - 40 * 60_000, NOW, 'America/New_York')).toBe('Showing 11:43 AM · 40 min ago · updating')
    clearHomeSnapshots()
    localStorage.clear()
    hold(NOW.getTime() - 10 * 60_000)
    clearHomeSnapshots()
    expect(home()).not.toContain('data-refresh-line="cached"')
    /* A part from this load's answer is never "cached". */
    expect(cachedPaintAt({ weather: { data: weather, at: NOW.getTime() - HOUR, aged: true } }, NOW.getTime())).toBeNull()
    expect(cachedPaintAt({ weather: { data: weather, at: NOW.getTime() - HOUR, aged: true, held: true } }, NOW.getTime())).toBe(NOW.getTime() - HOUR)
  })
})
