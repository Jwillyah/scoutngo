import { getPosition, getTimes } from 'suncalc'
import { describe, expect, it } from 'vitest'
import { rankSpots, scoreAt, scoreGrid, type PointSky, type RankedSpot } from '../src/core/bestSky.ts'
import { cellCover, HIGH_DRAW_SHARE } from '../src/core/cloudGrid.ts'
import { betterAt, pinkOverOcean, PINK_SUN_HIGH, PINK_SUN_LOW, sunBetween } from '../src/core/colorTonightLines.ts'
import type { FireVerdict } from '../src/core/fireOutlook.ts'
import { bandHeadSeen, cloudBand, THIN_HIGH_WORD } from '../src/core/homeWeather.ts'
import { CLOUD_BAR_FLOOR, cloudHourBand, type BarSpan } from '../src/core/layerTimeline.ts'
import { liveSkyOf } from '../src/core/liveSky.ts'
import { cloudLines, THIN_HIGH_LINE } from '../src/core/markerReadout.ts'
import { strip, stripTimes } from '../src/core/skyColour.ts'
import { nowSky } from '../src/core/skyFace.ts'
import { peakOf, skyTrend } from '../src/core/skyTrend.ts'
import { formatClock } from '../src/core/timezone.ts'
import { distanceMeters } from '../src/core/geo.ts'
import { STARTER_SPOTS } from '../src/data/bestSkySpots.ts'
import type { MetarSky } from '../src/core/metar.ts'

/*
 * THE 7 DEC SUNSET, FIELD TRUTH (Batch SIMPLE-7, S2.9 and S2.11). Near
 * Norfolk, 4:44–5:00 PM: mostly blue with spreading contrails and thin
 * cirrus, lit cream and peach low in the WSW, then pink and orange streaks;
 * at the Virginia Beach oceanfront a pink band over the ocean to the east
 * from about 4:35 (the Belt of Venus). 4 Dec is the counter-case: a low and
 * mid deck overhead and along the sun's line, no colour.
 */
const TZ = 'America/New_York'
const NORFOLK = { lat: 36.85, lon: -76.29 }
const OCEANFRONT = { lat: 36.85, lon: -75.98 }
const NEAR = { lat: 36.85, lon: -76.15 }
const clock = (d: Date) => formatClock(d, TZ)
const sunsetAt = (day: string, at: { lat: number; lon: number }) => getTimes(new Date(`${day}T17:00:00Z`), at.lat, at.lon).sunset as Date
const at = (hhmm: string, day = '2026-12-07') => new Date(`${day}T${hhmm}:00-05:00`)

/* ------------------------------------------------------------ S2.9.1 */

describe('S2.9.1: "now" on the Sky tile is seen, never a model cloud % alone', () => {
  const thinHigh = { low: 0, mid: 0, high: 100 }
  const now = at('16:44')
  it('7 Dec: the model\'s 100% (all of it high) with no report and no frame says nothing about now', () => {
    const seen = bandHeadSeen(nowSky(null, null, thinHigh, now), thinHigh)
    expect(seen).toBeNull()
    expect(cloudBand(100, [], TZ, seen)).toBeNull()
  })
  it('a report under 45 min that sees nothing under 12,000 ft, under the model\'s high cloud: thin high cloud, never overcast', () => {
    const sky: MetarSky = { station: 'KORF', clear: true, groups: [] } as unknown as MetarSky
    const seen = bandHeadSeen(nowSky({ sky, at: at('16:20') }, null, thinHigh, now), thinHigh)
    expect(seen).toBe(THIN_HIGH_WORD)
    expect(cloudBand(100, [], TZ, seen)?.words).toBe('thin high cloud now')
  })
  it('a report over 45 min old does not say now', () => {
    const sky: MetarSky = { station: 'KORF', clear: true, groups: [] } as unknown as MetarSky
    expect(bandHeadSeen(nowSky({ sky, at: at('15:50') }, null, thinHigh, now), thinHigh)).toBeNull()
  })
  it('the satellite\'s cold cloud with no deck under it is thin high cloud', () => {
    expect(bandHeadSeen({ word: 'Cloud overhead', from: 'satellite' }, thinHigh)).toBe(THIN_HIGH_WORD)
  })
  it('a station\'s overcast deck is still overcast', () => {
    expect(bandHeadSeen({ word: 'Overcast', from: 'station' }, { low: 100, mid: 0, high: 0 })).toBe('overcast')
  })
})

