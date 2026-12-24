import { execSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { leadDue, leadsChanged, mergeLead, type CallFile, type Lead } from '../src/core/record/calls.ts'
import { facesSun, RECORD_SPOTS } from '../src/core/record/spots.ts'

/*
 * THE FROZEN CALLS (LEDGER-0, 1): a lead is frozen once and never rewritten.
 * The workflow runs scripts/record/check-frozen.ts before it commits; this
 * holds the same rule over the files in the repo against the last commit.
 */
const H = 3_600_000
const at = new Date('2026-12-26T21:53:00Z')
const lead = (hoursAhead: number, tempF = 50): Lead => ({ frozenAt: '2026-12-23T17:51Z', hoursAhead, sha: null, runs: {}, tempF })
const file: CallFile = { v: 1, spot: 'lynnhaven', event: 'sunset', date: '2026-12-26', at: '2026-12-26T21:53Z', leads: {} }

describe('which lead is due', () => {
  it('each lead is a bucket: 72 down to 24, 24 down to 6, 6 down to the event', () => {
    expect(leadDue(at, new Date(at.getTime() - 73 * H), [])).toBeNull()
    expect(leadDue(at, new Date(at.getTime() - 71.5 * H), [])).toBe(72)
    expect(leadDue(at, new Date(at.getTime() - 30 * H), ['72'])).toBeNull()
    expect(leadDue(at, new Date(at.getTime() - 23.5 * H), ['72'])).toBe(24)
    expect(leadDue(at, new Date(at.getTime() - 5.5 * H), ['72', '24'])).toBe(6)
    expect(leadDue(at, new Date(at.getTime() - 5.5 * H), ['72', '24', '6'])).toBeNull()
    expect(leadDue(at, new Date(at.getTime() + H), [])).toBeNull()
  })
})

describe('a frozen lead is never overwritten', () => {
  const one = mergeLead(file, 72, lead(71.5))
  it('a later run only adds the next lead', () => {
    const two = mergeLead(one, 24, lead(23.5))
    expect(Object.keys(two.leads).sort()).toEqual(['24', '72'])
    expect(two.leads['72']).toEqual(one.leads['72'])
  })
  it('a second freeze of the same lead keeps the first', () => {
    expect(mergeLead(one, 72, lead(70, 99))).toBe(one)
  })
  it('the check fails when an existing lead changes or goes', () => {
    expect(leadsChanged(one, mergeLead(one, 24, lead(23)))).toEqual([])
    expect(leadsChanged(one, { ...one, leads: { '72': lead(71.5, 51) } })).toEqual(['lynnhaven-sunset 2026-12-26: lead 72 h changed'])
    expect(leadsChanged(one, { ...one, leads: {} })).toEqual(['lynnhaven-sunset 2026-12-26: lead 72 h removed'])
    expect(leadsChanged(one, null)).toHaveLength(1)
  })
})

/* Every call file the repo holds, against the last commit's copy: nothing frozen there has changed here. */
const committed = (() => {
  try {
    return execSync('git ls-tree -r --name-only HEAD -- public/record/calls', { encoding: 'utf8' }).split('\n').filter((f) => f.endsWith('.json'))
  } catch {
    return []
  }
})()

describe('the record in the repo', () => {
  it.skipIf(committed.length === 0)('no committed lead differs from the working copy', () => {
    const bad = committed.flatMap((f) => {
      const before = JSON.parse(execSync(`git show HEAD:${f}`, { encoding: 'utf8' })) as CallFile
      let after: CallFile | null = null
      try {
        after = JSON.parse(readFileSync(f, 'utf8')) as CallFile
      } catch {
        after = null
      }
      return leadsChanged(before, after)
    })
    expect(bad).toEqual([])
  })
  const dir = 'public/record/calls'
  const files = (() => {
    try {
      return readdirSync(dir).flatMap((d) => readdirSync(join(dir, d)).map((f) => join(dir, d, f)))
    } catch {
      return []
    }
  })()
  it.skipIf(files.length === 0)('every lead sits in its bucket, and only record spots have files', () => {
    for (const f of files) {
      const c = JSON.parse(readFileSync(f, 'utf8')) as CallFile
      expect(RECORD_SPOTS.map((s) => s.id)).toContain(c.spot)
      expect(f).toBe(join(dir, c.date, `${c.spot}-${c.event}.json`))
      for (const [k, v] of Object.entries(c.leads)) {
        const lo = k === '72' ? 24 : k === '24' ? 6 : 0
        expect(v!.hoursAhead, `${f} lead ${k}`).toBeGreaterThan(lo)
        expect(v!.hoursAhead, `${f} lead ${k}`).toBeLessThanOrEqual(Number(k))
      }
    }
  })
})

describe('the record spots', () => {
  it('the six public spots, LBI the only record-only one, at 2 decimals', () => {
    expect(RECORD_SPOTS.map((s) => s.id)).toEqual(['1st-st-jetty', 'sandbridge', 'lynnhaven', 'kitty-hawk', 'obx-pier', 'lbi'])
    expect(RECORD_SPOTS.filter((s) => s.from === 'record-only').map((s) => s.at)).toEqual([{ lat: 39.64, lon: -74.18 }])
    expect(RECORD_SPOTS.find((s) => s.id === 'lynnhaven')?.surf).toBe(false)
  })
  it('a sky call only where the view faces the sun: Lynnhaven (250) faces a sunset (241), not a sunrise (119)', () => {
    expect(facesSun(250, 240.9)).toBe(true)
    expect(facesSun(250, 119.1)).toBe(false)
    expect(facesSun(80, 119.1)).toBe(true)
    expect(facesSun(80, 240.9)).toBe(false)
  })
})
