import { describe, expect, it } from 'vitest'
import { isOffNow, OFF_NOW_MS, percentLine, readoutBeside, seaLine, stationLine, swellLine, tideLines, windLine, type ReadoutIn } from './markerReadout.ts'

/* Batch FIX, Section 2.3: the card beside the marker, never on it. LayerMarker.tsx's gap and edge, a 390 x 700 map, the 44 px ring. */
describe('where the readout sits', () => {
  const base: ReadoutIn = { px: 195, py: 350, w: 200, h: 70, boxW: 390, boxH: 700, gap: 30, edge: 8 }
  const RING = 22
  /* The card's box and the ring's box share no pixel. */
  const apart = (r: ReadoutIn) => {
    const at = readoutBeside(r)
    const w = at.maxWidth ?? r.w
    const ringL = r.px - RING
    const ringR = r.px + RING
    return at.x >= ringR || at.x + w <= ringL
  }
  it('the old bug: a 200 px card on a marker in the middle of a 390 px phone fits on neither side, and is not put over it', () => {
    /* The old rule: x = max(EDGE, px - GAP - w) = max(8, -35) = 8, the card from 8 to 208 over a marker at 195. */
    const old = Math.max(8, base.px - base.gap - base.w)
    expect(old < base.px && old + base.w > base.px).toBe(true)
    const at = readoutBeside(base)
    expect(apart(base)).toBe(true)
    expect(at.maxWidth).toBe(157)
  })
  it('to the right when it fits there', () => {
    expect(readoutBeside({ ...base, px: 100 })).toEqual({ x: 130, y: 315, side: 'right', maxWidth: null })
  })
  it('to the left near the right edge', () => {
    expect(readoutBeside({ ...base, px: 340 })).toEqual({ x: 110, y: 315, side: 'left', maxWidth: null })
  })
  it('held inside the map top and bottom, and still beside', () => {
    expect(readoutBeside({ ...base, px: 100, py: 10 }).y).toBe(8)
    expect(readoutBeside({ ...base, px: 100, py: 695 }).y).toBe(622)
  })
  it('never on the marker, anywhere across the screen, for any card width', () => {
    for (let px = 0; px <= 390; px += 5) for (const w of [80, 150, 200, 260]) expect(apart({ ...base, px, w }), `px ${px} w ${w}`).toBe(true)
  })
})

