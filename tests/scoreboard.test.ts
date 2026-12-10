/*
 * SIMPLE-8, 4.2: the phone's scoreboard (src/core/scoreboard.ts), its keeping
 * (src/lib/scoreboardStore.ts), its words (src/lib/accuracyWords.ts) and the
 * blend's local weights (src/core/modelSkill.ts weights with `local`).
 */
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addCalls,
  addTruth,
  hourStart,
  LOCAL_CAP,
  localFactors,
  MIN_SHOW_HOURS,
  MIN_WEIGHT_HOURS,
  missOf,
  missRows,
  pruneBoard,
  RECORD_DAYS,
  scoredHours,
  skyStepFromCover,
  skyStepFromMetar,
  type Board,
  type Source,
  type Triple,
} from '../src/core/scoreboard.ts'
import { BLEND_MODELS, blendRun, weights, type ModelRun } from '../src/core/modelSkill.ts'
import { accuracyView } from '../src/lib/accuracyWords.ts'
import { MAX_CHARS, readBoard, recordBlend, recordHome, RECORD_KEY, resetRecordHour } from '../src/lib/scoreboardStore.ts'
import { DEFAULT_UNITS } from '../src/lib/units.ts'
import { windAt } from '../src/lib/windNow.ts'
import type { Hourly } from '../src/lib/tideSheetData.ts'

const H = 3_600_000
const NOW = new Date('2026-12-09T12:10:00Z')
const T0 = hourStart(NOW.getTime())

function memoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => void map.delete(k),
    setItem: (k, v) => void map.set(k, String(v)),
  }
}

const EMPTY: Board = { hours: [] }
const flat = (v: Triple) => () => v

/** `n` past hours, each with the station's truth and the given sources' calls at a lead. */
function history(n: number, truth: Triple, calls: Partial<Record<Source, Triple>>, lead: 1 | 6 | 24 = 1): Board {
  let b = EMPTY
  for (let i = 1; i <= n; i += 1) {
    const t = T0 - i * H
    for (const [src, v] of Object.entries(calls) as [Source, Triple][]) b = addCalls(b, new Date(t - lead * H + 5 * 60_000), src, (at) => (hourStart(at.getTime()) === t ? v : null))
    b = addTruth(b, 'temp', new Date(t + 50 * 60_000), truth[0])
    b = addTruth(b, 'wind', new Date(t + 50 * 60_000), truth[1])
    b = addTruth(b, 'sky', new Date(t + 50 * 60_000), truth[2])
  }
  return b
}

describe('the record: calls kept when made, truth when seen', () => {
  it('keeps a call for the hours 1, 6 and 24 h on, read at their half past', () => {
    const asked: number[] = []
    const b = addCalls(EMPTY, NOW, 'ours', (t) => {
      asked.push(t.getTime())
      return [10, 5, 2]
    })
    expect(asked).toEqual([T0 + 1.5 * H, T0 + 6.5 * H, T0 + 24.5 * H])
    expect(b.hours.map((h) => [h.t, Object.keys(h.f.ours ?? {})])).toEqual([
      [T0 + H, ['1']],
      [T0 + 6 * H, ['6']],
      [T0 + 24 * H, ['24']],
    ])
  })

  it('the first call made for an hour and lead stays; a later one in the same hour does not replace it', () => {
    let b = addCalls(EMPTY, NOW, 'ours', flat([10, 5, 2]))
    b = addCalls(b, new Date(NOW.getTime() + 30 * 60_000), 'ours', flat([20, 9, 4]))
    expect(b.hours.find((h) => h.t === T0 + H)?.f.ours?.[1]).toEqual([10, 5, 2])
  })

  it('a forecast that said nothing keeps nothing, never a zero', () => {
    const b = addCalls(EMPTY, NOW, 'ours', flat([null, null, null]))
    expect(b.hours).toEqual([])
    expect(addTruth(EMPTY, 'temp', NOW, null).hours).toEqual([])
  })

  it('the truth is kept against the hour it was made in, the first in an hour staying', () => {
    let b = addTruth(EMPTY, 'temp', new Date(T0 + 5 * 60_000), 1.1)
    b = addTruth(b, 'temp', new Date(T0 + 55 * 60_000), 3)
    expect(b.hours).toEqual([{ t: T0, o: [1.1, null, null], f: {} }])
  })

  it('a rolling 14 days', () => {
    let b = addTruth(EMPTY, 'temp', new Date(NOW.getTime() - (RECORD_DAYS * 24 + 1) * H), 5)
    b = addTruth(b, 'temp', new Date(NOW.getTime() - 2 * H), 6)
    expect(pruneBoard(b, NOW).hours.map((h) => h.o[0])).toEqual([6])
  })

  it('the sky on the station ladder: CLR scores nothing, a forecast % by its oktas', () => {
    expect(skyStepFromMetar({ station: 'KNTU', clear: true, groups: [] })).toBeNull()
    expect(skyStepFromMetar({ station: 'KNTU', clear: false, groups: [{ amount: 'FEW', baseFt: 4000 }, { amount: 'BKN', baseFt: 9000 }] })).toBe(3)
    expect([0, 20, 40, 75, 100, null].map(skyStepFromCover)).toEqual([0, 1, 2, 3, 4, null])
  })
})

