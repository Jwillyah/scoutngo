/*
 * THE EOT20 CHECK (TIDES-1 3). A model tide is shown only where it matched
 * NOAA's own predictions: each NOAA high and low against the model's turn of
 * the same kind nearest it (within MATCH_WINDOW_MS); a turn passes when its
 * time is within PASS_MINUTES and its height within PASS_METRES, and a
 * station passes when PASS_SHARE of its turns do. Heights are both metres
 * about mean sea level (NOAA's MSL datum, EOT20's own zero).
 */
export const PASS_MINUTES = 20
export const PASS_METRES = 0.15
export const PASS_SHARE = 0.9
export const MATCH_WINDOW_MS = 3 * 3_600_000

export interface Turn {
  at: number
  metres: number
  kind: 'high' | 'low'
}

export interface StationCheck {
  turns: number
  matched: number
  passed: number
  share: number
  medianMin: number | null
  p90Min: number | null
  medianM: number | null
  p90M: number | null
  /** Model minus NOAA, metres: a mean height bias. */
  biasM: number | null
  pass: boolean
}

const quantile = (xs: readonly number[], q: number): number | null => {
  if (xs.length === 0) return null
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]
}

export function checkStation(noaa: readonly Turn[], model: readonly Turn[]): StationCheck {
  const mins: number[] = []
  const ms: number[] = []
  const signed: number[] = []
  let passed = 0
  for (const n of noaa) {
    let best: Turn | null = null
    for (const m of model) {
      if (m.kind !== n.kind || Math.abs(m.at - n.at) > MATCH_WINDOW_MS) continue
      if (best === null || Math.abs(m.at - n.at) < Math.abs(best.at - n.at)) best = m
    }
    if (best === null) continue
    const min = Math.abs(best.at - n.at) / 60_000
    const dm = best.metres - n.metres
    mins.push(min)
    ms.push(Math.abs(dm))
    signed.push(dm)
    if (min <= PASS_MINUTES && Math.abs(dm) <= PASS_METRES) passed += 1
  }
  const share = noaa.length === 0 ? 0 : passed / noaa.length
  return {
    turns: noaa.length,
    matched: mins.length,
    passed,
    share,
    medianMin: quantile(mins, 0.5),
    p90Min: quantile(mins, 0.9),
    medianM: quantile(ms, 0.5),
    p90M: quantile(ms, 0.9),
    biasM: signed.length === 0 ? null : signed.reduce((a, b) => a + b, 0) / signed.length,
    pass: noaa.length > 0 && share >= PASS_SHARE,
  }
}
