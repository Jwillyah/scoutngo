import { readFileSync } from 'node:fs'
import { getPosition, getTimes } from 'suncalc'
import { describe, expect, it } from 'vitest'
import { eventCall } from '../src/core/briefing.ts'
import type { FireVerdict } from '../src/core/fireOutlook.ts'
import { satRead, type SatRead } from '../src/core/goesNowcast.ts'
import { strip, stripTimes } from '../src/core/skyColour.ts'
import { skyStep } from '../src/core/skyStep.ts'
import { CLOSING_KM, gapClosing, goldenWindow, PEAK_HALF_MS, peakOf, skyTrend } from '../src/core/skyTrend.ts'
import { formatClock } from '../src/core/timezone.ts'

/*
 * NOW OR WAIT (Batch SIMPLE-6, H10), on the 6 Dec sunset near Norfolk
 * (fixtures/truth/2026-12-06-norfolk-sunset.json): 4:15 to 5:20 PM. The call
 * was Possible all afternoon (step 3, Some color); at 4:26 Jwilly could not
 * tell whether it was "the best of the night or just getting better".
 *
 * The peak is the colour clock's: the high cloud's deepest red, worked out
 * by src/core/skyColour.ts strip + stripTimes from the fixture's built
 * colour-clock inputs (inputs.colorClock), not typed in.
 */
const truth = JSON.parse(readFileSync('fixtures/truth/2026-12-06-norfolk-sunset.json', 'utf8'))
const inp = truth.inputs
const TZ = 'America/New_York'
const venue = { lat: 36.85, lon: -76.29 }
const sunset = getTimes(new Date('2026-12-06T17:00:00Z'), venue.lat, venue.lon).sunset as Date
const at = (hhmm: string) => new Date(`2026-12-06T${hhmm}:00-05:00`)
const clock = (d: Date) => formatClock(d, TZ)
const alt = (t: Date) => getPosition(t, venue.lat, venue.lon).altitude

const timesOf = (heightM: number, reachKm: number) => stripTimes(strip({ layer: 'high', heightM, reachKm }, sunset, alt, inp.colorClock.aod))
const layer = (l: 'low' | 'mid' | 'high', heightM: number, cover: number, fires: boolean, reachKm: number | null) => ({
  layer: l,
  heightM,
  cover,
  canvas: cover >= 10,
  reachKm,
  strip: null,
  times: fires && reachKm !== null ? timesOf(heightM, reachKm) : null,
  open: fires ? 0.7 : null,
  gap: fires ? ('open' as const) : null,
  gapBy: null,
  pastPath: false,
  openBy: null,
  under: [],
  hiddenBy: null,
  fires,
  why: fires ? null : ('none' as const),
})
const cc = inp.colorClock
const verdict = {
  word: 'possible',
  line: 'Color possible',
  agree: 2,
  of: 5,
  perLayer: [],
  models: [],
  sky: { model: 'sky', fires: true, layers: [layer('high', cc.high.heightM, inp.cloudsMapAt1623.high, true, cc.high.reachKm), layer('mid', cc.mid.heightM, inp.cloudsMapAt1623.mid, true, cc.mid.reachKm), layer('low', 1000, inp.cloudsMapAt1623.low, false, null)] },
  why: null,
  station: null,
  afterglow: null,
} as unknown as FireVerdict

const read = eventCall(verdict, 'sunset', sunset, at('16:20'))
const step = skyStep(read)
const peak = peakOf(read, verdict)
const trendAt = (hhmm: string, over: { closing?: boolean; dramatic?: boolean; step?: 1 | 2 | 3 | 4 | 5 | null } = {}) =>
  skyTrend({ kind: 'sunset', event: sunset, step: over.step === undefined ? step : over.step, peak, lat: venue.lat, lon: venue.lon, closing: over.closing, dramatic: over.dramatic }, at(hhmm), clock)?.text ?? null