/* ------------------------------------------------------------ S2.9.2 */

describe('S2.9.2: the peak falls inside the colour window', () => {
  const sunset = sunsetAt('2026-12-07', NORFOLK)
  const alt = (t: Date) => getPosition(t, NORFOLK.lat, NORFOLK.lon).altitude
  /* The high cloud's colour clock, as the strips compute it (src/core/skyColour.ts), 9 km up, 40 km toward the sun. */
  const s = strip({ layer: 'high', heightM: 9000, reachKm: 40 }, sunset, alt, 0.08)
  const times = stripTimes(s)
  const verdict = {
    word: 'possible',
    sky: { layers: [{ layer: 'high', fires: true, strip: s, times }] },
  } as unknown as FireVerdict
  it('the fresh verdict\'s deepest red is late in its glow', () => {
    expect(times.deepest).not.toBeNull()
    expect(times.glowFrom).not.toBeNull()
  })
  it('a read HELD from an earlier run (skyCallHold keeps read, from, to; the verdict is fresh) still gets a peak inside its window', () => {
    /* The 7 Dec shape: the window ends before the fresh verdict's deepest red (4:47–5:08 against a 5:13 peak). */
    const from = times.glowFrom as Date
    const to = new Date((times.deepest as Date).getTime() - 5 * 60_000)
    expect(to.getTime()).toBeGreaterThan(from.getTime())
    const held = { peak: null, colorFrom: from, colorTo: to }
    const p = peakOf(held, verdict)
    expect(p).not.toBeNull()
    expect((p as Date).getTime()).toBeGreaterThanOrEqual(from.getTime())
    expect((p as Date).getTime()).toBeLessThanOrEqual(to.getTime())
  })
  it('the phrase\'s range is clipped to the window: "peak ~X–(window end)"', () => {
    const peak = new Date(Math.round(sunset.getTime() / 60_000) * 60_000 + 5 * 60_000)
    const to = new Date(peak.getTime() + 2 * 60_000)
    const t = skyTrend({ kind: 'sunset', event: sunset, step: 3, peak, lat: NORFOLK.lat, lon: NORFOLK.lon, color: { from: new Date(sunset.getTime() - 60_000), to } }, new Date(sunset.getTime() - 10 * 60_000), clock)
    expect(t?.rest).toBe(`still building · peak ~${clock(new Date(peak.getTime() - 5 * 60_000))}–${clock(to)}`)
  })
  it('a peak outside the window is never said', () => {
    const from = times.glowFrom as Date
    const to = new Date(from.getTime() + 60_000)
    const t = skyTrend({ kind: 'sunset', event: sunset, step: 3, peak: new Date(to.getTime() + 20 * 60_000), lat: NORFOLK.lat, lon: NORFOLK.lon, color: { from, to } }, new Date(sunset.getTime() - 10 * 60_000), clock)
    expect(t).toBeNull()
  })
})

/* ------------------------------------------------------------ S2.9.3 */

describe('S2.9.3: the warm gradient wins at sunset, toned by the cloud, never replaced by grey', () => {
  it('7 Dec: the sun 2° up under the model\'s 100% high cloud is golden, with cloud drawn over it', () => {
    const s = liveSkyOf({ sunDeg: 2, code: 3, cover: { low: 0, mid: 0, high: 100 }, word: 'Partly cloudy', moon: null })
    expect(s.state).toBe('golden')
    expect(s.ground).toBe('golden')
    expect(s.clouds).toBeGreaterThan(0)
  })
  it('the colour window after sunset (sun 3° down) is golden too', () => {
    expect(liveSkyOf({ sunDeg: -3, code: 3, cover: { low: 100, mid: 0, high: 0 }, word: 'Overcast', moon: null }).state).toBe('golden')
  })
  it('rain still draws rain, and a deck in the middle of the day still draws grey', () => {
    expect(liveSkyOf({ sunDeg: 2, code: 63, cover: { low: 100, mid: 0, high: 0 }, word: null, moon: null }).state).toBe('rain')
    expect(liveSkyOf({ sunDeg: 30, code: 3, cover: { low: 100, mid: 0, high: 0 }, word: 'Overcast', moon: null }).state).toBe('overcast')
  })
})

