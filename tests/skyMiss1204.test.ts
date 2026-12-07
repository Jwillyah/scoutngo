import { readFileSync } from 'node:fs'
import { getPosition, getTimes } from 'suncalc'
import { describe, expect, it } from 'vitest'
import { eventCall, gapConfirmed, gapTowardSun, GAP_CONFIRMED_MS, type CallObs, type CallRead } from '../src/core/briefing.ts'
import { colorNowLine } from '../src/core/colorNow.ts'
import { compassPoint } from '../src/core/field.ts'
import type { FireVerdict } from '../src/core/fireOutlook.ts'
import { gapRead, type LineStation } from '../src/core/gapWatch.ts'
import { goAlertDue } from '../src/core/goAlert.ts'
import { satRead, type SatRead } from '../src/core/goesNowcast.ts'
import { skyMoment } from '../src/core/homeTiles.ts'
import { parseMetarSky } from '../src/core/metar.ts'
import { colourNowWords, skyCalls, type SkyCallFull } from '../src/core/skyCall.ts'
import { holdCall, LATE_UPGRADE_MS } from '../src/core/skyCallHold.ts'

/*
 * 4 DEC, SUNSET NEAR NORFOLK (Batch SIMPLE-5, A1 and A2): the call went
 * Possible "look ENE" at 4:02 and 4:24 PM, Likely about 4:45, and at 5:01 a
 * "COLOR ON NOW · Sunset color likely 4:47 PM · look WSW" banner under a
 * solid grey deck. fixtures/truth/2026-12-04-norfolk-sunset.json keeps what
 * the app said and the sky did, and the inputs built from the batch's
 * description (nothing was recorded that evening).
 *
 * What made each word (printed in the causes, s1.md):
 *   ENE    the opposite sky's pink: briefing.ts gave the Possible a look of
 *          its own, antiSolar(sun) = 62°, and skyCall.ts used it as THE look
 *   Likely the observed-deck rule (briefing.ts observedDeck): a fresh KORF
 *          deck over you and the satellite's line 19% cold, under its 30%,
 *          once the Sky inputs refreshed; the low deck reads warm in
 *          infrared, so "not cold" was taken for "open"
 */
const truth = JSON.parse(readFileSync('fixtures/truth/2026-12-04-norfolk-sunset.json', 'utf8'))
const TZ = 'America/New_York'
const venue = { lat: 36.85, lon: -76.29 }
const sunset = getTimes(new Date('2026-12-04T17:00:00Z'), venue.lat, venue.lon).sunset as Date
const sunAz = getPosition(sunset, venue.lat, venue.lon).azimuth
const at = (hhmm: string) => new Date(`2026-12-04T${hhmm}:00-05:00`)
const inp = truth.inputs

/* The satellite along the sun's line, as the fixture describes it: the mid deck cold, the low deck warm. */
function sat(frame: Date): SatRead {
  const cold = new Set<number>(inp.lineTowardSun.satColdKm)
  const samples = Array.from({ length: 41 }, (_, i) => ({ km: i * 10, c: cold.has(i * 10) ? inp.lineTowardSun.satColdC : inp.lineTowardSun.satWarmC }))
  const r = satRead(samples, frame, inp.airC)
  if (r === null) throw new Error('no satellite read built')
  return r
}

const metar = (m: string) => parseMetarSky(m)!
const line = (ss: { id: string; name: string; alongKm: number; offKm: number }[]): LineStation[] => ss.map(({ id, name, alongKm, offKm }) => ({ id, name, alongKm, offKm }))
const gapToSun = gapRead({ azimuthDeg: sunAz, line: line(inp.lineTowardSun.stations), reports: new Map(inp.lineTowardSun.stations.map((s: { id: string; metar: string }) => [s.id, metar(s.metar)])), deckFt: 3500 })
const gapBehind = gapRead({ azimuthDeg: inp.oppositeSide.azimuthDeg, line: line(inp.oppositeSide.stations), reports: new Map(inp.oppositeSide.stations.map((s: { id: string; metar: string }) => [s.id, metar(s.metar)])), deckFt: 3500 })

/* The models that evening: no lit layer toward the sun, the opposite sky's pink counting (a Possible by itself). */
const layer = (l: 'low' | 'mid' | 'high', heightM: number) => ({ layer: l, heightM, cover: 85, canvas: true, reachKm: null, strip: null, times: null, open: 0, gap: 'closed' as const, gapBy: null, pastPath: false, openBy: null, under: [], hiddenBy: null, fires: false, why: 'no-gap' as const })
const verdict = {
  word: 'possible',
  line: 'Fire possible',
  agree: 0,
  of: 5,
  perLayer: [],
  models: [],
  sky: { model: 'sky', fires: false, layers: [layer('low', 1100), layer('mid', 2100), layer('high', 8000)] },
  why: null,
  station: null,
  afterglow: { sky: { cover: 60, canvas: 1, gap: 0.6, fires: true, belt: false, score: 1 }, agree: 2, of: 5, best: false, counts: true, window: { from: new Date(sunset.getTime() + 4 * 60_000), to: new Date(sunset.getTime() + 18 * 60_000) }, sunAzDeg: sunAz, overWater: false },
} as unknown as FireVerdict

