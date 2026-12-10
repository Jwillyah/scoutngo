import { readFileSync } from 'node:fs'
import { getPosition, getTimes } from 'suncalc'
import { describe, expect, it } from 'vitest'
import { eventCall, type CallRead } from '../src/core/briefing.ts'
import type { FireVerdict } from '../src/core/fireOutlook.ts'
import { satRead, type SatRead } from '../src/core/goesNowcast.ts'
import { parseMetarSky } from '../src/core/metar.ts'
import { deckOf, eventFace, NOW_STATION_MS, nowSky, type EventFaceIn } from '../src/core/skyFace.ts'
import { colorHeadline } from '../src/core/skyPage.ts'
import { skyScene } from '../src/core/skyScene.ts'
import { stationWord } from '../src/core/skyWord.ts'
import { formatClock } from '../src/core/timezone.ts'

/*
 * 6 DEC, 4:57 PM, NEAR NORFOLK (Batch SIMPLE-6, H13): the Sky page said two
 * things at once. fixtures/truth/2026-12-06-norfolk-sunset.json keeps what it
 * said and the inputs (KNTU's own reports; the models and the satellite built
 * from the batch's truth log, nothing was recorded).
 *
 *   Sunset  "Color unlikely" over "The mid deck and the high cloud are lit
 *           from under through a gap toward the sun.", and "pink ENE behind
 *           you" in the headline's subline
 *   Now     "Overcast" over "Scattered 7,500 ft · KNTU 62 min"
 */
const truth = JSON.parse(readFileSync('fixtures/truth/2026-12-06-norfolk-sunset.json', 'utf8'))
const inp = truth.inputs
const TZ = 'America/New_York'
const venue = { lat: 36.85, lon: -76.29 }
const sunset = getTimes(new Date('2026-12-06T17:00:00Z'), venue.lat, venue.lon).sunset as Date
const sun = getPosition(sunset, venue.lat, venue.lon)
const at = (hhmm: string) => new Date(`2026-12-06T${hhmm}-05:00`)
const clock = (d: Date) => formatClock(d, TZ)
const metar = (m: string) => parseMetarSky(m)!
const kntu = (i: number) => ({ sky: metar(inp.kntu[i].metar), at: new Date(inp.kntu[i].at) })

