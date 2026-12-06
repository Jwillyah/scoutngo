import { describe, expect, it } from 'vitest'
import { nearestTimeIndex } from '../src/core/markerWind.ts'

/* Batch SIMPLE-5, B3.7: the halving search gives exactly what the walk over every hour gave. */
const walk = (times: readonly number[], t: number): number => {
  let best = -1
  for (let i = 0; i < times.length; i += 1) if (best < 0 || Math.abs(times[i] - t) < Math.abs(times[best] - t)) best = i
  return best
}

describe('the nearest hour, by halving', () => {
  it('agrees with the walk: hourly, gaps, repeats, ties, before and after the series, out of order', () => {
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const H = 3_600_000
    for (let k = 0; k < 2000; k += 1) {
      const n = Math.floor(rnd() * 12)
      const times: number[] = []
      let at = 1_700_000_000_000
      for (let i = 0; i < n; i += 1) {
        at += rnd() < 0.15 ? 0 : Math.floor(rnd() * 3) * H
        times.push(at)
      }
      if (rnd() < 0.1) times.reverse()
      const t = 1_700_000_000_000 - 2 * H + Math.floor(rnd() * (n + 4)) * (H / 2)
      expect(nearestTimeIndex(times, t)).toBe(walk(times, t))
    }
  })
  it('an empty series has none', () => {
    expect(nearestTimeIndex([], 5)).toBe(-1)
  })
})
