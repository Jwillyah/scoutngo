import { describe, expect, it } from 'vitest'
import { parseDms, parsePasted, parsePlusCode, pastedWords } from '../src/core/pastedPlace.ts'
import { addRecent, clearRecents, readRecents, RECENT_KEY, RECENT_MAX } from '../src/lib/recentSearches.ts'

/*
 * SIMPLE-8, 4.14: A POSITION PASTED INTO THE SEARCH, READ ON THE PHONE.
 * "36.85, -75.97" went to the geocoders as the words "36 85 75 97" and came
 * back as nothing. Each shape a person pastes is read here, nothing sent.
 */
const near = (a: { lat: number; lon: number } | null, lat: number, lon: number, tol = 1e-4) => {
  expect(a).not.toBeNull()
  expect(Math.abs(a!.lat - lat)).toBeLessThan(tol)
  expect(Math.abs(a!.lon - lon)).toBeLessThan(tol)
}
const at = (raw: string) => {
  const p = parsePasted(raw)
  return p === null || 'short' in p ? null : p.at
}

describe('a pasted position', () => {
  it('two numbers, with a comma or a space', () => {
    near(at('36.85, -75.97'), 36.85, -75.97)
    near(at('36.85 -75.97'), 36.85, -75.97)
    expect(pastedWords({ lat: 36.85, lon: -75.97 })).toBe('36.85, -75.97')
  })

  it('degrees, minutes and seconds with N/S/E/W, before or after', () => {
    near(parseDms(`36°51'00"N 75°58'12"W`), 36.85, -75.97)
    near(parseDms('36°51′N, 75°58.2′W'), 36.85, -75.97)
    near(parseDms('N36 51.0 W75 58.2'), 36.85, -75.97)
    near(parseDms('36 51 N 75 58 12 W'), 36.85, -75.97)
    near(parseDms(`8°49'48"S 115°05'24"E`), -8.83, 115.09)
    /* Two latitudes, minutes past 60, words: not a position. */
    expect(parseDms('36 51 N 75 58 N')).toBeNull()
    expect(parseDms('36 75 N 75 58 W')).toBeNull()
    expect(parseDms('Nags Head NC')).toBeNull()
  })

  it('Google Maps and Apple Maps links, the place’s name kept', () => {
    const g = parsePasted('https://www.google.com/maps/place/Rudee+Inlet/@36.8312,-75.9696,15z')
    expect(g).toEqual({ at: { lat: 36.8312, lon: -75.9696 }, how: 'link', label: 'Rudee Inlet' })
    near(at('https://www.google.com/maps?q=36.85,-75.97'), 36.85, -75.97)
    near(at('https://maps.google.com/?ll=36.85,-75.97'), 36.85, -75.97)
    near(at('https://www.google.com/maps/place/X/@36.9,-76,15z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d36.8312!4d-75.9696'), 36.8312, -75.9696)
    near(at('https://maps.apple.com/?ll=36.85,-75.97&q=Pin'), 36.85, -75.97)
    near(at('https://maps.apple.com/?sll=36.85,-75.97'), 36.85, -75.97)
    expect(parsePasted('https://maps.app.goo.gl/abc123')).toEqual({ short: true })
  })

  it('a full plus code; a short one needs a place looked up and is not read', () => {
    /* 36.85, -75.97 encoded by hand from the Open Location Code spec (base 20, lat + 90, lon + 180): 8 7 | 8 6 | V 2 | 2 J | 2 2. Decoded, the centre of its 14 m cell. */
    near(parsePlusCode('8786V22J+22'), 36.85006, -75.96994, 1e-5)
    near(parsePlusCode('8786v22j+22'), 36.85006, -75.96994, 1e-5)
    /* Padded to the 1-degree cell: its centre. */
    near(parsePlusCode('87F60000+'), 39.5, -75.5, 1e-9)
    expect(parsePlusCode('RW25+XX')).toBeNull()
    expect(parsePasted('RW25+XX Virginia Beach')).toBeNull()
  })

  it('words are words: a name, a zip, an address are searched, not read as a position', () => {
    for (const w of ['Rudee Inlet', '23451', '2101 Atlantic Ave Virginia Beach', '1st Street Jetty', 'Lisbon', 'sandbrige', 'N Virginia Dare Trail']) expect(parsePasted(w), w).toBeNull()
  })
})

describe('the recent searches, on this phone only', () => {
  const mem = () => {
    const m = new Map<string, string>()
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m }
  }

  it('the last ten, newest first, a place once, and Clear empties them', () => {
    const s = mem()
    for (let i = 0; i < 12; i += 1) addRecent({ name: `P${i}`, where: '', at: { lat: 36 + i / 10, lon: -75 }, type: null }, s)
    addRecent({ name: 'P5', where: '', at: { lat: 36.5, lon: -75 }, type: 'Beach' }, s)
    const got = readRecents(s)
    expect(got).toHaveLength(RECENT_MAX)
    expect(got[0]).toEqual({ name: 'P5', where: '', at: { lat: 36.5, lon: -75 }, type: 'Beach' })
    expect(got.filter((r) => r.name === 'P5')).toHaveLength(1)
    expect([...s.m.keys()]).toEqual([RECENT_KEY])
    clearRecents(s)
    expect(readRecents(s)).toEqual([])
  })

  it('a broken or missing store is an empty list, never a throw', () => {
    expect(readRecents(null)).toEqual([])
    const s = mem()
    s.setItem(RECENT_KEY, '{not json')
    expect(readRecents(s)).toEqual([])
    s.setItem(RECENT_KEY, JSON.stringify([{ name: 'x' }, { name: 'ok', where: '', at: { lat: 1, lon: 2 } }]))
    expect(readRecents(s)).toEqual([{ name: 'ok', where: '', at: { lat: 1, lon: 2 }, type: null }])
  })
})
