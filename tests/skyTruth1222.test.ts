import { readFileSync } from 'node:fs'
import { getPosition, getTimes } from 'suncalc'
import { describe, expect, it } from 'vitest'
import { facesTheSun, offset, rankSpots, scoreGrid, type PointSky, type RankedSpot } from '../src/core/bestSky.ts'
import { eventCall, type CallRead } from '../src/core/briefing.ts'
import { betterAt, betterHeadline } from '../src/core/colorTonightLines.ts'
import { colorWindowOf, upperCloudPct, UPPER_PRESENT_PCT, widenWindow, windowEdge } from '../src/core/colorWindow.ts'
import type { FireVerdict } from '../src/core/fireOutlook.ts'
import { colorEdge, COLOR_EDGE_DEG, twilightEdge } from '../src/core/lastLight.ts'
import { skyFloor } from '../src/core/skyFloor.ts'
import { freezeWords, frozenStepOf } from '../src/core/skyFreeze.ts'
import { lightMarks, lightTimeline } from '../src/core/skyPage.ts'
import { confidenceLine, skyStep } from '../src/core/skyStep.ts'
import { formatClock } from '../src/core/timezone.ts'
import { STARTER_SPOTS } from '../src/data/bestSkySpots.ts'
import { SURF_SPOTS } from '../src/data/surfSpots.ts'
import { FROZEN_CALLS_KEY, freezeCall, frozenCall, readFrozenCalls } from '../src/lib/frozenCalls.ts'

/*
 * THE 21-22 DEC SKY TRUTH (SIMPLE-8d-2c 2; docs/design/truth-2026-12-21.md),
 * near Norfolk and the Virginia Beach oceanfront.
 */
const TZ = 'America/New_York'
const OCEANFRONT = { lat: 36.85, lon: -75.98 }
const clock = (d: Date) => formatClock(d, TZ)
const sunrise22 = getTimes(new Date('2026-12-22T17:00:00Z'), OCEANFRONT.lat, OCEANFRONT.lon).sunrise as Date
const sunset21 = getTimes(new Date('2026-12-21T17:00:00Z'), OCEANFRONT.lat, OCEANFRONT.lon).sunset as Date
const az = (t: Date) => getPosition(t, OCEANFRONT.lat, OCEANFRONT.lon).azimuth

/* ------------------------------------------------------------------ 2.1 */
describe('2.1: a spot qualifies only when its view faces the sun (±60°, or its own wider view)', () => {
  const byId = (id: string) => STARTER_SPOTS.find((s) => s.id === id)!
  const croatan = SURF_SPOTS.find((s) => s.id === 'vb-croatan')!
  it('22 Dec sunrise, the sun at about 119° (suncalc)', () => {
    expect(Math.round(az(sunrise22))).toBe(119)
  })
  it('Crab Creek (faces SW) and Lynnhaven Inlet (WSW) are out; Ft Story, Rudee, Sandbridge and Croatan (its surf-spot facing, 100°) are in', () => {
    const a = az(sunrise22)
    expect(facesTheSun(byId('crab-creek'), a)).toBe(false)
    expect(facesTheSun(byId('lynnhaven-inlet'), a)).toBe(false)
    for (const id of ['fort-story', 'rudee-inlet', 'sandbridge', 'vb-pier']) expect(facesTheSun(byId(id), a), id).toBe(true)
    expect(facesTheSun({ facing: croatan.facing, openDeg: 0 }, a)).toBe(true)
  })
  /*
   * First Landing is in Jwilly's sunrise list, but its starter entry faces
   * 300° (WNW, over the bay), open ±80°: 179° from this sun. The rule reads
   * the data as it is; whether First Landing's view faces the sunrise is
   * Jwilly's call on the data, not the rule's.
   */
  it.fails('First Landing for the sunrise (its data faces WNW: for Jwilly)', () => {
    expect(facesTheSun(byId('first-landing'), az(sunrise22))).toBe(true)
  })
  it('21 Dec sunset (~241°): the W-facing ones', () => {
    const a = az(sunset21)
    const inIds = STARTER_SPOTS.filter((s) => facesTheSun(s, a)).map((s) => s.id)
    expect(inIds).toEqual(expect.arrayContaining(['lynnhaven-inlet', 'lesner-bridge', 'crab-creek', 'first-landing', 'back-bay']))
    for (const id of ['fort-story', 'rudee-inlet', 'sandbridge', 'vb-pier']) expect(inIds).not.toContain(id)
  })
  it('the ranking: cloud lit overhead everywhere no longer makes a SW-facing spot a sunrise pick (on the old code Crab Creek and Lynnhaven ranked)', () => {
    const pts: PointSky[] = []
    for (let i = -4; i <= 4; i += 1) for (let j = -4; j <= 4; j += 1) pts.push({ lat: 36.85 + i * 0.05, lon: -76.05 + j * 0.05, low: 0, mid: 0, high: 50 })
    const grid = scoreGrid(pts, az(sunrise22))
    const ids = rankSpots(grid, STARTER_SPOTS, az(sunrise22), OCEANFRONT).map((r) => r.spot.id)
    expect(ids).not.toContain('crab-creek')
    expect(ids).not.toContain('lynnhaven-inlet')
    expect(ids).toContain('fort-story')
    expect(ids).toContain('rudee-inlet')
  })
  it('a spot whose facing is not known is not ruled out (scored overhead only)', () => {
    expect(facesTheSun({ facing: null, openDeg: 0 }, 119)).toBe(true)
  })
})

