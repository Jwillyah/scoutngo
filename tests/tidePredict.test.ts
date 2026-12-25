import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { constituentSpeed, tideHeight, tideSeries, tideTable, tideTurns, TURN_SCAN_MINUTES, type Constituent, type TideTurn } from '../src/core/tidePredict.ts'

/*
 * THE HARMONIC TIDE (batch TIDES-1, section 2). The predictor is held to
 * NOAA's own published highs and lows, worked from NOAA's own harmonic
 * constants for the same stations (only the constituents it knows; NOAA sums
 * 37), 25 Dec 2026 to 7 Jan 2027. Fixture: scripts/tides/fetch-noaa-validation.mjs.
 */
interface Station {
  id: string
  name: string
  kind: string
  turns: { t: string; m: number; kind: 'high' | 'low' }[]
  harcon: { name: string; amp: number; phaseGmt: number; speed: number }[]
}
const fixture = JSON.parse(readFileSync('tests/fixtures/tides/noaa-validation-20261225-20270107.json', 'utf8')) as { begin: string; end: string; datum: string; stations: Station[] }

describe('the constituents', () => {
  it('speeds from the Doodson numbers match the standard ones to 1e-6 deg/h', () => {
    const standard = { M2: 28.9841042, S2: 30, K1: 15.0410686, O1: 13.9430356, N2: 28.4397295 } as const
    for (const [name, speed] of Object.entries(standard)) expect(Math.abs(constituentSpeed(name as keyof typeof standard) - speed)).toBeLessThan(1e-6)
  })

  it('speeds agree with the speeds NOAA lists beside its constants', () => {
    let seen = 0
    for (const s of fixture.stations)
      for (const h of s.harcon) {
        const known = tideTable([{ name: h.name, amp: 1, phase: 0 }]).parts[0]
        if (known === undefined) continue
        seen += 1
        expect(Math.abs(constituentSpeed(known.name) - h.speed), `${s.name} ${h.name}`).toBeLessThan(1e-5)
      }
    expect(seen).toBeGreaterThan(100)
  })

  it('takes NOAA and EOT20 names in any case, and lists the names it skips', () => {
    const t = tideTable([
      { name: 'Mf', amp: 1, phase: 0 },
      { name: 'ssa', amp: 1, phase: 0 },
      { name: '2N2', amp: 1, phase: 0 },
      { name: 'NU2', amp: 1, phase: 0 },
      { name: 'MS4', amp: 1, phase: 0 },
    ])
    expect(t.parts.map((p) => p.name)).toEqual(['MF', 'SSA', '2N2'])
    expect(t.skipped).toEqual(['NU2', 'MS4'])
  })

  it('a single S2 is cos(30 t - G) in UTC hours, its argument having no nodal term', () => {
    const at = new Date('2026-12-25T03:00:00Z')
    expect(tideHeight([{ name: 'S2', amp: 1, phase: 40 }], at)).toBeCloseTo(Math.cos(((30 * 3 - 40) * Math.PI) / 180), 9)
  })

  it('drops a wiggle: a stand at low water is one low, not a low, a high and a low', () => {
    /* M2 with a strong M4 in phase: each low is a double trough about 2.3 h wide with a 0.017 m bump between. */
    const c: Constituent[] = [
      { name: 'M2', amp: 1, phase: 0 },
      { name: 'M4', amp: 0.3, phase: 0 },
    ]
    const start = new Date('2026-12-25T00:00:00Z')
    const end = new Date('2026-12-27T00:00:00Z')
    /* The precondition: the curve itself has the extra turns the rule is there to drop. */
    const s = tideSeries(c, start, end, TURN_SCAN_MINUTES)
    let raw = 0
    for (let i = 1; i + 1 < s.length; i += 1) if ((s[i].m - s[i - 1].m) * (s[i + 1].m - s[i].m) < 0) raw += 1
    const turns = tideTurns(c, start, end)
    expect(raw).toBeGreaterThan(turns.length + 4)
    /* 48 h of M2 (12.42 h) holds 7 or 8 turns, alternating. */
    expect(turns.length).toBeGreaterThanOrEqual(7)
    expect(turns.length).toBeLessThanOrEqual(8)
    for (let i = 1; i < turns.length; i += 1) expect(turns[i].kind).not.toBe(turns[i - 1].kind)
  })

  it('refines a turn to under a minute', () => {
    /* A lone M2 peaks where 28.984 t + V0 + u = G; its neighbours either side are 6 min samples, the turn is not. */
    const c: Constituent[] = [{ name: 'M2', amp: 1, phase: 123 }]
    const turns = tideTurns(c, new Date('2026-12-25T00:00:00Z'), new Date('2026-12-26T00:00:00Z'))
    expect(turns.length).toBeGreaterThan(2)
    for (const t of turns) {
      const before = tideHeight(c, new Date(t.at.getTime() - 60_000))
      const after = tideHeight(c, new Date(t.at.getTime() + 60_000))
      if (t.kind === 'high') expect(Math.min(before, after)).toBeLessThan(t.metres)
      else expect(Math.max(before, after)).toBeGreaterThan(t.metres)
      expect(Math.abs(Math.abs(t.metres) - 1)).toBeLessThan(0.05)
    }
  })
})