const korf = (which: 'early' | 'late') => ({ sky: metar(inp.korf[which].metar), at: new Date(inp.korf[which].at) })
const winds = () => [
  { heightM: 1000, mps: 30 * 0.514444, fromDeg: inp.windAloft.fromDeg },
  { heightM: 3000, mps: inp.windAloft.kt * 0.514444, fromDeg: inp.windAloft.fromDeg },
]

/** The call at `now` with what the phone had: `refreshed` false is 4:02 and 4:24 (Sky "3 h ago": the old report, no satellite read), true is after the Sky inputs came in. */
function callAt(now: Date, refreshed: boolean, gap: CallObs['gap'] = null): CallRead {
  const s = refreshed ? sat(new Date(now.getTime() - 15 * 60_000)) : null
  return eventCall(verdict, 'sunset', sunset, now, s, { venue, truth: null, gap: refreshed ? gap : null, gapAt: refreshed ? new Date(now.getTime() - 5 * 60_000) : null, sky: refreshed ? korf('late') : korf('early'), winds })
}

function full(read: CallRead): SkyCallFull {
  const c = skyCalls([{ events: { sunrise: null, sunset }, reads: { sunrise: null, sunset: read }, verdicts: { sunrise: null, sunset: verdict } }], at('16:30'), venue, null, () => null, null, (d) => d.toISOString()).sunset
  return { ...c!, read, call: read.call }
}

describe('A2: "look" is the sun at the sunset, always', () => {
  it('the sun sets at 242° from Norfolk on 4 Dec: WSW, never ENE', () => {
    expect(sunAz).toBeGreaterThan(240)
    expect(sunAz).toBeLessThan(245)
    expect(compassPoint(sunAz)).toBe('WSW')
  })
  it('the Possible at 4:02 and 4:24 PM looks WSW; the opposite sky is said in plain words, behind you', () => {
    for (const t of ['16:02', '16:24']) {
      const r = callAt(at(t), false)
      expect(r.call, t).toBe('Maybe')
      expect(r).not.toHaveProperty('lookDeg')
      expect(r.why).toBe('Possible: pink on the clouds to the ENE (behind you) after the sunset (2 of 5 models).')
      const c = full(r)
      expect(compassPoint(c.sunDeg)).toBe('WSW')
    }
  })
  it('every surface that says "look" says WSW for this sunset', () => {
    const r = { ...callAt(at('16:40'), true), call: 'Go' as const, gapAt: at('16:35') }
    const c = full(r)
    expect(skyMoment(c, at('16:40'), TZ)?.line).toMatch(/· look WSW$/)
    expect(skyMoment(c, at('16:52'), TZ)?.line).toMatch(/· look WSW$/)
    expect(goAlertDue(c, at('16:40'), [], TZ)).toMatch(/· look WSW$/)
    expect(colourNowWords(c, at('16:55'), false)).toBe('look WSW')
    expect(colorNowLine([r], at('16:50'), venue, TZ)).toMatch(/· look WSW$/)
    expect(colorNowLine([{ ...r, colorFrom: at('16:45') }], at('16:30'), venue, TZ)).toBe('Color from 4:45 PM · look WSW · pink ENE (behind you)')
  })
})

describe('A1.1: Likely needs a gap toward the sun', () => {
  it('the fixture is what the batch describes: the line toward the sun shut, the opposite side open, the satellite\'s line "not cold" enough for the old rule', () => {
    expect(gapToSun.state).toBe('shut')
    expect(gapBehind.state).toBe('open')
    const s = sat(at('16:20'))
    expect(s.farCold).toBeLessThanOrEqual(0.3)
    expect(s.blocked).toBe(false)
    expect(s.canvas).toBe(true)
  })
  it('after the refresh (about 4:35 PM) the call stays Possible: the satellite\'s line toward the sun is cloud to the end', () => {
    for (const t of ['16:35', '16:40', '16:45']) {
      const r = callAt(at(t), true)
      expect(r.call, t).toBe('Maybe')
      expect(r.gapAt ?? null).toBeNull()
      expect(r.why, t).toMatch(/^Not Likely: Gap to the WSW: shut · satellite cloud to the end\. Observed over the models: KORF reports an overcast deck at 6,000 ft over you, and the satellite sees the way to the sun 23% cold\.$/)
    }
  })
  it('with the gap watch read (stations along the line overcast) it is Possible too', () => {
    const r = callAt(at('16:35'), true, gapToSun)
    expect(r.call).toBe('Maybe')
    expect(r.gapAt ?? null).toBeNull()
  })
  it('clearing on the opposite side never counts toward Likely', () => {
    expect(gapTowardSun({ venue, gap: gapBehind }, null, sunAz, at('16:35')).line).toMatch(/no station or satellite can say/)
    expect(callAt(at('16:35'), true, gapBehind).call).toBe('Maybe')
  })
  it('the same deck with the gap toward the sun seen open would be Likely: the rule is the gap, not the deck', () => {
    const open = gapRead({ azimuthDeg: sunAz, line: line(inp.lineTowardSun.stations), reports: new Map(inp.lineTowardSun.stations.map((s: { id: string }) => [s.id, metar(`${s.id} 042055Z 25010KT 10SM FEW050 10/02 A2994`)])), deckFt: 3500 })
    expect(open.state).toBe('open')
    const r = callAt(at('16:35'), true, open)
    expect(r.call).toBe('Go')
    expect(r.gapAt?.getTime()).toBe(at('16:30').getTime())
  })
  it('a gap seen open more than 30 min before the call (or before the sunset, once it has passed) is not a confirmation', () => {
    expect(gapConfirmed(at('16:20'), at('16:45'), sunset)).toBe(true)
    expect(gapConfirmed(at('16:10'), at('16:45'), sunset)).toBe(false)
    expect(gapConfirmed(new Date(sunset.getTime() - 20 * 60_000), at('17:01'), sunset)).toBe(true)
    expect(gapConfirmed(new Date(sunset.getTime() - 31 * 60_000), at('17:01'), sunset)).toBe(false)
    expect(gapConfirmed(null, at('16:45'), sunset)).toBe(false)
    expect(GAP_CONFIRMED_MS).toBe(30 * 60_000)
  })
})

