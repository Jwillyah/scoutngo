import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-expect-error a .mjs script without types
import { dragSteps, FLICKS, SCRUB_HOLD_MS, STEP_MS, touchDrag, verticalDrag } from '../scripts/sheetFlicks.mjs'
import { FLICK_PX_PER_MS, releaseVelocity } from '../src/core/sheetMotion.ts'

/*
 * SIMPLE-8d-2e, 1: THE GESTURE AUDIT'S DRAG MEASURES THE APP, NOT THE RUNNER.
 * It failed 2 of 3 runs alone: "only 3 of 6 full down drags arrived as
 * flicks". Its drags were paced by the runner's clock, each dispatch a round
 * trip of about 35 ms, so a 90 px flick at 2.4 px/ms went out as moves at 5,
 * 36 and 71 ms and the page read its last few px as 0.035 to 0.2 px/ms
 * (SCOUTNGO_FLICK_DIAG=1, 22 Dec). Each move now carries its own timestamp at
 * a fixed step and speed; the page reads the event's timeStamp
 * (src/components/BottomSheet.tsx), so it reads the speed asked, whatever the
 * runner's latency. Here a send that takes 35 ms a call, and the app's own
 * releaseVelocity over the stamps it was handed.
 */
type Sent = { type: string; touchPoints: { y: number }[]; timestamp?: number }
const slowSend = (log: Sent[]) => async (_method: string, params: Sent) => {
  log.push(params)
  await new Promise((r) => setTimeout(r, 35))
}

describe('the synthetic drag', () => {
  it('steps are at most STEP_MS apart, at least two, evenly spaced, the last at the end', () => {
    for (const d of [5, 8, 16.7, 37.5, 120]) {
      const s = dragSteps(d) as { at: number; share: number }[]
      expect(s.length).toBeGreaterThanOrEqual(2)
      expect(s.at(-1)!.at).toBeCloseTo(d, 9)
      expect(s.at(-1)!.share).toBe(1)
      for (let i = 1; i < s.length; i += 1) expect(s[i].at - s[i - 1].at).toBeLessThanOrEqual(STEP_MS + 1e-9)
    }
  })

  it('with a 35 ms round trip per event, the page reads the speed asked, every flick', { timeout: 20_000 }, async () => {
    for (const [len, speed] of FLICKS as [number, number][]) {
      const log: Sent[] = []
      await verticalDrag(slowSend(log), { x: 100, y: 400 }, len, speed)
      const samples = log.filter((e) => e.type !== 'touchEnd').map((e) => [e.timestamp! * 1000, e.touchPoints[0].y] as const)
      const v = releaseVelocity(samples)
      expect(v, `${len} px at ${speed} px/ms`).toBeCloseTo(speed, 4)
      expect(Math.abs(v)).toBeGreaterThanOrEqual(FLICK_PX_PER_MS)
      expect(log.every((e) => typeof e.timestamp === 'number')).toBe(true)
    }
  })

  it('a slow drag reads slow, and its release comes after the hold', async () => {
    const log: Sent[] = []
    await verticalDrag(slowSend(log), { x: 100, y: 400 }, -20, 0.1, 160)
    const moves = log.filter((e) => e.type === 'touchMove')
    const samples = [log[0], ...moves].map((e) => [e.timestamp! * 1000, e.touchPoints[0].y] as const)
    expect(releaseVelocity(samples)).toBeCloseTo(-0.1, 4)
    const end = log.at(-1)!
    expect(end.type).toBe('touchEnd')
    expect(end.timestamp! * 1000 - moves.at(-1)!.timestamp! * 1000).toBeGreaterThanOrEqual(160 - 1e-6)
  })
})

/* SIMPLE-8d-2f 5b (Jwilly: "follow the app, not the test. A flick has no hold and a drag-to-scrub does"). */
describe('each drag is the gesture it tests', () => {
  const noWait = async () => {}
  it('the app reads a release\'s speed from its moves: a hold before letting go changes nothing (src/components/BottomSheet.tsx keeps no sample at the release)', async () => {
    const pts = Array.from({ length: 8 }, (_, i) => ({ x: 100, y: 400 - i * 10 }))
    const speedOf = async (hold: number) => {
      const log: Sent[] = []
      await touchDrag(async (_m: string, p: Sent) => void log.push(p), pts, noWait, hold)
      const end = log.at(-1)!
      const moves = log.filter((e) => e.type !== 'touchEnd')
      return { v: releaseVelocity(moves.map((e) => [e.timestamp! * 1000, e.touchPoints[0].y] as const)), held: end.timestamp! * 1000 - moves.at(-1)!.timestamp! * 1000 }
    }
    const flick = await speedOf(0)
    const scrub = await speedOf(SCRUB_HOLD_MS)
    expect(flick.v).toBeCloseTo(-10 / 16, 6)
    expect(scrub.v).toBe(flick.v)
    expect(flick.held).toBeLessThan(SCRUB_HOLD_MS)
    expect(scrub.held).toBeGreaterThanOrEqual(SCRUB_HOLD_MS)
  })
  it('in the gesture audit, the scrubs hold and nothing else does; the slow sheet pulls are slow by speed, with no hold', () => {
    const audit = readFileSync('scripts/audit-gestures.mjs', 'utf8')
    const drags = [...audit.matchAll(/await drag\(c\.send, .*$/gm)].map((m) => m[0])
    expect(drags).toHaveLength(5)
    const held = drags.filter((d) => /SCRUB_HOLD_MS\)$/.test(d))
    expect(held).toHaveLength(2)
    for (const d of held) expect(audit.slice(0, audit.indexOf(d)).split('\n').slice(-2).join(' ')).toMatch(/drag-to-scrub/)
    const flicks = readFileSync('scripts/sheetFlicks.mjs', 'utf8')
    expect([...flicks.matchAll(/await verticalDrag\(send, [^\n]*\)/g)].map((m) => m[0])).toEqual(['await verticalDrag(send, at, dir === \'up\' ? -len : len, speed)', 'await verticalDrag(send, s0.handle, -grow, SLOW_PX_PER_MS)'])
  })
})