/* The models' mean sky as the page drew it: the mid deck and the high cloud lit, the gap toward the sun open. */
const layer = (l: 'low' | 'mid' | 'high', heightM: number, cover: number, fires: boolean) => ({
  layer: l,
  heightM,
  cover,
  canvas: cover >= 10,
  reachKm: null,
  strip: null,
  times: null,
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
const sky = { model: 'sky', fires: true, layers: [layer('high', 8000, inp.cloudsMapAt1623.high, true), layer('mid', 3000, inp.cloudsMapAt1623.mid, true), layer('low', 1000, inp.cloudsMapAt1623.low, false)] }
/* The opposite sky's pink: the mean sky sees it, but only 1 of 5 models do (it does not count). */
const glow = (agree: number) => ({ sky: { cover: 40, canvas: 1, gap: 0.6, fires: true, belt: false, score: 0.4 }, agree, of: 5, best: false, counts: agree >= 2, window: { from: new Date(sunset.getTime() + 2 * 60_000), to: new Date(sunset.getTime() + 15 * 60_000) }, sunAzDeg: sun.azimuth, overWater: false })
const verdictOf = (word: 'possible' | 'unlikely', agree: number, pinkAgree = 1) =>
  ({
    word,
    line: word === 'possible' ? 'Color possible' : `Color unlikely: only ${agree} of 5 models see lit mid deck`,
    agree,
    of: 5,
    perLayer: [],
    models: [],
    sky,
    why: null,
    station: null,
    afterglow: glow(pinkAgree),
  }) as unknown as FireVerdict

/* The satellite at 4:45 PM as the truth log describes 4:50-5:00: cold cloud over you, deep cloud the whole way toward the sun. */
function sat(): SatRead {
  const s = inp.satellite
  const samples = Array.from({ length: 41 }, (_, i) => ({ km: i * 10, c: i * 10 <= 50 ? s.overColdC : i * 10 >= 100 ? s.farColdC : s.overColdC }))
  const r = satRead(samples, new Date(s.frameAt), inp.airC)
  if (r === null) throw new Error('no satellite read built')
  return r
}

const face = (read: CallRead, verdict: FireVerdict, over: Partial<EventFaceIn> = {}) =>
  eventFace({ kind: 'sunset', event: sunset, read, verdict, doubt: null, fog: null, sun, station: null, facingDeg: null, miles: true, loading: false, clock, ...over })

describe('H13.1: the headline and the why are one state', () => {
  const possible = verdictOf('possible', 2)
  const read = eventCall(possible, 'sunset', sunset, at('16:57:00'), sat())
  it('the evening: the satellite made the call Skip at 4:57 under a mean sky the models light', () => {
    expect(read.call).toBe('Skip')
    /* Batch SIMPLE-6, H12: 2 of 5 models light it, so the Skip is step 2, "A little" (src/core/skyStep.ts); Jwilly graded the evening about 2 of 5. */
    expect(colorHeadline(read)).toBe('A little')
    expect(possible.sky.layers.filter((l) => l.fires).map((l) => l.layer)).toEqual(['high', 'mid'])
  })
  it('the picture under a Skip never lights a layer and never says lit (it said "The mid deck and the high cloud are lit from under through a gap toward the sun.")', () => {
    const lit = possible.sky.layers.map((l) => ({ layer: l.layer, baseFt: l.heightM * 3.28084, cover: l.cover, lit: l.fires, measured: false, by: null }))
    const s = skyScene({ kind: 'sunset', sunAzDeg: sun.azimuth, sunAltDeg: sun.altitude, call: 'Skip', layers: lit, gap: 'open', fog: null, facingDeg: null, miles: true })!
    expect(s.sentence).not.toMatch(/lit from under|gap toward the sun/)
    expect(s.layers.some((l) => l.lit)).toBe(false)
    expect(s.gap).toBeNull()
  })
  it("the why line is the call's own reason: the satellite's deep cloud toward the sun", () => {
    const f = face(read, possible)
    expect(f.why).toBe('The satellite sees deep cloud 100% of the way to the sun, 100-400 km.')
    expect(f.why).not.toMatch(/\blit\b/)
    expect(f.scene?.layers.some((l) => l.lit)).toBe(false)
  })
  it('the other way to the same page: a verdict of unlikely (1 of 5) under a mean sky that lights', () => {
    const unlikely = verdictOf('unlikely', 1)
    const r = eventCall(unlikely, 'sunset', sunset, at('16:57:00'))
    expect(r.call).toBe('Skip')
    const f = face(r, unlikely)
    expect(f.why).toBe('Only 1 of 5 models see lit mid deck.')
    expect(f.scene?.layers.some((l) => l.lit)).toBe(false)
  })
  it('with the same sky and a call that stands (Possible), the picture lights what the models light', () => {
    const r = eventCall(possible, 'sunset', sunset, at('16:20:00'))
    expect(r.call).toBe('Maybe')
    const f = face(r, possible)
    expect(f.why).toBe('The mid deck and the high cloud are lit from under through a gap toward the sun.')
  })
  it('every call, both verdicts, with and without the satellite: a why that says lit is never under the bottom step', () => {
    let looked = 0
    for (const v of [possible, verdictOf('unlikely', 1)])
      for (const s of [null, sat()])
        for (const t of ['16:20:00', '16:45:00', '16:57:00']) {
          const r = eventCall(v, 'sunset', sunset, at(t), s)
          for (const call of ['Go', 'Maybe', 'Skip', null] as const) {
            const f = face({ ...r, call }, v)
            looked += 1
            if (/lit from under/.test(f.why ?? '') || f.scene?.layers.some((l) => l.lit)) expect(call === 'Go' || call === 'Maybe', `${t} ${call} ${f.why}`).toBe(true)
          }
        }
    expect(looked).toBe(48)
  })
})

describe('H13.2: the opposite sky is its own line, only on its own evidence', () => {
  it('1 of 5 models see the pink: no line (the page said "pink ENE behind you" from the mean sky alone)', () => {
    const r = eventCall(verdictOf('possible', 2, 1), 'sunset', sunset, at('16:20:00'))
    expect(r.call).toBe('Maybe')
    expect(face(r, verdictOf('possible', 2, 1)).behind).toBeNull()
  })
  it('it counts (2 of 5) and the call stands: a line of its own, the sun on the other side', () => {
    const v = verdictOf('possible', 2, 2)
    const r = eventCall(v, 'sunset', sunset, at('16:20:00'))
    expect(face(r, v).behind).toMatch(/^Pink on the clouds to the ENE \(behind you\), 4:50 PM–5:03 PM$/)
  })
  it('it counts but the call is Skip (the satellite shut the light out): no line', () => {
    const v = verdictOf('possible', 2, 2)
    const r = eventCall(v, 'sunset', sunset, at('16:57:00'), sat())
    expect(r.call).toBe('Skip')
    expect(face(r, v).behind).toBeNull()
  })
  it("the headline's subline never carries the pink; the page shows the line on its own", () => {
    const page = readFileSync('src/components/SkyPage.tsx', 'utf8')
    const sub = page.slice(page.indexOf('const sub ='), page.indexOf('const sub =') + 400)
    expect(sub).toMatch(/look === null \? null : `look/)
    expect(sub).not.toMatch(/pink/)
    expect(page).toMatch(/data-opposite-sky/)
    expect(page).toMatch(/face\.behind/)
  })
})

describe('H13.3: a report over 45 min old does not say the sky now', () => {
  const stale = kntu(1)
  const now = at('16:57:40')
  it('the evidence: one KNTU report gave both words, its worst group to the hero and its deck under 20,000 ft to the row', () => {
    expect(stationWord(stale.sky)).toBe('Overcast')
    expect(deckOf(stale.sky.groups)).toMatchObject({ amount: 'SCT', baseFt: 7500 })
    expect(Math.round((now.getTime() - stale.at.getTime()) / 60_000)).toBe(62)
    expect(NOW_STATION_MS).toBe(45 * 60_000)
  })
  it('at 62 min: Now is the satellite\'s, the row keeps the report with its age said as old', () => {
    const n = nowSky(stale, { read: sat(), event: sunset }, { low: 5, mid: 91, high: 100 }, now)
    expect(n.from).toBe('satellite')
    expect(n.word).toBe('Cloud overhead')
    expect(n.station).toBeNull()
    expect(n.stationDetail).toBe('KNTU · 62 min old')
  })
  it('no satellite read for now: the forecast, never the old report', () => {
    const n = nowSky(stale, null, { low: 5, mid: 91, high: 100 }, now)
    expect(n.from).toBe('forecast')
    expect(n.word).toBe('Overcast')
    const none = nowSky(stale, null, null, now)
    expect(none.word).toBeNull()
    expect(none.from).toBeNull()
  })
  it('a satellite frame over 45 min old, or carried to an event over 45 min off, is not now', () => {
    const old = sat()
    expect(nowSky(stale, { read: old, event: sunset }, null, new Date(old.at.getTime() + 46 * 60_000)).from).toBeNull()
    expect(nowSky(stale, { read: old, event: new Date(old.at.getTime() + 2 * 3_600_000) }, null, now).from).toBeNull()
  })
  it('a report under 45 min old is Now\'s, its age as it was', () => {
    const n = nowSky(kntu(2), null, null, at('17:10:00'))
    expect(n.from).toBe('station')
    expect(n.stationDetail).toBe('KNTU · 14 min')
  })
  it('the page reads Now from nowSky, the station row from its detail', () => {
    const page = readFileSync('src/components/SkyPage.tsx', 'utf8')
    expect(page).toMatch(/nowSky\(/)
    expect(page).toMatch(/detail: sky\.stationDetail/)
  })
})
