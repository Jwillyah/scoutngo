import { readFileSync } from 'node:fs'
import { getMoonPosition, getPosition, getTimes } from 'suncalc'
import { describe, expect, it } from 'vitest'
import { compass16, compass8 } from '../src/core/colorNow.ts'
import { compassPoint, compassPoint8 } from '../src/core/field.ts'
import { goAlertDue } from '../src/core/goAlert.ts'
import { skyMoment } from '../src/core/homeTiles.ts'
import { swellLine, windLine } from '../src/core/markerReadout.ts'
import { moonTimesOnLocalDay } from '../src/core/moonTimes.ts'
import { colourNowWords, type SkyCallFull } from '../src/core/skyCall.ts'
import { stationDoubt } from '../src/core/skyNow.ts'
import { normalizeBearing } from '../src/core/sun.ts'
import { zonedTimeToUtc } from '../src/core/timezone.ts'
import { buoySea } from '../src/lib/buoyWords.ts'
import { compass } from '../src/lib/tideWords.ts'
import { windWords } from '../src/lib/windNow.ts'

/*
 * EVERY DIRECTION WORD IS CODE'S (Batch SIMPLE-5, Section 1.2). Sky, moon,
 * wind, swell and drone each say a direction from a bearing worked out in
 * src/core (suncalc, the forecast's or the station's own degrees), through
 * one compass table (src/core/field.ts). Here each against a known fixture.
 */
const TZ = 'America/New_York'

describe('one compass table', () => {
  it('every name the app has for a 16- or 8-point word reads field.ts, at every degree', () => {
    let n = 0
    for (let d = -360; d <= 720; d += 0.5) {
      expect(compass16(d)).toBe(compassPoint(d))
      expect(compass(d)).toBe(compassPoint(d))
      expect(compass8(d)).toBe(compassPoint8(d))
      n += 1
    }
    expect(n).toBe(2161)
    expect([0, 45, 90, 135, 180, 225, 270, 315, 22.4, 247].map(compassPoint8)).toEqual(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'SW'])
  })
  it('no second table in the source', () => {
    for (const f of ['src/core/colorNow.ts', 'src/core/skyCall.ts', 'src/core/goAlert.ts', 'src/core/skyNow.ts', 'src/core/spotSearch.ts', 'src/lib/tideWords.ts']) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/'NNE'|'WSW'|'NW'\]/)
    }
  })
})

describe('sky: the look is the sun at the event (fixture: Norfolk, 4 Dec sunset, 242.4°)', () => {
  const venue = { lat: 36.85, lon: -76.29 }
  const sunset = getTimes(new Date('2026-12-04T17:00:00Z'), venue.lat, venue.lon).sunset as Date
  const sunDeg = getPosition(sunset, venue.lat, venue.lon).azimuth
  const read = { kind: 'sunset' as const, event: sunset, call: 'Go' as const, why: '', confirmed: true, colorFrom: new Date(sunset.getTime() - 5 * 60_000), colorTo: new Date(sunset.getTime() + 15 * 60_000), setUp: null, agree: 3, of: 5, gapAt: new Date(sunset.getTime() - 10 * 60_000) }
  const c = { kind: 'sunset', event: sunset, read, call: 'Go', word: 'color likely', from: read.colorFrom, to: read.colorTo, sunDeg, dayIndex: 0, verdict: null, doubt: null, clearsAt: null, fog: null } as SkyCallFull
  it('the moment card, the Go alert, the Now headline', () => {
    expect(sunDeg).toBeCloseTo(242.4, 1)
    expect(skyMoment(c, new Date(sunset.getTime() - 30 * 60_000), TZ)?.line).toBe('Sunset color likely 4:48 PM · look WSW')
    expect(goAlertDue(c, new Date(sunset.getTime() - 30 * 60_000), [], TZ)).toMatch(/look WSW$/)
    expect(colourNowWords(c, sunset, false)).toBe('look WSW')
  })
  it('the deck\'s motion is where it goes, 8 points (wind from 250° moves the deck ENE, said E on 8 points; never a look)', () => {
    const v = { sky: { layers: [{ layer: 'low', cover: 5 }, { layer: 'mid', cover: 5 }] } } as never
    const d = stationDoubt(v, { sky: { station: 'KORF', clear: false, groups: [{ amount: 'BKN', baseFt: 3500 }] }, at: new Date(sunset.getTime() - 20 * 60_000) }, sunset, new Date(sunset.getTime() - 10 * 60_000), (x) => x.toISOString(), { fromDeg: 250, mps: 5 })
    expect(d?.line).toMatch(/deck moving E$/)
  })
})

describe('moon: the rise bearing against USNO\'s (fixture: tests/data/usno-moon-2026-11-19, Chic\'s Beach)', () => {
  it('the compass word of our bearing is USNO\'s, or the neighbour within 2°', () => {
    const LAT = 36.92
    const LON = -76.1
    const oneday = JSON.parse(readFileSync('tests/data/usno-moon-2026-11-19/rstt-oneday.json', 'utf8')) as Record<string, { answer: { properties: { data: { moondata: { phen: string; time: string }[] } } } }>
    const celnav = JSON.parse(readFileSync('tests/data/usno-moon-2026-11-19/celnav-at-events.json', 'utf8')) as Record<string, { object: { almanac_data: { zn: number } } }>
    let n = 0
    for (const [date, day] of Object.entries(oneday)) {
      const ours = moonTimesOnLocalDay(zonedTimeToUtc(date, '12:00', TZ)!, LAT, LON, TZ)
      for (const e of day.answer.properties.data.moondata.filter((x) => x.phen === 'Rise')) {
        const nav = celnav[`${date} Moon ${e.phen} ${e.time}`]
        if (nav === undefined || ours.rise === null) continue
        const az = normalizeBearing(getMoonPosition(ours.rise, LAT, LON).azimuth)
        const zn = nav.object.almanac_data.zn
        expect([compassPoint(zn - 2), compassPoint(zn), compassPoint(zn + 2)], date).toContain(compassPoint(az))
        n += 1
      }
    }
    expect(n).toBeGreaterThanOrEqual(6)
  })
})

describe('wind and drone: where it blows from, as the forecast or the station gives it', () => {
  it('the map readout, the home tile, the drone\'s grid (all windLine/windWords on the hour\'s fromDeg)', () => {
    expect(windLine(9, 337.5, 13, 'kt')).toBe('9 kt NNW · g13')
    expect(windLine(9, 247, null, 'kt')).toBe('9 kt WSW')
    expect(windWords({ mps: 5, fromDeg: 292.5 } as never, 'kt')).toBe('10 kt WNW')
    expect(windWords({ mps: 5, fromDeg: null } as never, 'kt')).toBe('10 kt')
    /* The drone page says the hour's direction with the same compassPoint (src/components/DronePage.tsx). */
    expect(readFileSync('src/components/DronePage.tsx', 'utf8')).toMatch(/const dir = fromDeg === null \? null : compassPoint\(fromDeg\)/)
  })
})

describe('swell: where it comes from', () => {
  it('the map readout and the buoy line (NDBC\'s and the forecast\'s own degrees)', () => {
    expect(swellLine(2.3, 8, 112.5)).toBe('swell 2.3 ft 8 s ESE')
    expect(swellLine(0.7, 12, 67.5)).toBe('swell 0.7 ft 12 s ENE')
    expect(buoySea({ waveM: 0.7, periodS: 8, fromDeg: 112.5 } as never)).toMatch(/from ESE$/)
  })
})