/* ------------------------------------------------------------------ 2.2 */
describe('2.2: the headline names the better spot, its distance and 16-point direction from code', () => {
  const ft = STARTER_SPOTS.find((s) => s.id === 'fort-story')!
  /* Nine miles SW of Ft Story: Ft Story is 9 mi NE. */
  const you = offset(ft.at, 225, 9 * 1.609344)
  const ranked = [{ spot: { ...ft, kind: undefined }, score: 0.6, word: 'Likely', view: 'faces NE over water', why: [], seesSun: true, tie: { aimDeg: 70, inView: 1, water: true, km: 14 } }] as RankedSpot[]
  it('Flat here, Good at Ft Story: "Flat here · Good 9 mi NE at Ft Story"', () => {
    expect(betterHeadline('Flat', betterAt(ranked, 1, you, true))).toBe('Flat here · Good 9 mi NE at Ft Story')
  })
  it('no better spot: the call alone', () => {
    expect(betterHeadline('Good', betterAt(ranked, 4, you, true))).toBe('Good')
  })
  it('the Sky page headline reads it (source)', () => {
    const src = readFileSync('src/components/SkyPage.tsx', 'utf8')
    expect(src).toMatch(/betterHeadline\(colorHeadline\(read\), better\)/)
    expect(src.match(/value: headValue/g)?.length).toBe(2)
  })
})

/* ------------------------------------------------------------------ 2.3 */
describe('2.3: the call freezes when the colour window opens', () => {
  const w = { from: new Date('2026-12-22T11:35:00Z'), to: sunrise22 }
  it('before the window: the live call', () => {
    expect(freezeWords('sunrise', w, 1, 1, new Date('2026-12-22T11:00:00Z'))).toBeNull()
  })
  it('during: "Called Flat · now looks good"; the same step, "Called Flat"', () => {
    expect(freezeWords('sunrise', w, 1, 4, new Date('2026-12-22T12:00:00Z'))).toBe('Called Flat · now looks good')
    expect(freezeWords('sunrise', w, 1, 1, new Date('2026-12-22T12:00:00Z'))).toBe('Called Flat')
  })
  it('after: "This morning: called Flat" / "This evening: called …"', () => {
    expect(freezeWords('sunrise', w, 1, 4, new Date('2026-12-22T12:36:00Z'))).toBe('This morning: called Flat')
    expect(freezeWords('sunset', w, 2, 2, new Date('2026-12-22T12:36:00Z'))).toBe('This evening: called A little')
  })
  it('the frozen step is the last one the phone showed before the window', () => {
    const marks = [
      { at: Date.parse('2026-12-22T11:00:00Z'), step: 2 as const },
      { at: Date.parse('2026-12-22T11:30:00Z'), step: 1 as const },
      { at: Date.parse('2026-12-22T11:50:00Z'), step: 4 as const },
    ]
    expect(frozenStepOf(marks, w.from)).toBe(1)
    expect(frozenStepOf(marks.slice(2), w.from)).toBeNull()
  })
  it('kept on the phone, one small versioned key, written once per event', () => {
    const mem = new Map<string, string>()
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) }
    const e = { date: '2026-12-22', event: 'sunrise' as const, at: sunrise22.getTime(), spot: '36.850,-75.980', call: 1 as const, window: { from: w.from.getTime(), to: w.to.getTime() } }
    freezeCall(e, store)
    freezeCall({ ...e, call: 4 }, store)
    expect(FROZEN_CALLS_KEY).toBe('scoutngo.frozenCalls.v1')
    expect(readFrozenCalls(store)).toEqual([e])
    expect(frozenCall(e.spot, 'sunrise', sunrise22, store)?.call).toBe(1)
    expect(Object.keys(JSON.parse(mem.get(FROZEN_CALLS_KEY) as string)[0]).sort()).toEqual(['at', 'call', 'date', 'event', 'spot', 'window'])
  })
})

