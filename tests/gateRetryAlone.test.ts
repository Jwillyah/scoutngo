import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isNightly, isTiming, judgeTapPaint, lanes, median, medianVerdict, RERUN_CAP, tapPaintClean, tapPaintMore, timingRuns, timingVerdict } from '../scripts/gate/timingPass.mjs'
import type { TapPaintRun } from '../scripts/gate/timingPass.mjs'

/*
 * SIMPLE-8d-2d, 1: the timing audits run last, alone, one at a time
 * (scripts/gate/timingPass.mjs), in place of SIMPLE-8's "fail, then one more
 * run alone". SIMPLE-8d-2e, 1 (Jwilly, 22 Dec): a normal gate runs each once,
 * a failure is rerun alone up to 3 runs in all, judged on the median; the full
 * median-of-3 pass is the nightly mode only.
 */
const src = readFileSync('scripts/gate/run-audits.mjs', 'utf8')

describe('the median of the timing pass', () => {
  it('two passes pass and two failures fail, whichever run they came in', () => {
    expect(medianVerdict([0, 0])).toBe('pass')
    expect(medianVerdict([1, 1])).toBe('fail')
    expect(medianVerdict([1, 0, 0])).toBe('pass')
    expect(medianVerdict([0, 1, 1])).toBe('fail')
    expect(medianVerdict([0, 1, 0])).toBe('pass')
  })
  it('one run, or two that disagree, decide nothing: a third run is taken', () => {
    expect(medianVerdict([])).toBe('more')
    expect(medianVerdict([0])).toBe('more')
    expect(medianVerdict([1])).toBe('more')
    expect(medianVerdict([0, 1])).toBe('more')
    expect(medianVerdict([1, 0])).toBe('more')
  })
  it('a crash (any non-zero code) counts as a failure', () => {
    expect(medianVerdict([2, 139])).toBe('fail')
  })
  it('a normal gate runs each timing audit once; the nightly mode three; an even count is taken as the next odd one', () => {
    expect(timingRuns({})).toBe(1)
    expect(timingRuns({ SCOUTNGO_TIMING_RUNS: '1' })).toBe(1)
    expect(timingRuns({ SCOUTNGO_GATE_NIGHTLY: '1' })).toBe(3)
    expect(timingRuns({ SCOUTNGO_TIMING_RUNS: '3' })).toBe(3)
    expect(timingRuns({ SCOUTNGO_TIMING_RUNS: '2' })).toBe(3)
    expect(timingRuns({ SCOUTNGO_TIMING_RUNS: 'x' })).toBe(1)
    expect(timingRuns({ SCOUTNGO_TIMING_RUNS: 'x', SCOUTNGO_GATE_NIGHTLY: '1' })).toBe(3)
    expect(isNightly({})).toBe(false)
    expect(isNightly({ SCOUTNGO_GATE_NIGHTLY: '1' })).toBe(true)
    expect(medianVerdict([0, 0], 5)).toBe('more')
  })
  it('normal: a pass on the one run passes; a failure is rerun alone, up to 3 in all, and the median decides', () => {
    expect(RERUN_CAP).toBe(3)
    expect(timingVerdict([], 1)).toBe('more')
    expect(timingVerdict([0], 1)).toBe('pass')
    expect(timingVerdict([1], 1)).toBe('more')
    expect(timingVerdict([1, 1], 1)).toBe('fail')
    expect(timingVerdict([1, 0], 1)).toBe('more')
    expect(timingVerdict([1, 0, 0], 1)).toBe('pass')
    expect(timingVerdict([1, 0, 1], 1)).toBe('fail')
    /* Never a fourth run: every order of three is decided. */
    for (const a of [0, 1]) for (const b of [0, 1]) expect(timingVerdict([1, a, b], 1)).not.toBe('more')
  })
  it('nightly: every timing audit at least two runs, the median of three', () => {
    expect(timingVerdict([0], 3)).toBe('more')
    expect(timingVerdict([0, 0], 3)).toBe('pass')
    expect(timingVerdict([0, 1], 3)).toBe('more')
    expect(timingVerdict([0, 1, 1], 3)).toBe('fail')
  })
  it('tap paint: normal, one clean run passes and a failure takes up to 3; nightly, two clean runs settle it', () => {
    expect(tapPaintMore([], 1)).toBe(true)
    expect(tapPaintMore([0], 1)).toBe(false)
    expect(tapPaintClean([0], 1)).toBe(true)
    expect(tapPaintMore([1], 1)).toBe(true)
    expect(tapPaintMore([1, 0], 1)).toBe(true)
    expect(tapPaintMore([1, 0, 0], 1)).toBe(false)
    expect(tapPaintClean([1, 0, 0], 1)).toBe(false)
    expect(tapPaintMore([0], 3)).toBe(true)
    expect(tapPaintMore([0, 0], 3)).toBe(false)
    expect(tapPaintClean([0, 0], 3)).toBe(true)
    expect(tapPaintMore([0, 1], 3)).toBe(true)
    expect(tapPaintMore([0, 1, 0], 3)).toBe(false)
  })
  it('the gate decides by these, and the nightly mode is in docs/gate.md', () => {
    expect(src).toMatch(/timingVerdict\(codes, TIMING_RUNS\) === 'more'/)
    expect(src).toMatch(/tapPaintMore\(codes, TIMING_RUNS\)/)
    expect(readFileSync('docs/gate.md', 'utf8')).toMatch(/SCOUTNGO_GATE_NIGHTLY=1/)
  })
  it('the median of numbers is the middle one', () => {
    expect(median([300, 90, 120])).toBe(120)
    expect(median([1, 3])).toBe(2)
    expect(median([])).toBeNull()
  })
})

