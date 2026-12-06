import { describe, expect, it } from 'vitest'
import { backToNowPinned, openingAt, parseLastLayer, parseWeatherMapRoute, regionalZoom, shortStationName, STREET_ZOOM, viewSpanKm, weatherChipText, weatherMapSearch } from './weatherMapRoute.ts'

describe('the Weather map address (B3.1)', () => {
  it('reads the layer and the time', () => {
    expect(parseWeatherMapRoute('?layer=radar&t=now')).toEqual({ layer: 'radar', t: 'now' })
    expect(parseWeatherMapRoute('?layer=wind')).toEqual({ layer: 'wind', t: 'now' })
    expect(parseWeatherMapRoute('?plan=abc&layer=clouds&t=1793640000000')).toEqual({ layer: 'clouds', t: 1793640000000 })
  })
  it('a layer it does not know, or none, is no route', () => {
    expect(parseWeatherMapRoute('')).toBeNull()
    expect(parseWeatherMapRoute('?layer=tide')).toBeNull()
    expect(parseWeatherMapRoute('?probe=1')).toBeNull()
  })
  it('a time it cannot read is now, never a guess', () => {
    expect(parseWeatherMapRoute('?layer=radar&t=yesterday')).toEqual({ layer: 'radar', t: 'now' })
    expect(parseWeatherMapRoute('?layer=radar&t=12')).toEqual({ layer: 'radar', t: 'now' })
  })
  it('writes the route and keeps every other parameter', () => {
    expect(weatherMapSearch('', { layer: 'radar', t: 'now' })).toBe('?layer=radar&t=now')
    expect(weatherMapSearch('?probe=1', { layer: 'wind', t: 'now' })).toBe('?probe=1&layer=wind&t=now')
    expect(weatherMapSearch('?probe=1&layer=wind&t=now', { layer: 'clouds', t: 1793640000000 })).toBe('?probe=1&layer=clouds&t=1793640000000')
  })
  it('takes the route out, leaving the rest', () => {
    expect(weatherMapSearch('?layer=radar&t=now', null)).toBe('')
    expect(weatherMapSearch('?plan=x&layer=radar&t=now', null)).toBe('?plan=x')
  })
  it('round-trips', () => {
    for (const r of [{ layer: 'wind', t: 'now' }, { layer: 'radar', t: 1793640000000 }, { layer: 'clouds', t: 'now' }] as const) expect(parseWeatherMapRoute(weatherMapSearch('?a=1', r))).toEqual(r)
  })
  it('the last layer kept on the phone', () => {
    expect(parseLastLayer('radar')).toBe('radar')
    expect(parseLastLayer('off')).toBe('off')
    expect(parseLastLayer('tide')).toBeNull()
    expect(parseLastLayer(null)).toBeNull()
  })
})

describe('regional zoom (B3.3)', () => {
  it('about 250 km across a 390 px phone at Virginia Beach is zoom 6.6', () => {
    const z = regionalZoom(36.85, 390)
    expect(z).toBeCloseTo(6.61, 1)
    expect(viewSpanKm(36.85, 390, z)).toBeCloseTo(250, 6)
  })
  it('is far out of street level everywhere people live', () => {
    for (const lat of [0, 36.85, 51.5, 64]) for (const w of [360, 390, 412, 1024]) expect(regionalZoom(lat, w)).toBeLessThan(STREET_ZOOM - 3)
  })
  it('a wider view, or a higher latitude, is a nearer zoom for the same span', () => {
    expect(regionalZoom(36.85, 412)).toBeGreaterThan(regionalZoom(36.85, 390))
    expect(regionalZoom(60, 390)).toBeLessThan(regionalZoom(36.85, 390))
  })
})

describe('the chip in plain words (B3.6)', () => {
  const at = new Date('2026-11-02T22:20:00Z')
  it('wind by its height, no model, no "surface"', () => {
    expect(weatherChipText('wind', { windFt: 0, at, timeZone: 'America/New_York' })).toBe('Wind at ground level')
    expect(weatherChipText('wind', { windFt: 400, at, timeZone: 'America/New_York' })).toBe('Wind at 400 ft')
  })
  it('radar with the frame time', () => {
    expect(weatherChipText('radar', { windFt: 0, at, timeZone: 'America/New_York' })).toBe('Rain radar · 5:20 PM')
    expect(weatherChipText('radar', { windFt: 0, at: null, timeZone: 'America/New_York' })).toBe('Rain radar')
  })
  it('never jargon', () => {
    for (const layer of ['wind', 'radar', 'clouds'] as const) for (const windFt of [0, 400] as const) expect(weatherChipText(layer, { windFt, at, timeZone: 'UTC' })).not.toMatch(/blend|surface|ecmwf|gfs|hrrr|dbz/i)
  })
})

describe("a station's short name (B3.4)", () => {
  it('drops the state, the kind of station and brackets', () => {
    expect(shortStationName('Cape Henry, VA')).toBe('Cape Henry')
    expect(shortStationName('Cape Henry Lighthouse')).toBe('Cape Henry')
    expect(shortStationName('Chesapeake Bay Bridge Tunnel (CBBT) Station')).toBe('Chesapeake Bay Bridge Tunnel')
    expect(shortStationName('Norfolk International Airport')).toBe('Norfolk Intl')
  })
  it('a code stays a code, and a name that would vanish stays whole', () => {
    expect(shortStationName('KNTU')).toBe('KNTU')
    expect(shortStationName('44099')).toBe('44099')
    expect(shortStationName('Station')).toBe('Station')
  })
})

/* G7 (addendum 6, 6 Dec 9:18: a fresh install's Wind opened at "Sun 5 AM"). */
describe('the Weather map opens at now', () => {
  const now = Date.parse('2026-12-06T14:18:00Z')
  const fiveAm = Date.parse('2026-12-06T10:00:00Z')
  it('a way in is now, whatever time the address carries', () => {
    expect(openingAt('way-in', { layer: 'wind', t: fiveAm }, now)).toBe(now)
    expect(openingAt('way-in', { layer: 'wind', t: 'now' }, now)).toBe(now)
  })
  it('Back or a reload brings the time the address kept, never for the radar', () => {
    const back = parseWeatherMapRoute(`?layer=wind&t=${fiveAm}`)
    expect(back).not.toBeNull()
    if (back === null) return
    expect(openingAt('restore', back, now)).toBe(fiveAm)
    expect(openingAt('restore', { layer: 'wind', t: 'now' }, now)).toBe(now)
    expect(openingAt('restore', { layer: 'radar', t: fiveAm }, now)).toBe(now)
  })
  it('held at now: a bar moved off now under it (a window that changed or came late) goes back', () => {
    expect(backToNowPinned(true, fiveAm, now)).toBe(true)
    expect(backToNowPinned(true, null, now)).toBe(true)
    expect(backToNowPinned(true, now + 30_000, now)).toBe(false)
    /* Someone moved the time: theirs. */
    expect(backToNowPinned(false, fiveAm, now)).toBe(false)
  })
})