/* ------------------------------------------------------- S2.9.4 and 5: Color tonight's own lines */

/* A grid round Norfolk and the oceanfront, every 0.1°. */
const gridOf = (f: (p: { lat: number; lon: number }) => Omit<PointSky, 'lat' | 'lon'>): PointSky[] => {
  const out: PointSky[] = []
  for (let lat = 36.6; lat <= 37.11; lat += 0.1) for (let lon = -76.6; lon <= -75.69; lon += 0.1) out.push({ lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100, ...f({ lat, lon }) })
  return out
}
const sunAz = (event: Date, p: { lat: number; lon: number }) => getPosition(event, p.lat, p.lon).azimuth

describe('S2.9.4: "Pink over the ocean to the E", from Color tonight\'s computation', () => {
  const sunset = sunsetAt('2026-12-07', OCEANFRONT)
  /* 7 Dec: no low or mid deck, thin high cloud the satellite sees as cold cloud overhead everywhere. */
  const g7 = scoreGrid(gridOf(() => ({ low: 0, mid: 0, high: 100, satPatch: true })), sunAz(sunset, OCEANFRONT), null, { stationCover: null, satAsked: true })
  const here7 = scoreAt(g7, OCEANFRONT)
  it('the window is the sun from +2° to −6°, by the minute', () => {
    const w = sunBetween(sunset, OCEANFRONT, PINK_SUN_HIGH, PINK_SUN_LOW)
    expect(w).not.toBeNull()
    expect(getPosition((w as { from: Date }).from, OCEANFRONT.lat, OCEANFRONT.lon).altitude).toBeLessThanOrEqual(PINK_SUN_HIGH)
    expect(getPosition((w as { to: Date }).to, OCEANFRONT.lat, OCEANFRONT.lon).altitude).toBeGreaterThanOrEqual(PINK_SUN_LOW)
    expect((w as { from: Date }).from.getTime()).toBeLessThan(sunset.getTime())
  })
  it('7 Dec, VB oceanfront (the pier faces 100°): fires', () => {
    const line = pinkOverOcean({ event: sunset, here: here7, facing: 100, at: OCEANFRONT, now: at('16:20') }, (a, b) => `${clock(a)}–${clock(b)}`)
    expect(line).not.toBeNull()
    expect(line?.text).toMatch(/^Pink over the ocean to the E · \d{1,2}:\d\d PM–\d{1,2}:\d\d PM$/)
  })
  it('inland, or a beach facing the sun, it does not', () => {
    expect(pinkOverOcean({ event: sunset, here: here7, facing: null, at: OCEANFRONT, now: at('16:20') }, () => '')).toBeNull()
    expect(pinkOverOcean({ event: sunset, here: here7, facing: 250, at: OCEANFRONT, now: at('16:20') }, () => '')).toBeNull()
  })
  it('4 Dec, a deck overhead and along the sun\'s line, the only clearing to the ENE: does not fire', () => {
    const s4 = sunsetAt('2026-12-04', OCEANFRONT)
    const g4 = scoreGrid(gridOf((p) => ({ low: p.lon > -75.8 && p.lat > 36.9 ? 10 : 85, mid: 90, high: 0, satPatch: true })), sunAz(s4, OCEANFRONT), null, { stationCover: 100, satAsked: true })
    expect(pinkOverOcean({ event: s4, here: scoreAt(g4, OCEANFRONT), facing: 100, at: OCEANFRONT, now: at('16:20', '2026-12-04') }, () => '')).toBeNull()
  })
  it('low cloud of 30% or more over the opposite sky: does not fire', () => {
    const g = scoreGrid(gridOf(() => ({ low: 35, mid: 0, high: 100, satPatch: true })), sunAz(sunset, OCEANFRONT), null, { stationCover: null, satAsked: true })
    expect(pinkOverOcean({ event: sunset, here: scoreAt(g, OCEANFRONT), facing: 100, at: OCEANFRONT, now: at('16:20') }, () => '')).toBeNull()
  })
})

