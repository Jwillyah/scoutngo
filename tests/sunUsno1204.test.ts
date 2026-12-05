import { getPosition, getTimes } from 'suncalc'
import { describe, expect, it } from 'vitest'
import { compassPoint } from '../src/core/field.ts'

/*
 * 4 DEC SUNSET, NORFOLK, AGAINST USNO (Batch SIMPLE-5, Section 1.1). The tile
 * said "sunset 4:47p"; the batch, from ephem, "about 4:50 PM, 243°, WSW".
 *
 * USNO's own published method (Almanac for Computers, 1990: the sunrise and
 * sunset algorithm behind its tables, zenith 90°50′) worked here offline,
 * never fetched: the app's suncalc must land within 2 minutes of it, and
 * the sun's bearing at that minute, from the same declination, within 1°.
 *
 * Printed on 5 Dec: Norfolk (36.85, -76.29) suncalc 4:48:32 PM, USNO 4:48:37
 * PM; Virginia Beach (36.85, -75.98) 4:47:18 and 4:47:22. The phone's 4:47
 * is a spot about 0.3° east of Norfolk, not an error in the sun.
 */
const R = Math.PI / 180

function usnoSunset(y: number, m: number, d: number, lat: number, lon: number): { at: Date; azimuth: number } {
  const N = Math.floor((275 * m) / 9) - Math.floor((m + 9) / 12) * (1 + Math.floor((y - 4 * Math.floor(y / 4) + 2) / 3)) + d - 30
  const lngHour = lon / 15
  const t = N + (18 - lngHour) / 24
  const M = 0.9856 * t - 3.289
  const L = ((M + 1.916 * Math.sin(M * R) + 0.02 * Math.sin(2 * M * R) + 282.634) % 360 + 360) % 360
  let RA = ((Math.atan(0.91764 * Math.tan(L * R)) / R) % 360 + 360) % 360
  RA = (RA + (Math.floor(L / 90) * 90 - Math.floor(RA / 90) * 90)) / 15
  const sinDec = 0.39782 * Math.sin(L * R)
  const cosDec = Math.cos(Math.asin(sinDec))
  const zenith = (90 + 50 / 60) * R
  const H = Math.acos((Math.cos(zenith) - sinDec * Math.sin(lat * R)) / (cosDec * Math.cos(lat * R))) / R / 15
  const UT = ((((H + RA - 0.06571 * t - 6.622) - lngHour) % 24) + 24) % 24
  /* The bearing where the sun meets that zenith, west of south in the afternoon. */
  const cosA = (sinDec - Math.sin(lat * R) * Math.cos(zenith)) / (Math.cos(lat * R) * Math.sin(zenith))
  return { at: new Date(Date.UTC(y, m - 1, d) + UT * 3_600_000), azimuth: 360 - Math.acos(cosA) / R }
}

describe('the 4 Dec sunset near Norfolk, against USNO', () => {
  for (const [name, lat, lon] of [['Norfolk', 36.85, -76.29], ['Virginia Beach', 36.85, -75.98]] as const) {
    it(`${name}: within 2 min of USNO's time, and WSW`, () => {
      const ours = getTimes(new Date('2026-12-04T17:00:00Z'), lat, lon).sunset as Date
      const usno = usnoSunset(2026, 12, 4, lat, lon)
      expect(Math.abs(ours.getTime() - usno.at.getTime()) / 60_000).toBeLessThanOrEqual(2)
      const az = getPosition(ours, lat, lon).azimuth
      expect(Math.abs(az - usno.azimuth)).toBeLessThanOrEqual(1)
      expect(compassPoint(az)).toBe('WSW')
      expect(compassPoint(usno.azimuth)).toBe('WSW')
    })
  }
  it('USNO\'s method itself, held to the figures printed on 5 Dec, so it cannot drift into agreement', () => {
    expect(usnoSunset(2026, 12, 4, 36.85, -76.29).at.toISOString().slice(11, 19)).toBe('21:48:37')
    expect(usnoSunset(2026, 12, 4, 36.85, -75.98).at.toISOString().slice(11, 19)).toBe('21:47:22')
    expect(usnoSunset(2026, 12, 4, 36.85, -76.29).azimuth).toBeGreaterThan(241)
    expect(usnoSunset(2026, 12, 4, 36.85, -76.29).azimuth).toBeLessThan(244)
  })
})