describe('the misses', () => {
  it('the mean miss, either way; a lead with nothing kept is skipped, not filled', () => {
    const b = history(10, [2, 4, 3], { ours: [4, 3, 3] }, 6)
    expect(missOf(b, NOW, 'ours', 'temp', 6)).toEqual({ miss: 2, n: 10 })
    expect(missOf(b, NOW, 'ours', 'wind', 6)).toEqual({ miss: 1, n: 10 })
    expect(missOf(b, NOW, 'ours', 'temp', 1)).toEqual({ miss: null, n: 0 })
    expect(missRows(b, NOW).map((r) => [r.src, r.lead])).toEqual([['ours', 6]])
  })

  it('only the last 7 days are read', () => {
    let b = history(5, [2, 4, 3], { ours: [3, 4, 3] })
    b = addCalls(b, new Date(NOW.getTime() - 9 * 24 * H), 'ours', flat([12, 4, 3]))
    b = addTruth(b, 'temp', new Date(hourStart(NOW.getTime() - 9 * 24 * H) + H + 60_000), 2)
    expect(missOf(b, NOW, 'ours', 'temp')).toEqual({ miss: 1, n: 5 })
    expect(scoredHours(b, NOW)).toBe(5)
  })
})

describe('Settings › How accurate are we?', () => {
  it('under 24 scored hours: "Not enough yet" with the count, and no table', () => {
    const v = accuracyView(history(9, [2, 4, 3], { ours: [3, 4, 3] }), NOW, DEFAULT_UNITS)
    expect(MIN_SHOW_HOURS).toBe(24)
    expect(v.enough).toBe(false)
    expect(v.headline).toBe('Not enough yet · 9 hours scored')
    expect(v.rows).toEqual([])
  })

  it('from 24: ours at each lead kept, each model, in the user\'s units, a dash where nothing was scored', () => {
    const b = history(30, [2, 5.1, 3], { ours: [3, 6.1, 2], gfs_hrrr: [2.5, 5.1, 3] })
    const v = accuracyView(b, NOW, DEFAULT_UNITS)
    expect(v.headline).toBe('30 hours scored · last 7 days')
    expect(v.heads).toEqual({ temp: 'Temp °F', wind: 'Wind kt', sky: 'Sky step' })
    expect(v.rows.map((r) => r.label)).toEqual(['Ours, 1 h ahead', 'HRRR'])
    /* 1 °C of miss is 1.8 °F of miss; 1 m/s is 1.94 kt. */
    expect(v.rows[0].temp).toEqual({ miss: '1.8', n: '30 h' })
    expect(v.rows[0].wind.miss).toBe('1.9')
    expect(v.rows[1].wind).toEqual({ miss: '0.0', n: '30 h' })
    expect(v.blendLine).toContain('until 48 hours are scored against the models here (30 so far)')
    const c = accuracyView(b, NOW, { ...DEFAULT_UNITS, temperature: 'C' })
    expect(c.rows[0].temp.miss).toBe('1.0')
  })
})