describe('the lanes', () => {
  it('a timing or alone audit goes to the timing pass, the rest to the pool, in order', () => {
    const list = [
      { name: 'a', alone: true, timing: true },
      { name: 'b' },
      { name: 'c', timing: true },
      { name: 'd', alone: true },
      { name: 'e' },
    ]
    const { pool, timed } = lanes(list)
    expect(pool.map((a) => a.name)).toEqual(['b', 'e'])
    expect(timed.map((a) => a.name)).toEqual(['a', 'c', 'd'])
    expect(isTiming({ name: 'x' })).toBe(false)
  })
  it('the gate runs the pool to the end, then the timing pass one at a time, then the network guard', () => {
    const pool = src.indexOf('await Promise.all(')
    const pass = src.indexOf('for (const a of timedAudits) await runTimed(a)')
    const guard = src.indexOf("name: 'network guard'")
    expect(pool).toBeGreaterThan(-1)
    expect(pass).toBeGreaterThan(pool)
    expect(guard).toBeGreaterThan(pass)
  })
  it('the old second run is gone: no audit is retried in the pool', () => {
    expect(src).not.toMatch(/retried\.push\(/)
    expect(src).toMatch(/const \{ pool, timed: timedAudits \} = lanes\(todo\)/)
  })
  it('the timing pass runs at normal priority on the timed Chrome; the pool under nice', () => {
    expect(src).toMatch(/const high = audit\.try !== undefined/)
  })
})

describe("tap paint: each tile's median, against its own ceilings", () => {
  const known = { 'chromium weather': 230, 'chromium sky': 230 }
  const runOf = (weather: number, sky: number, extra: Partial<TapPaintRun> = {}): TapPaintRun => ({
    budgets: { pressed: 100, shell: 150 },
    knownOver: known,
    problems: (weather >= 230 ? 1 : 0) + (sky >= 230 ? 1 : 0),
    timedProblems: (weather >= 230 ? 1 : 0) + (sky >= 230 ? 1 : 0),
    measured: 2,
    rows: [
      { type: 'chromium', tile: 'weather', pressed: 40, shell: weather },
      { type: 'chromium', tile: 'sky', pressed: 40, shell: sky },
    ],
    ...extra,
  })
  it('one slow tap in three does not fail: 22 Dec, weather 246 ms once, sky 256 ms once', () => {
    const v = judgeTapPaint([runOf(246, 256), runOf(212, 236 - 20), runOf(220, 225)])
    expect(v.ok).toBe(true)
  })
  it('a tile over its ceiling in two runs of three fails, naming the numbers and the ceiling', () => {
    const v = judgeTapPaint([runOf(210, 256), runOf(212, 236), runOf(220, 225)])
    expect(v.ok).toBe(false)
    expect(v.lines.join(' ')).toMatch(/chromium sky: .*256\/236\/225 → 236 ms.*ceiling 230 ms/)
  })
  it('the ceilings are the audit\'s own, unchanged: 230 ms is over', () => {
    expect(judgeTapPaint([runOf(230, 100), runOf(230, 100), runOf(230, 100)]).ok).toBe(false)
    expect(judgeTapPaint([runOf(229, 100), runOf(229, 100), runOf(229, 100)]).ok).toBe(true)
  })
  it('a problem that is not a time fails by the majority of runs, and no numbers is a failure to look', () => {
    const wrongPage = { problems: 1, timedProblems: 0 }
    expect(judgeTapPaint([runOf(200, 200, wrongPage), runOf(200, 200, wrongPage), runOf(200, 200)]).ok).toBe(false)
    expect(judgeTapPaint([runOf(200, 200, wrongPage), runOf(200, 200), runOf(200, 200)]).ok).toBe(true)
    expect(judgeTapPaint([null, null, runOf(200, 200)]).ok).toBe(false)
    expect(judgeTapPaint([]).ok).toBe(false)
  })
  it('the gate judges tap paint this way, from each run\'s tap-paint.json', () => {
    expect(src).toMatch(/medianOf: 'tap-paint'/)
    expect(src).toMatch(/judgeTapPaint\(runs\)/)
  })
})
