/*
 * THE TIMING PASS: WHICH AUDITS IT HOLDS, AND ITS VERDICT (SIMPLE-8d-2d, 1;
 * SIMPLE-8d-2e, 1).
 *
 * A timing audit (`timing: true` or `alone: true` in run-audits.mjs) runs
 * after every other audit has finished, one at a time, with nothing beside it.
 *
 * A NORMAL GATE RUNS EACH ONCE (Jwilly, 22 Dec: "Set SCOUTNGO_TIMING_RUNS=1
 * for normal gates. A timing audit that fails gets rerun alone, up to 3
 * times, judged on the median. The full median-of-3 pass runs nightly only").
 * A pass on the first run passes. A failure is run again alone, up to
 * RERUN_CAP runs in all, and the median of those decides: fail, pass, pass
 * passes; fail, fail fails.
 *
 * THE NIGHTLY MODE (SCOUTNGO_GATE_NIGHTLY=1, or SCOUTNGO_TIMING_RUNS=3) is
 * the full pass: every timing audit at least two runs, its verdict the median
 * of three: two passes pass, two failures fail, and the third run is taken
 * only when the first two disagree.
 *
 * An audit's exit code is its own verdict against its own budgets and
 * ceilings, none of which the median changes.
 */

/** A timing audit: it waits on time, frames or settling, so load can fail it. */
export const isTiming = (audit) => audit.timing === true || audit.alone === true

/** Splits the gate's list into the side-by-side pool and the timing pass, in the gate's order. */
export function lanes(audits) {
  return { pool: audits.filter((a) => !isTiming(a)), timed: audits.filter(isTiming) }
}

/** The nightly mode: the full median-of-3 pass (docs/gate.md). */
export const isNightly = (env = process.env) => env.SCOUTNGO_GATE_NIGHTLY === '1'

/** At most this many runs, in all, of a timing audit that failed its one run in a normal gate. */
export const RERUN_CAP = 3

/**
 * How many runs each timing audit takes before a failure: SCOUTNGO_TIMING_RUNS,
 * odd, at least 1; by default 1, or 3 in the nightly mode.
 */
export function timingRuns(env = process.env) {
  const fallback = isNightly(env) ? 3 : 1
  const n = Math.floor(Number(env.SCOUTNGO_TIMING_RUNS ?? fallback))
  if (!Number.isFinite(n) || n < 1) return fallback
  return n % 2 === 0 ? n + 1 : n
}

/**
 * The verdict so far from the exit codes of the runs taken: 'pass' or 'fail'
 * once a majority of `runs` agrees (the median of the outcomes is settled),
 * else 'more'.
 */
export function medianVerdict(codes, runs = 3) {
  const need = Math.floor(runs / 2) + 1
  const passes = codes.filter((c) => c === 0).length
  const fails = codes.length - passes
  if (passes >= need) return 'pass'
  if (fails >= need) return 'fail'
  return 'more'
}

/**
 * The timing pass's verdict from the exit codes so far, with `runs` from
 * timingRuns(): one run (a normal gate) passes on a pass, and a failure goes
 * to the median of RERUN_CAP; more than one is the median of `runs`.
 */
export function timingVerdict(codes, runs = 1) {
  if (runs > 1) return medianVerdict(codes, runs)
  if (codes.length === 0) return 'more'
  if (codes[0] === 0) return 'pass'
  return medianVerdict(codes, RERUN_CAP)
}

/**
 * Tap paint, judged by each tile's median: whether to take another run, from
 * the exit codes so far. A normal gate: one run, and after a failure up to
 * RERUN_CAP in all. Nightly: two clean runs settle it (every median is at most
 * the larger of two passing numbers), else all `runs`.
 */
export function tapPaintMore(codes, runs = 1) {
  if (codes.length === 0) return true
  if (runs === 1) return codes[0] !== 0 && codes.length < RERUN_CAP
  if (codes.length === 2 && codes.every((c) => c === 0)) return false
  return codes.length < runs
}

/** Tap paint passed by its exit codes alone, with no medians to take: one clean run (normal), two (nightly). */
export function tapPaintClean(codes, runs = 1) {
  const need = runs === 1 ? 1 : 2
  return codes.length === need && codes.every((c) => c === 0)
}

/** The median of some numbers (the middle one; the mean of the two middle ones for an even count), or null for none. */
export function median(xs) {
  const v = xs.filter((x) => typeof x === 'number' && Number.isFinite(x)).sort((a, b) => a - b)
  if (v.length === 0) return null
  const m = Math.floor(v.length / 2)
  return v.length % 2 === 1 ? v[m] : (v[m - 1] + v[m]) / 2
}

/*
 * TAP PAINT, BY THE MEDIAN OF ITS NUMBERS. Its ceilings sit inside one run's
 * noise (22 Dec, alone at load 2.3 on clean b243d13: Chromium weather's page
 * shell 246 ms, then sky 256 ms and 236 ms, against a 230 ms ceiling), so a
 * pass/fail median of whole runs would still turn on one slow tap. Here each
 * tile's pressed and page-shell times are the median of the runs'
 * (tap-paint.json from each), held to the audit's own budgets and ceilings,
 * unchanged. A problem that is not a time (a wrong page, a double tap
 * leaving two, nothing measured) fails by the majority of runs.
 */
export function judgeTapPaint(runs) {
  const lines = []
  const needed = Math.floor(runs.length / 2) + 1
  if (runs.length === 0) return { ok: false, lines: ['no tap paint run wrote its numbers (could not look)'] }
  const other = runs.filter((r) => r === null || r.measured === 0 || r.problems - r.timedProblems > 0).length
  if (other >= needed) lines.push(`${other} of ${runs.length} runs had a problem that is not a time, or measured nothing`)
  const ok = runs.filter((r) => r !== null)
  const { budgets, knownOver } = ok[0] ?? { budgets: { pressed: 100, shell: 150 }, knownOver: {} }
  const keys = [...new Set(ok.flatMap((r) => r.rows.map((row) => `${row.type} ${row.tile}`)))]
  for (const key of keys) {
    const rows = ok.map((r) => r.rows.find((row) => `${row.type} ${row.tile}` === key)).filter((x) => x !== undefined)
    const pressed = median(rows.map((x) => x.pressed))
    const shell = median(rows.map((x) => x.shell))
    const said = `${key}: pressed ${rows.map((x) => x.pressed?.toFixed(0) ?? '—').join('/')} → ${pressed?.toFixed(0) ?? '—'} ms, shell ${rows.map((x) => x.shell?.toFixed(0) ?? '—').join('/')} → ${shell?.toFixed(0) ?? '—'} ms`
    if (rows.length < needed) lines.push(`${key}: measured in ${rows.length} of ${runs.length} runs`)
    else if (pressed === null || pressed >= budgets.pressed) lines.push(`${said} (pressed budget ${budgets.pressed} ms)`)
    else if (shell === null) lines.push(`${said} (its page never opened)`)
    else if (shell >= budgets.shell && !(knownOver[key] !== undefined && shell < knownOver[key])) lines.push(`${said} (shell budget ${budgets.shell} ms${knownOver[key] === undefined ? '' : `, ceiling ${knownOver[key]} ms`})`)
  }
  return { ok: lines.length === 0, lines, keys: keys.length }
}