describe('the blend weights itself from the record (on the phone)', () => {
  const good: Triple = [2.2, 4, 3]
  const bad: Triple = [6, 9, 3]
  const truth: Triple = [2, 4, 3]

  it('under 48 scored hours: nothing, the shared weights stand', () => {
    const b = history(MIN_WEIGHT_HOURS - 1, truth, { gfs_hrrr: good, gfs_global: bad })
    expect(localFactors(b, NOW)).toBeNull()
    const shared = weights(null, BLEND_MODELS, 'temp', 12)
    expect(weights(null, BLEND_MODELS, 'temp', 12, 0, localFactors(b, NOW))).toEqual(shared)
  })

  it('from 48: the closer model counts more, the worse less, held within the cap so a bad week never zeroes one', () => {
    const b = history(MIN_WEIGHT_HOURS, truth, { gfs_hrrr: good, gfs_global: bad, icon_seamless: [2.5, 4.5, 3] })
    const f = localFactors(b, NOW)
    expect(f).not.toBeNull()
    const temp = f?.temp
    expect(temp?.get('gfs_hrrr')).toBeGreaterThan(1)
    expect(temp?.get('gfs_global')).toBe(1 / LOCAL_CAP)
    /* A model with no record here keeps its weight. */
    expect(temp?.get('ecmwf_ifs025')).toBe(1)
    const w = weights(null, BLEND_MODELS, 'temp', 12, 0, f)
    const even = 1 / BLEND_MODELS.length
    expect(w.get('gfs_hrrr') as number).toBeGreaterThan(even)
    expect(w.get('gfs_global') as number).toBeGreaterThan(0)
    expect((w.get('gfs_hrrr') as number) / (w.get('gfs_global') as number)).toBeLessThanOrEqual(LOCAL_CAP * LOCAL_CAP + 1e-9)
    expect([...w.values()].reduce((a, x) => a + x, 0)).toBeCloseTo(1, 9)
  })

  it('the factor sits on the blend: no record, the same blend as before to the last digit', () => {
    const run: ModelRun = { times: ['2026-12-09T12:00'], series: { gfs_hrrr: { temp: [2], wind: [4], gust: [6], cloud: [50] }, gfs_global: { temp: [6], wind: [8], gust: [10], cloud: [80] } } }
    expect(blendRun(run, null, 'America/New_York', NOW, null)).toEqual(blendRun(run, null, 'America/New_York', NOW))
    const f = localFactors(history(MIN_WEIGHT_HOURS, truth, { gfs_hrrr: good, gfs_global: bad }), NOW)
    const leaned = blendRun(run, null, 'America/New_York', NOW, f)[0].temp.value as number
    const plain = blendRun(run, null, 'America/New_York', NOW)[0].temp.value as number
    expect(plain).toBeCloseTo(4, 9)
    expect(leaned).toBeLessThan(plain)
    expect(leaned).toBeGreaterThan(2)
  })
})