describe('A1.2: no late upgrades', () => {
  const maybe = full(callAt(at('16:24'), false))
  const goStale = { ...full({ ...callAt(at('16:35'), true), call: 'Go', gapAt: at('15:55') }), call: 'Go' as const }
  const goSeen = { ...full({ ...callAt(at('16:35'), true), call: 'Go', gapAt: at('16:30') }), call: 'Go' as const }
  it('Possible never becomes Likely within 60 min of the sunset without the gap seen in the last 30 min, however long the new word stands', () => {
    expect(sunset.getTime() - at('16:35').getTime()).toBeLessThan(LATE_UPGRADE_MS)
    let h = holdCall(undefined, maybe, at('16:24').getTime())
    for (let m = 35; m <= 60; m += 5) {
      h = holdCall(h, goStale, at('16:24').getTime() + (m - 24) * 60_000)
      expect(h.shown.call, `4:${m}`).toBe('Maybe')
    }
  })
  it('with the gap seen, the upgrade waits only for the hold', () => {
    let h = holdCall(undefined, maybe, at('16:24').getTime())
    h = holdCall(h, goSeen, at('16:35').getTime())
    expect(h.shown.call).toBe('Maybe')
    h = holdCall(h, goSeen, at('16:45').getTime())
    expect(h.shown.call).toBe('Go')
  })
  it('more than 60 min out the hold alone decides', () => {
    const early = { ...goStale, read: { ...goStale.read!, gapAt: null } }
    const t0 = sunset.getTime() - 2 * 3_600_000
    let h = holdCall(undefined, maybe, t0)
    h = holdCall(h, early, t0 + 60_000)
    h = holdCall(h, early, t0 + 11 * 60_000)
    expect(h.shown.call).toBe('Go')
  })
})

describe('A1.3 and A1.4: the banner at 5:01 PM', () => {
  const c = (gapAt: Date | null) => ({ ...full({ ...callAt(at('16:35'), true), call: 'Go', gapAt }), call: 'Go' as const })
  it('as it was: a Likely with no gap toward the sun seen says "Sunset window now · no gap seen toward the sun" (H12: it said "color unlikely"), never "Color on now"', () => {
    const m = skyMoment(c(null), at('17:01'), TZ)
    expect(m?.eyebrow).toBe('Sunset window now')
    expect(m?.line).toBe('no gap seen toward the sun · look WSW')
    expect(colorNowLine([c(null).read], at('17:01'), venue, TZ)).toBe('Sunset window now · no gap seen toward the sun · look WSW')
    expect(colourNowWords(c(null), at('17:01'), true)).toBeNull()
  })
  it('"Color on now" only with the gap toward the sun seen within the last 30 min of the sunset', () => {
    const m = skyMoment(c(at('16:40')), at('17:01'), TZ)
    expect(m?.eyebrow).toBe('Color on now')
    expect(colorNowLine([c(at('16:40')).read], at('17:01'), venue, TZ)).toMatch(/^Color now · sunset 4:48 PM · look WSW$/)
  })
  it('a time that has passed is never said as coming: "Sunset was 4:48 PM", not "Sunset 4:48 PM · Good"', () => {
    const m = skyMoment(c(at('16:40')), at('17:01'), TZ)
    expect(m?.line).toBe('Sunset was 4:48 PM · look WSW')
    expect(m?.line).not.toMatch(/likely/)
    const before = skyMoment(c(at('16:40')), at('16:41'), TZ)
    expect(before?.line).toBe('Sunset 4:48 PM · Good · look WSW')
  })
})
