import { describe, expect, it } from 'vitest'
import { normalizeWind } from '../src/core/stationWind.ts'
import { ALOFT_MIN_RATIO } from '../src/core/windProfile.ts'
import { aloftHours, droneWindAt, windAt } from '../src/lib/windNow.ts'
import type { Hourly } from '../src/lib/tideSheetData.ts'
import { BEACH, capeHenry, hourlyOf } from './wxFixture.ts'

/*
 * BATCH SIMPLE-4, 3.4: 23 Nov, 11:14 PM, "18 kt" at the ground and "8 kt at
 * 400 ft". droneWindAt (af749e3, 24 Nov) fixed the home's Drone tile, the
 * Drone page's headline and the menu; the Drone page's hour bars and height
 * grid still read the series' raw 120 m (and raw 10 m). aloftHours is every
 * hour by droneWindAt's rule, and the hour holding now IS droneWindAt.
 */
const KT = 0.514444
const NOW = new Date('2026-11-24T04:14:00Z')

/* The run the phone had that night (tests/windAloft.test.ts): 3 kt at 10 m, 8 kt at 120 m; Cape Henry 18 kt at 11:12 PM. */
const t = (h: number) => Date.parse('2026-11-24T00:00:00Z') + h * 3_600_000
const phone: Hourly = { times: [0, 1, 2, 3, 4, 5, 6, 7].map(t), values: { wind_speed_10m: Array(8).fill(1.5), wind_direction_10m: Array(8).fill(180), wind_gusts_10m: Array(8).fill(3), wind_speed_120m: Array(8).fill(8 * KT) } }
const obs = { at: new Date('2026-11-24T04:12:00Z'), mps: 18 * KT, gustMps: 22 * KT, fromDeg: 22 }

describe('every hour at 400 ft by the one rule', () => {
  it('before: the series’ own 120 m at the hour holding now was 8 kt, under half the 18 kt leaned ground', () => {
    const i = phone.times.findIndex((x) => x === t(4))
    const surface = windAt(phone, NOW, obs, NOW)
    expect((phone.values.wind_speed_120m[i] as number) / KT).toBeCloseTo(8, 6)
    expect((phone.values.wind_speed_120m[i] as number) / (surface?.mps as number)).toBeLessThan(0.5)
  })

  it('after: the hour holding now is droneWindAt’s number, and its 10 m is windAt’s', () => {
    const hours = aloftHours(phone, obs, NOW)
    const h = hours.find((x) => x.at.getTime() === t(4))
    const one = droneWindAt(phone, NOW, obs, NOW)
    expect(hours).toHaveLength(8)
    expect(h?.mps).toBe(one?.mps)
    expect(h?.mps120).toBe(one?.mps)
    expect(h?.mps10).toBe(one?.surface?.mps)
    expect((h?.mps as number) / KT).toBeGreaterThan(14)
  })

  it('no hour has 400 ft under 0.9 of its 10 m (archive, 21-24 Nov, Cape Henry at 11:12 PM)', () => {
    const wx = hourlyOf(BEACH)
    const r = capeHenry().find((x) => x.at.toISOString() === '2026-11-24T04:12:00.000Z')
    if (r === undefined) throw new Error('no Cape Henry report at 04:12Z in the recording')
    const n = normalizeWind({ id: '8638999', kind: 'coastal', mps: r.kt * KT, gustMps: r.gustKt === null ? null : r.gustKt * KT, fromDeg: r.fromDeg }, BEACH.facing)
    const hours = aloftHours(wx, { at: r.at, mps: n.mps, gustMps: n.gustMps, fromDeg: r.fromDeg }, NOW)
    let checked = 0
    for (const h of hours) {
      if (h.mps === null || h.mps10 === null) continue
      expect(h.mps, h.at.toISOString()).toBeGreaterThanOrEqual(ALOFT_MIN_RATIO * h.mps10 - 1e-9)
      checked += 1
    }
    expect(checked).toBeGreaterThan(48)
  })

  it('no series, no hours', () => {
    expect(aloftHours(null, obs, NOW)).toEqual([])
  })
})
