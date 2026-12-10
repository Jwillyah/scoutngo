import { readFileSync } from 'node:fs'
import { getPosition, getTimes } from 'suncalc'
import { describe, expect, it } from 'vitest'
import { gapTowardSun, type CallRead } from '../src/core/briefing.ts'
import { EVENT_CAM_DEG, eventSkyCams, type CamEntry } from '../src/core/camPick.ts'
import { NOWCAST_FROM_MS } from '../src/core/goesNowcast.ts'
import { eventFace, type EventFaceIn } from '../src/core/skyFace.ts'
import { formatClock } from '../src/core/timezone.ts'

/*
 * SIMPLE-8, 1.4 and 4.4: Sky › Sunrise at Virginia Beach, 8 and 9 Dec.
 *
 *   Cams   "No sky cam within 9 mi" on the Sunrise tab, while the beach cams
 *          (Virginia Beach Pier, North End, Croatan) face the sea, 95-100°:
 *          the sunrise's sky. The tile now lists the cams facing the event's
 *          sun within 60° (src/core/camPick.ts eventSkyCams).
 *   Why    "Gap to the ESE: no station or satellite can say": a gap nothing
 *          read is no why. Before the satellite's window it says when the
 *          satellite looks; after it, no why line (src/core/skyFace.ts).
 */
const TZ = 'America/New_York'
const VB = { lat: 36.85, lon: -75.98 }
const day = getTimes(new Date('2026-12-09T17:00:00Z'), VB.lat, VB.lon)
const sunrise = day.sunrise as Date
const sunset = day.sunset as Date
const list = JSON.parse(readFileSync('src/data/cams.json', 'utf8')) as CamEntry[]

describe('the cams for the event shown (1.4)', () => {
  it('sunrise at Virginia Beach: the east-facing beach cams, nearest first', () => {
    const r = eventSkyCams(VB, list, sunrise)
    expect(r.sunAzDeg).toBeGreaterThan(110)
    expect(r.sunAzDeg).toBeLessThan(125)
    const ids = r.cams.map((x) => x.cam.id)
    expect(ids.length).toBeGreaterThan(0)
    expect(ids.some((id) => id.startsWith('va-virginia-beach-pier'))).toBe(true)
    expect(ids).toContain('va-virginia-beach-north-end')
    for (const x of r.cams) {
      expect(x.cam.facing).not.toBeNull()
      expect(Math.abs((((x.cam.facing as number) - r.sunAzDeg + 540) % 360) - 180)).toBeLessThanOrEqual(EVENT_CAM_DEG)
    }
    expect(r.cams.map((x) => x.km)).toEqual([...r.cams.map((x) => x.km)].sort((a, b) => a - b))
  })
  it('sunset at Virginia Beach: none of them (the sun sets about 240°, over the land)', () => {
    const r = eventSkyCams(VB, list, sunset)
    expect(r.sunAzDeg).toBeGreaterThan(230)
    expect(r.cams.map((x) => x.cam.id)).toEqual([])
  })
  it('a cam with no recorded facing (a road cam tagged sky) is never a sunrise cam', () => {
    const blind: CamEntry = { id: 'blind', name: 'Blind', lat: VB.lat, lon: VB.lon, source: 'vdot', operator: 'VDOT', url: 'https://example.org/b', access: 'free', tags: ['sky', 'road'], facing: null, facingIs: null, embed: false }
    expect(eventSkyCams(VB, [blind], sunrise).cams).toEqual([])
  })
})

describe('the why with nothing seen toward the sun (4.4)', () => {
  const sun = getPosition(sunrise, VB.lat, VB.lon)
  const clock = (d: Date) => formatClock(d, TZ)
  /* The gap's own words when nothing read it: src/core/briefing.ts gapTowardSun, not a copy. */
  const gapLine = gapTowardSun(null, null, sun.azimuth, sunrise).line
  const read: CallRead = { kind: 'sunrise', event: sunrise, call: 'Maybe', why: `Not Likely: ${gapLine}. 3 of 5 models see lit mid cloud.`, confirmed: false, colorFrom: null, colorTo: null, setUp: null, agree: 3, of: 5 }
  const face = (now: Date, over: Partial<EventFaceIn> = {}) =>
    eventFace({ kind: 'sunrise', event: sunrise, read, verdict: null, doubt: null, fog: null, sun: { azimuth: sun.azimuth, altitude: sun.altitude }, station: null, facingDeg: null, miles: true, loading: false, clock, now, ...over })
  it('the words it said on 9 Dec are the gap with no evidence', () => expect(gapLine).toBe('Gap to the ESE: no station or satellite can say'))
  it('before the satellite looks (3 h before sunrise): says so, and when', () => {
    const f = face(new Date(sunrise.getTime() - 5 * 3_600_000))
    expect(f.why).toBe(`Can't see the ESE horizon yet · the satellite looks from ${clock(new Date(sunrise.getTime() - NOWCAST_FROM_MS))}.`)
    expect(f.why).not.toMatch(/no station or satellite can say/)
  })
  it('after it, with nothing read: no why line at all', () => {
    const f = face(new Date(sunrise.getTime() + 17 * 60_000))
    expect(f.why).toBeNull()
  })
  it("a station's doubt is evidence: it is the why", () => {
    const f = face(new Date(sunrise.getTime() - 60 * 60_000), { doubt: { line: 'KNTU sees broken mid cloud now · models clear it by 7:08 AM', layers: ['mid'] } })
    expect(f.why).toBe('KNTU sees broken mid cloud now · models clear it by 7:08 AM.')
  })
  it('a gap that was read is still said', () => {
    const shut: CallRead = { ...read, why: 'Not Likely: Gap to the ESE: shut · satellite cloud to the end. 3 of 5 models see lit mid cloud.' }
    expect(face(new Date(sunrise.getTime() - 60 * 60_000), { read: shut }).why).toBe('Gap to the ESE: shut · satellite cloud to the end.')
  })
})
