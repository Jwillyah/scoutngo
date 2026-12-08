import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * SIMPLE-8: a timing audit's second run is taken alone, after every other
 * audit has finished (scripts/gate/run-audits.mjs), never beside the load
 * that may have failed its first.
 */
const src = readFileSync('scripts/gate/run-audits.mjs', 'utf8')

describe("the gate's second look at a timing audit", () => {
  it('run() records the failure and does not re-run in the same slot', () => {
    const run = src.slice(src.indexOf('async function run(audit)'), src.indexOf('const retried = []'))
    expect(run.match(/runOnce\(/g)?.length).toBe(1)
    expect(run).toMatch(/retried\.push\(/)
  })
  it('the second runs come after both lanes have finished, one at a time, before the network guard', () => {
    const lanes = src.indexOf('await Promise.all([')
    const second = src.indexOf('for (const r of retried) await runOnce({ ...r.audit, retried: true })')
    const guard = src.indexOf("name: 'network guard'")
    expect(lanes).toBeGreaterThan(-1)
    expect(second).toBeGreaterThan(lanes)
    expect(guard).toBeGreaterThan(second)
  })
  it('only timing audits get a second run', () => {
    expect(src).toMatch(/if \(first\.code === 0 \|\| audit\.timing !== true\) return first/)
  })
})