/* The boards' readout (docs/mockups/Map_Timeline_Wind.png, Map_Timeline_Tide.png). */
describe('the marker readout', () => {
  it('wind: speed, where from, gusts', () => {
    expect(windLine(9.2, 337.5, 13, 'kt')).toBe('9 kt NNW · gusts 13')
    expect(windLine(9, null, null, 'mph')).toBe('9 mph')
  })
  /* SIMPLE-8, 3.4 (8 Dec: "5 kt SSW · g6", "2 kt · g2"). */
  it('no shorthand: "gusts 13", never "g13"; gusts within 3 kt not said; under 3 kt "Calm"', () => {
    expect(windLine(5.2, 202.5, 6.4, 'kt')).toBe('5 kt SSW')
    expect(windLine(5, 202.5, 8, 'kt')).toBe('5 kt SSW')
    expect(windLine(5, 202.5, 8.2, 'kt')).toBe('5 kt SSW · gusts 8')
    expect(windLine(2.2, 200, 2.4, 'kt')).toBe('Calm')
    expect(windLine(2.9, null, 12, 'kt')).toBe('Calm')
    expect(windLine(3, 0, null, 'kt')).toBe('3 kt N')
    /* The rules are in knots whatever the unit: 1 kt = 1.15078 mph. */
    const mph = 1.15078
    expect(windLine(2.9 * mph, 0, 4 * mph, 'mph', mph)).toBe('Calm')
    expect(windLine(5 * mph, 0, 7.9 * mph, 'mph', mph)).toBe('6 mph N')
    expect(windLine(5 * mph, 0, 8.5 * mph, 'mph', mph)).toBe('6 mph N · gusts 10')
    for (const [v, g] of [[2, 2], [5, 6], [9, 13], [20, 31]]) expect(windLine(v, 90, g, 'kt')).not.toMatch(/\bg\d+\b/)
  })
  it('a dash, never a zero, when the forecast did not say', () => {
    expect(windLine(null, 10, 3, 'kt')).toBe('— kt')
    expect(percentLine(null, 'cloud')).toBe('— cloud')
    expect(tideLines(null, null, null)).toEqual(['— ft'])
  })
  it('swell at sea; nothing on land', () => {
    expect(swellLine(0.7, 12.2, 67.5)).toBe('swell 0.7 ft 12 s ENE')
    expect(swellLine(null, 12, 67.5)).toBeNull()
  })
  it('the nearest station with its age', () => {
    expect(stationLine('KNTU', 13, 0, 'kt', '1 h ago')).toBe('KNTU 13 kt N · 1 h ago')
    expect(stationLine('KNTU', 0.4, null, 'kt', null)).toBe('KNTU calm')
    expect(stationLine('KNTU', 5, null, 'kt', null)).toBe('KNTU 5 kt variable')
  })
  it('tide: level, which way, the next turn', () => {
    expect(tideLines(2.44, 'falling', { kind: 'low', feet: 0.5, at: '2:24 PM' })).toEqual(['2.4 ft · falling', 'low 0.5 ft at 2:24 PM'])
    expect(tideLines(3, 'slack', null)).toEqual(['3.0 ft · turning'])
  })
  it('cloud and rain as a %', () => {
    expect(percentLine(62.4, 'cloud')).toBe('62% cloud')
    expect(percentLine(140, 'rain')).toBe('100% chance of rain')
  })
  it('never says safe or clear', () => {
    const all = [windLine(0, 0, 0, 'kt'), percentLine(0, 'cloud'), percentLine(0, 'rain'), stationLine('X', 0, 0, 'kt', null), ...tideLines(0, 'slack', null)].join(' ')
    expect(all).not.toMatch(/safe|clear/i)
  })
})

/*
 * Batch SIMPLE-4, Section 2.5: off now, the map's readout said "swell 0.3 ft" (a raw
 * partition at the marker) beside a home Surf tile of "2–3 ft", and a station's
 * reading from now beside a forecast hour.
 */
describe('the readout off now', () => {
  const now = new Date('2026-11-26T15:10:00Z')
  const call = { words: '2–3 ft', size: 'Fair', quality: 'Fair' }
  const partition = { ft: 0.3, s: 11, fromDeg: 90 }
  it('an hour or more from now is off now; the hour that holds now is not', () => {
    expect(isOffNow(new Date(now.getTime() + 20 * 60_000), now)).toBe(false)
    expect(isOffNow(new Date(now.getTime() - 59 * 60_000), now)).toBe(false)
    expect(isOffNow(new Date(now.getTime() + OFF_NOW_MS), now)).toBe(true)
    expect(isOffNow(new Date(now.getTime() + 26 * 3_600_000), now)).toBe(true)
    expect(isOffNow(null, now)).toBe(false)
  })
  it("at the spot, the surf call in the home tile's words, never the partition", () => {
    expect(seaLine({ atSpot: true, hourCall: call, dayCall: null, swell: partition })).toBe('surf 2–3 ft · Fair')
    expect(seaLine({ atSpot: true, hourCall: null, dayCall: call, swell: partition })).toBe("surf 2–3 ft · Fair · day's peak")
    /* Not in hand yet: a dash, not 0.3 ft. */
    expect(seaLine({ atSpot: true, hourCall: null, dayCall: null, swell: partition })).toBe('surf —')
    for (const c of [call, null]) expect(seaLine({ atSpot: true, hourCall: c, dayCall: null, swell: partition })).not.toMatch(/0\.3/)
  })
  it('at the spot on land: no sea line at all', () => {
    expect(seaLine({ atSpot: true, hourCall: null, dayCall: null, swell: null })).toBeNull()
  })
  it('away from the spot, at sea: the swell at the marker, as before', () => {
    expect(seaLine({ atSpot: false, hourCall: null, dayCall: null, swell: partition })).toBe('swell 0.3 ft 11 s E')
    expect(seaLine({ atSpot: false, hourCall: null, dayCall: null, swell: null })).toBeNull()
  })
})