const median = (xs: number[]) => quantile(xs, 0.5)
function quantile(xs: number[], q: number): number {
  if (xs.length === 0) return Number.NaN
  const s = [...xs].sort((a, b) => a - b)
  const i = (s.length - 1) * q
  const lo = Math.floor(i)
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo)
}

interface Score {
  station: string
  used: number
  noaa: number
  matched: number
  medMin: number
  p90Min: number
  medM: number
  p90M: number
}

/** Each of NOAA's turns against the nearest of ours of the same kind within 3 h. */
function score(s: Station): Score {
  const harcon: Constituent[] = s.harcon.map((h) => ({ name: h.name, amp: h.amp, phase: h.phaseGmt }))
  const start = new Date(Date.parse(s.turns[0].t.replace('Z', ':00Z')) - 12 * 3_600_000)
  const end = new Date(Date.parse(s.turns[s.turns.length - 1].t.replace('Z', ':00Z')) + 12 * 3_600_000)
  const ours: TideTurn[] = tideTurns(harcon, start, end)
  const dt: number[] = []
  const dm: number[] = []
  for (const n of s.turns) {
    const at = Date.parse(n.t.replace('Z', ':00Z'))
    let best: TideTurn | null = null
    for (const o of ours) if (o.kind === n.kind && Math.abs(o.at.getTime() - at) <= 3 * 3_600_000 && (best === null || Math.abs(o.at.getTime() - at) < Math.abs(best.at.getTime() - at))) best = o
    if (best === null) continue
    dt.push(Math.abs(best.at.getTime() - at) / 60_000)
    dm.push(Math.abs(best.metres - n.m))
  }
  return {
    station: s.name,
    used: tideTable(harcon).parts.length,
    noaa: s.turns.length,
    matched: dt.length,
    medMin: median(dt),
    p90Min: quantile(dt, 0.9),
    medM: median(dm),
    p90M: quantile(dm, 0.9),
  }
}

describe("against NOAA's predictions, 25 Dec 2026 to 7 Jan 2027", () => {
  const scores = fixture.stations.map(score)

  it('prints the table', () => {
    expect(fixture.datum).toBe('MSL')
    expect(scores.length).toBe(8)
    const pad = (x: string | number, n: number) => String(x).padStart(n)
    const rows = scores.map(
      (r) =>
        `${r.station.padEnd(20)} ${pad(r.used, 5)} ${pad(`${r.matched}/${r.noaa}`, 7)} ${pad(r.medMin.toFixed(1), 7)} ${pad(r.p90Min.toFixed(1), 7)} ${pad(r.medM.toFixed(3), 7)} ${pad(r.p90M.toFixed(3), 7)}`,
    )
    console.log(['station              const matched  med min p90 min   med m   p90 m', ...rows].join('\n'))
  })

  for (const name of ['Duck', 'Wrightsville Beach', 'Lake Worth Pier', 'Sewells Point']) {
    it(`${name}: 90% of turns matched, median time under 10 min, median height within 0.06 m`, () => {
      const r = scores.find((x) => x.station === name)
      expect(r, name).toBeDefined()
      if (r === undefined) return
      /* The precondition: NOAA listed turns, and the predictor had constants to sum. */
      expect(r.noaa).toBeGreaterThan(40)
      expect(r.used).toBeGreaterThan(10)
      expect(r.matched / r.noaa).toBeGreaterThanOrEqual(0.9)
      expect(r.medMin).toBeLessThan(10)
      expect(r.medM).toBeLessThan(0.06)
    })
  }

  it('San Juan (mixed, mostly diurnal) is reported, and at least most of its turns are found', () => {
    const r = scores.find((x) => x.station === 'San Juan')
    expect(r).toBeDefined()
    expect((r?.matched ?? 0) / (r?.noaa ?? 1)).toBeGreaterThan(0.5)
  })
})