describe('S2.9.5: "Better at …" when Color tonight\'s best beats the call here by a step', () => {
  const sunset = sunsetAt('2026-12-07', NORFOLK)
  /* The model's high 100% everywhere (a lid to the canvas test); the satellite's patch over the oceanfront only, as Color tonight read it ("patch overhead"). */
  const g7 = scoreGrid(gridOf((p) => ({ low: 0, mid: 0, high: 100, satPatch: p.lon > -76.05 })), sunAz(sunset, NEAR), null, { stationCover: null, satAsked: true })
  /* Where Jwilly was: near Norfolk, Rudee Inlet "10 mi E"; the page's default reach, 15 mi (useBestSky DEFAULT_RADIUS). */
  /* SIMPLE-8d-2c 2.1: these are the 7 Dec ranking's, with the 22 Dec facing rule off (src/config/flags.ts SKY_FACE_SUN_ONLY); with it on, Rudee Inlet faces away from this sunset and is no pick (the last case). */
  const near15 = STARTER_SPOTS.filter((x) => distanceMeters(NEAR, x.at) / 1000 <= 15 * 1.609344)
  const ranked: RankedSpot[] = rankSpots(g7, near15, sunAz(sunset, NEAR), NEAR, false)
  it('with the facing rule on (22 Dec), the east-facing Rudee Inlet is not a sunset pick', () => {
    expect(rankSpots(g7, near15, sunAz(sunset, NEAR), NEAR).map((r) => r.spot.id)).not.toContain('rudee-inlet')
  })
  it('7 Dec: the best is an east-facing oceanfront spot, Good (Color tonight\'s pick: Rudee Inlet, VB Pier)', () => {
    const best = ranked.find((r) => r.word !== 'Little')
    expect(best?.word).toBe('Likely')
    expect(best?.spot.name).toBe('Rudee Inlet')
    expect(best?.why).toEqual(['patch overhead', 'faces away from the sun'])
  })
  it('Norfolk at Some color (3) against Good (4): the line shows', () => {
    const b = betterAt(ranked, 3, NEAR, true)
    expect(b?.text).toBe('Better at Rudee Inlet · 10 mi E · Good')
  })
  it('the call here already Good: nothing; no call: nothing', () => {
    expect(betterAt(ranked, 4, NEAR, true)).toBeNull()
    expect(betterAt(ranked, null, NEAR, true)).toBeNull()
  })
})

/* ------------------------------------------------------------ S2.11 */

describe('S2.11: high cloud only is thin, never "100% cloud"', () => {
  it('the map\'s readout', () => {
    expect(cloudLines(100, [0, 0, 100])).toEqual([THIN_HIGH_LINE, 'low 0% · mid 0% · high 100%'])
    expect(cloudLines(100, [0, 0, 100])[0]).not.toContain('100% cloud')
    expect(cloudLines(90, [90, 0, 0])[0]).toBe('90% cloud')
    expect(cloudLines(null, null)).toEqual(['— cloud'])
  })
  it('drawn lighter on the map: high 100% draws at HIGH_DRAW_SHARE, a low deck as before', () => {
    expect(cellCover({ low: 0, mid: 0, high: 100 })).toBe(100 * HIGH_DRAW_SHARE)
    expect(cellCover({ low: 90, mid: 0, high: 100 })).toBe(90)
  })
  it('the hourly bars: a 0% hour still draws, an hour with no value is "no data", nothing known is no bars', () => {
    const span: BarSpan = { from: new Date('2026-12-07T05:00:00Z'), hours: 4 } as BarSpan
    const b = cloudHourBand([0, 50, null, 100], span)
    expect(b).toHaveLength(4)
    expect(b[0]).toMatchObject({ h: CLOUD_BAR_FLOOR, none: false })
    expect(b[1]).toMatchObject({ h: 0.5, none: false })
    expect(b[2].none).toBe(true)
    expect(cloudHourBand([null, null, null, null], span)).toEqual([])
  })
})