describe('kept on this phone, nothing sent', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage())
    resetRecordHour()
  })
  afterEach(() => vi.unstubAllGlobals())

  const wx: Hourly = {
    times: Array.from({ length: 30 }, (_, i) => T0 + i * H),
    values: { temperature_2m: Array(30).fill(7), wind_speed_10m: Array(30).fill(5), wind_direction_10m: Array(30).fill(200), wind_gusts_10m: Array(30).fill(8), cloud_cover: Array(30).fill(40) },
  }
  const obs = {
    at: new Date(NOW.getTime() - 14 * 60_000),
    mps: 4,
    fromDeg: 270,
    gustMps: null,
    sky: { station: 'KNTU', clear: false, groups: [{ amount: 'SCT' as const, baseFt: 4000 }] },
    skyAt: new Date(NOW.getTime() - 14 * 60_000),
    reports: [{ id: 'KNTU', name: 'Oceana', km: 6, at: new Date(NOW.getTime() - 14 * 60_000), raw: 'KNTU 091156Z 27008KT 10SM SCT040 02/M03 A3012' }],
  }

  it('the home keeps its calls and the station truth, under the spot rounded, and asks nobody', () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    recordHome({ lat: 36.8512, lon: -75.9779 }, wx, obs, NOW)
    expect(fetchSpy).not.toHaveBeenCalled()
    const all = JSON.parse(localStorage.getItem(RECORD_KEY) ?? '{}') as Record<string, unknown>
    expect(Object.keys(all)).toEqual(['36.85,-75.98'])
    const b = readBoard({ lat: 36.85, lon: -75.98 })
    expect(b.hours.find((h) => h.t === T0 - H)?.o).toEqual([2, 4, 2])
    /* The wind is windAt's, leaned to the station as the screens say it; the temperature and the sky the forecast's. */
    const call = b.hours.find((h) => h.t === T0 + H)?.f.ours?.[1]
    expect([call?.[0], call?.[2]]).toEqual([7, 2])
    expect(call?.[1]).toBe(Math.round((windAt(wx, new Date(T0 + 1.5 * H), obs, NOW)?.mps as number) * 10) / 10)
    expect(call?.[1]).not.toBe(5)
  })

  it('a stale report is no truth', () => {
    recordHome({ lat: 36.85, lon: -75.98 }, null, { ...obs, at: new Date(NOW.getTime() - 2 * H), skyAt: new Date(NOW.getTime() - 2 * H), reports: [] }, NOW)
    expect(readBoard({ lat: 36.85, lon: -75.98 }).hours).toEqual([])
  })

  it('the blend and each model are kept as the blend used them', () => {
    const run: ModelRun = { times: Array.from({ length: 30 }, (_, i) => new Date(T0 + i * H).toISOString().slice(0, 16)), series: { gfs_hrrr: { temp: Array(30).fill(3), wind: Array(30).fill(4), gust: Array(30).fill(6), cloud: Array(30).fill(10) }, gfs_global: { temp: Array(30).fill(5), wind: Array(30).fill(6), gust: Array(30).fill(8), cloud: Array(30).fill(90) } } }
    recordBlend({ lat: 36.85, lon: -75.98 }, blendRun(run, null, 'America/New_York', NOW), NOW)
    const f = readBoard({ lat: 36.85, lon: -75.98 }).hours.find((h) => h.t === T0 + 6 * H)?.f
    expect(f?.gfs_hrrr?.[6]).toEqual([3, 4, 1])
    expect(f?.gfs_global?.[6]).toEqual([5, 6, 3])
    expect(f?.blend?.[6]).toEqual([4, 5, 2])
  })

  it('a full record drops its oldest hours to stay under its size', () => {
    const call: Triple = [13.3, 14.4, 2]
    const f = Object.fromEntries(['ours', 'blend', ...BLEND_MODELS].map((s) => [s, { 1: call, 6: call, 24: call }]))
    const big = { hours: Array.from({ length: 14 * 24 - 2 }, (_, i) => ({ t: T0 - (14 * 24 - 2 - i) * H, o: [2, 4, 3], f })) }
    const spots = ['36.85,-75.98', '36.90,-76.00', '36.80,-75.90']
    localStorage.setItem(RECORD_KEY, JSON.stringify(Object.fromEntries(spots.map((k, i) => [k, { ...big, touched: NOW.getTime() - (i + 1) * H }]))))
    expect((localStorage.getItem(RECORD_KEY) ?? '').length).toBeGreaterThan(MAX_CHARS)
    recordHome({ lat: 36.85, lon: -75.98 }, wx, obs, NOW)
    expect((localStorage.getItem(RECORD_KEY) ?? '').length).toBeLessThanOrEqual(MAX_CHARS)
    const kept = readBoard({ lat: 36.85, lon: -75.98 }).hours
    expect(kept.at(-1)?.t).toBe(T0 + 24 * H)
  })

  it('the store sends nothing: no fetch, no request helper, in its code', () => {
    for (const f of ['src/lib/scoreboardStore.ts', 'src/core/scoreboard.ts', 'src/lib/accuracyWords.ts']) {
      const src = readFileSync(f, 'utf8')
      expect(src).not.toMatch(/\bfetch\(|weatherJson|XMLHttpRequest|sendBeacon|navigator\.|https?:\/\//)
    }
  })
})