/* ------------------------------------------------------------------ 2.4 */
describe('2.4: with high or mid cloud, the window opens at the sun −8° (mirror after sunset)', () => {
  it('22 Dec: the −8° edge is about 6:35 AM, before first light (−6°)', () => {
    const e = colorEdge('sunrise', sunrise22, OCEANFRONT.lat, OCEANFRONT.lon) as Date
    expect(COLOR_EDGE_DEG).toBe(-8)
    expect(clock(e)).toMatch(/^6:3[3-7]/)
    expect(e.getTime()).toBeLessThan((twilightEdge('sunrise', sunrise22, OCEANFRONT.lat, OCEANFRONT.lon) as Date).getTime())
  })
  it('only with cloud present (any model, mid or high, 10% or more)', () => {
    expect(windowEdge('sunrise', sunrise22, OCEANFRONT, UPPER_PRESENT_PCT)).not.toBeNull()
    expect(windowEdge('sunrise', sunrise22, OCEANFRONT, 5)).toBeNull()
    expect(windowEdge('sunrise', sunrise22, OCEANFRONT, null)).toBeNull()
    const path = (high: number) => ({ model: 'ecmwf_ifs025', samples: [{ low: 0, mid: 0, high }, { low: 0, mid: 0, high: 0 }] }) as never
    expect(upperCloudPct([path(35), path(0)])).toBe(35)
  })
  it('the Sky page\'s colour window: from 6:35 at sunrise (the −4° glow, ~6:56, on the old code); the bar keeps the sun\'s phases', () => {
    const alt = (t: Date) => getPosition(t, OCEANFRONT.lat, OCEANFRONT.lon).altitude
    const marks = lightMarks('sunrise', sunrise22, alt, twilightEdge('sunrise', sunrise22, OCEANFRONT.lat, OCEANFRONT.lon))
    const band = lightTimeline('sunrise', sunrise22, marks, null, null).find((s) => s.key === 'color')!
    const win = colorWindowOf('sunrise', band, windowEdge('sunrise', sunrise22, OCEANFRONT, 35))!
    expect(clock(win.from)).toMatch(/^6:3[3-7]/)
    expect(win.to.getTime()).toBe(sunrise22.getTime())
    /* Without cloud: today's rule. */
    expect(clock(colorWindowOf('sunrise', band, windowEdge('sunrise', sunrise22, OCEANFRONT, 0))!.from)).toMatch(/^6:5/)
    const src = readFileSync('src/components/SkyPage.tsx', 'utf8')
    expect(src).toMatch(/colorWindowOf\(kind, seg\('color'\), early\)/)
  })
  it('the call\'s own window widens the same way, sunset its end', () => {
    const r = { kind: 'sunset' as const, colorFrom: sunset21, colorTo: new Date(sunset21.getTime() + 15 * 60_000), setUp: null }
    const edge = windowEdge('sunset', sunset21, OCEANFRONT, 40) as Date
    expect(widenWindow(r, edge, 600_000).colorTo).toEqual(edge)
    expect(edge.getTime() - sunset21.getTime()).toBeGreaterThan(35 * 60_000)
  })
})

/* ------------------------------------------------------------------ 2.6 */
describe('2.6: the sky floor', () => {
  const clear = Array(8).fill(0)
  it('clear low and mid toward the sun, clean air: at least 2 ("a pastel glow")', () => {
    expect(skyFloor({ lineCover: clear, lineHigh: clear, aod: null })).toMatchObject({ lo: 2, hi: 2 })
  })
  it('thin high cloud overhead or toward the sun: 2, could go 2-3', () => {
    expect(skyFloor({ lineCover: clear, lineHigh: [30, 20, 0, 0, 0, 0, 0, 0], aod: 0.08 })).toMatchObject({ lo: 2, hi: 3 })
  })
  it('a deck on the line, or hazy air, or nothing said: no floor', () => {
    expect(skyFloor({ lineCover: [10, 90, 90, 90, 90, 90, 90, 90], lineHigh: clear })).toBeNull()
    expect(skyFloor({ lineCover: clear, lineHigh: clear, aod: 0.5 })).toBeNull()
    expect(skyFloor({ lineCover: Array(8).fill(null) })).toBeNull()
  })
  const verdict = (lineCover: number[], lineHigh: number[]): FireVerdict =>
    ({ word: 'unlikely', line: 'Color unlikely: no clouds to catch the light', agree: 0, of: 5, perLayer: [], models: [], sky: { model: 'sky', layers: [] }, why: 'none', station: null, afterglow: null, lineCover, lineHigh, aod: null }) as unknown as FireVerdict
  it('through the call: a clear Skip is 2 (it was 1 on the old code), the why says the glow', () => {
    const r = eventCall(verdict(clear, clear), 'sunset', sunset21, new Date(sunset21.getTime() - 90 * 60_000), null, { venue: OCEANFRONT } as never)
    expect(r.call).toBe('Skip')
    expect(skyStep(r)).toBe(2)
    expect(r.why).toMatch(/pastel glow/)
    const thin = eventCall(verdict(clear, [25, 0, 0, 0, 0, 0, 0, 0]), 'sunset', sunset21, new Date(sunset21.getTime() - 90 * 60_000), null, { venue: OCEANFRONT } as never)
    expect(confidenceLine(thin)).toBe('could go 2–3')
  })
  it('the overcast cap still wins when the gap is shut', () => {
    const lid = Array(8).fill(95)
    const r: CallRead = eventCall(verdict(lid, clear), 'sunset', sunset21, new Date(sunset21.getTime() - 30 * 60_000), null, { venue: OCEANFRONT, sky: { sky: { station: 'KORF', groups: [{ amount: 'OVC', baseFt: 1200 }] }, at: new Date(sunset21.getTime() - 40 * 60_000) } } as never)
    expect(r.floor ?? null).toBeNull()
    expect(skyStep(r)).toBe(1)
  })
})