describe('H10: the 6 Dec sunset, 4:15 to 5:20 PM', () => {
  it('the inputs: sunset 4:48 PM, the call Some color (step 3), the colour clock\'s deepest red 5:00 PM, civil dusk 5:17 PM', () => {
    expect(clock(sunset)).toBe('4:48 PM')
    expect(read.call).toBe('Maybe')
    expect(step).toBe(3)
    expect(peak).not.toBeNull()
    expect(clock(peak as Date)).toBe('5:00 PM')
    expect(PEAK_HALF_MS).toBe(5 * 60_000)
    expect(clock(goldenWindow('sunset', sunset, venue.lat, venue.lon)!.to)).toBe('5:17 PM')
  })
  it('before the peak: still building, and when the peak is', () => {
    for (const t of ['16:15', '16:26', '16:45', '16:54']) expect(trendAt(t), t).toBe('Some color now · still building · peak ~4:55 PM–5:05 PM')
  })
  it('inside it: peak now, and how long is left', () => {
    expect(trendAt('16:55')).toBe('Peak now · next 10 min')
    expect(trendAt('17:00')).toBe('Peak now · next 5 min')
    expect(trendAt('17:05')).toBe('Peak now · next 1 min')
  })
  it('after it: fading, blue hour until civil dusk; past dusk nothing', () => {
    for (const t of ['17:06', '17:10', '17:17']) expect(trendAt(t), t).toBe('Fading · blue hour until 5:17 PM')
    expect(trendAt('17:18')).toBeNull()
    expect(trendAt('17:20')).toBeNull()
  })
  it('before the golden window (sun over 6°): nothing', () => {
    expect(clock(goldenWindow('sunset', sunset, venue.lat, venue.lon)!.from)).toBe('4:08 PM')
    expect(trendAt('16:05')).toBeNull()
  })
  it('the 4:57 call (the satellite made it Skip, step 2): nothing is said to be good now', () => {
    expect(trendAt('16:57', { step: 2 })).toBeNull()
    expect(trendAt('16:30', { step: null })).toBeNull()
  })
  it('the dramatic sky alone (H9) says it without a step word', () => {
    expect(trendAt('16:30', { step: 2, dramatic: true })).toBe('Still building · peak ~4:55 PM–5:05 PM')
  })
  it('the deck closing the gap, from two frames: go now, before the peak only', () => {
    expect(trendAt('16:30', { closing: true })).toBe('Some color now · gap closing, go now')
    expect(trendAt('16:58', { closing: true })).toBe('Peak now · next 7 min')
  })
  it('no peak known (no layer timed, no under-lit peak): no time is made up', () => {
    expect(skyTrend({ kind: 'sunset', event: sunset, step: 3, peak: null, lat: venue.lat, lon: venue.lon }, at('16:30'), clock)).toBeNull()
  })
  it('the under-lit peak of a reported deck wins over the colour clock (the light steps\' own Peak)', () => {
    const p = at('16:50')
    expect(peakOf({ peak: p }, verdict)?.getTime()).toBe(p.getTime())
  })
})

describe('H10: the gap closing needs two frames', () => {
  const frame = (atIso: string, coldToKm: number): SatRead => {
    const samples = Array.from({ length: 41 }, (_, i) => ({ km: i * 10, c: i * 10 <= coldToKm ? -25 : 15 }))
    const r = satRead(samples, new Date(atIso), inp.airC)
    if (r === null) throw new Error('no read')
    return r
  }
  it('the edge moved CLOSING_KM or more toward the sun, both open: closing', () => {
    expect(CLOSING_KM).toBe(20)
    expect(gapClosing(frame('2026-12-06T21:15:00Z', 60), frame('2026-12-06T21:30:00Z', 100))).toBe(true)
  })
  it('one frame, a still edge, a shut newer frame, or frames too far apart: not said', () => {
    expect(gapClosing(null, frame('2026-12-06T21:30:00Z', 100))).toBe(false)
    expect(gapClosing(frame('2026-12-06T21:15:00Z', 60), frame('2026-12-06T21:30:00Z', 70))).toBe(false)
    expect(gapClosing(frame('2026-12-06T21:15:00Z', 60), frame('2026-12-06T21:30:00Z', 400))).toBe(false)
    expect(gapClosing(frame('2026-12-06T20:15:00Z', 60), frame('2026-12-06T21:30:00Z', 100))).toBe(false)
  })
})

describe('H10: the app keeps the frame before the newest, so two frames are real', () => {
  const frame = (atIso: string, coldToKm: number): SatRead => {
    const samples = Array.from({ length: 41 }, (_, i) => ({ km: i * 10, c: i * 10 <= coldToKm ? -25 : 15 }))
    return satRead(samples, new Date(atIso), inp.airC) as SatRead
  }
  it('one frame read: never closing; a newer frame with the edge further out: closing; the same frame again: no change', async () => {
    const { gapClosingAt, putSatRead } = await import('../src/lib/useBriefing.ts')
    const ev = sunset.getTime()
    putSatRead(1.5, 2.5, ev, frame('2026-12-06T21:15:00Z', 60))
    expect(gapClosingAt(1.5, 2.5, ev)).toBe(false)
    putSatRead(1.5, 2.5, ev, frame('2026-12-06T21:30:00Z', 100))
    expect(gapClosingAt(1.5, 2.5, ev)).toBe(true)
    putSatRead(1.5, 2.5, ev, frame('2026-12-06T21:30:00Z', 100))
    expect(gapClosingAt(1.5, 2.5, ev)).toBe(true)
    putSatRead(1.5, 2.5, ev, frame('2026-12-06T21:40:00Z', 100))
    expect(gapClosingAt(1.5, 2.5, ev)).toBe(false)
  })
  it('the home Sky tile and Sky › Now read the one phrase from src/core/skyTrend.ts', () => {
    const page = readFileSync('src/components/SkyPage.tsx', 'utf8')
    const tile = readFileSync('src/components/TileHome.tsx', 'utf8')
    for (const src of [page, tile]) {
      expect(src).toMatch(/skyTrend\(\{ kind: /)
      expect(src).toMatch(/gapClosingAt\(/)
      expect(src).toMatch(/data-sky-trend/)
    }
    expect(tile).not.toMatch(/trend: null/)
  })
})
