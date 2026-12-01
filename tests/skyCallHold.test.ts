import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { CallRead } from '../src/core/briefing.ts'
import type { SkyCallFull, SkyCalls } from '../src/core/skyCall.ts'
import { holdCall, holdSkyCalls, SKY_CALL_HOLD_MS, type HeldCall } from '../src/core/skyCallHold.ts'

/*
 * THE WORD HOLDS (Batch SIMPLE-4, 3.2; 24 Nov: Likely and Possible by turns,
 * minutes apart). The call is worked out again every minute from inputs that
 * step on clock edges (a report's age, a new report, T-60, a satellite read);
 * the screen's word changes only when a new word has stood SKY_CALL_HOLD_MS.
 */
const EVENT = new Date('2026-11-24T21:52:00Z')
const MIN = 60_000
const read = (call: CallRead['call'], why: string): CallRead => ({ kind: 'sunset', event: EVENT, call, why, confirmed: call === 'Go', colorFrom: null, colorTo: null, setUp: null, agree: 3, of: 5 })
const full = (call: CallRead['call'], why = call ?? 'none'): SkyCallFull => ({
  kind: 'sunset',
  event: EVENT,
  read: read(call, why),
  call,
  word: call === 'Go' ? 'color likely' : call === 'Maybe' ? 'color possible' : call === 'Skip' ? 'color unlikely' : null,
  from: null,
  to: null,
  sunDeg: 245,
  lookDeg: 245,
  dayIndex: 0,
  verdict: null,
  doubt: null,
  clearsAt: null,
  fog: null,
})
const t0 = EVENT.getTime() - 60 * MIN

describe('one event’s word', () => {
  it('the first word shows at once', () => {
    expect(holdCall(undefined, full('Go'), t0).shown.call).toBe('Go')
  })

  it('"no word yet" (the briefing still loading) is never held: the first real word shows the minute it comes (gate, 1 Dec)', () => {
    let h = holdCall(undefined, full(null), t0)
    expect(h.shown.call).toBeNull()
    h = holdCall(h, full('Maybe'), t0 + MIN)
    expect(h.shown.call).toBe('Maybe')
    expect(h.pending).toBeNull()
    /* Through the store, as useSkyCalls reads it: loading, then the call, the same minute. */
    const store = new Map<string, HeldCall>()
    const calls = (c: CallRead['call']): SkyCalls => ({ now: full(c), sunrise: null, sunset: full(c) })
    expect(holdSkyCalls(calls(null), store, '36.851,-75.980', t0).now?.call).toBeNull()
    expect(holdSkyCalls(calls('Maybe'), store, '36.851,-75.980', t0).now?.word).toBe('color possible')
  })

  it('a word going to "no word" holds the word (a read lost mid-way does not blank the screen at once)', () => {
    let h = holdCall(undefined, full('Go'), t0)
    h = holdCall(h, full(null), t0 + MIN)
    expect(h.shown.call).toBe('Go')
  })

  it('Likely, Possible, Likely every few minutes (24 Nov): the screen says Likely throughout, with Likely’s why', () => {
    let h: HeldCall | undefined
    const said: string[] = []
    const seq: CallRead['call'][] = ['Go', 'Go', 'Go', 'Maybe', 'Maybe', 'Maybe', 'Go', 'Go', 'Maybe', 'Maybe', 'Go', 'Go', 'Go', 'Maybe']
    seq.forEach((c, i) => {
      h = holdCall(h, full(c, c === 'Go' ? 'deck reported' : 'report too old'), t0 + i * 3 * MIN)
      said.push(`${h.shown.call}:${h.shown.read?.why}`)
    })
    expect(new Set(said)).toEqual(new Set(['Go:deck reported']))
  })

  it('a new word that stands SKY_CALL_HOLD_MS without a break takes over, and not a minute before', () => {
    let h = holdCall(undefined, full('Go'), t0)
    for (let m = 1; m < SKY_CALL_HOLD_MS / MIN; m += 1) {
      h = holdCall(h, full('Maybe'), t0 + m * MIN)
      expect(h.shown.call, `${m} min`).toBe('Go')
    }
    h = holdCall(h, full('Maybe'), t0 + (SKY_CALL_HOLD_MS / MIN) * MIN)
    expect(h.shown.call).toBe('Go')
    h = holdCall(h, full('Maybe'), t0 + (SKY_CALL_HOLD_MS / MIN + 1) * MIN)
    expect(h.shown.call).toBe('Maybe')
  })

  it('a break restarts the wait', () => {
    let h = holdCall(undefined, full('Go'), t0)
    h = holdCall(h, full('Maybe'), t0 + MIN)
    h = holdCall(h, full('Go'), t0 + 8 * MIN)
    h = holdCall(h, full('Maybe'), t0 + 9 * MIN)
    h = holdCall(h, full('Maybe'), t0 + 18 * MIN)
    expect(h.shown.call).toBe('Go')
    h = holdCall(h, full('Maybe'), t0 + 19 * MIN)
    expect(h.shown.call).toBe('Maybe')
  })

  it('the same minute asked twice (two screens) gives the same state', () => {
    const a = holdCall(holdCall(undefined, full('Go'), t0), full('Maybe'), t0 + MIN)
    expect(holdCall(a, full('Maybe'), t0 + MIN)).toEqual(a)
  })
})

describe('every screen reads the same held word', () => {
  it('two screens, one store: the second sees the first’s held word, not the minute’s', () => {
    const store = new Map<string, HeldCall>()
    const calls = (c: CallRead['call']): SkyCalls => ({ now: full(c), sunrise: null, sunset: full(c) })
    holdSkyCalls(calls('Go'), store, '36.851,-75.980', t0)
    const home = holdSkyCalls(calls('Maybe'), store, '36.851,-75.980', t0 + MIN)
    const skyPage = holdSkyCalls(calls('Maybe'), store, '36.851,-75.980', t0 + MIN)
    expect(home.now?.call).toBe('Go')
    expect(home.sunset?.call).toBe('Go')
    expect(skyPage.now?.word).toBe('color likely')
    /* Another spot has its own word. */
    expect(holdSkyCalls(calls('Maybe'), store, '36.900,-76.000', t0 + MIN).now?.call).toBe('Maybe')
  })

  it('the hook holds, and the home tile, moment card, Go alert, Sky pages and Best Sky read the hook', () => {
    expect(readFileSync('src/lib/useSkyCalls.ts', 'utf8')).toMatch(/return holdSkyCalls\(calls, HELD,/)
    expect(readFileSync('src/components/TileHome.tsx', 'utf8')).toMatch(/const calls = useSkyCalls\(brief, venue, now, timeZone\)/)
    expect(readFileSync('src/components/TileHome.tsx', 'utf8')).toMatch(/useGoAlert\(call, now, timeZone\)/)
    expect(readFileSync('src/components/SkyPage.tsx', 'utf8')).toMatch(/const one = useSkyCalls\(brief, venue, realNow, timeZone\)/)
    expect(readFileSync('src/components/SkyFire.tsx', 'utf8')).toMatch(/const one = useSkyCalls\(brief, venue, realNow, timeZone\)\[kind\]/)
    expect(readFileSync('src/components/SunMoonNightPage.tsx', 'utf8')).toMatch(/const calls = useSkyCalls\(brief, venue, now, timeZone\)/)
    expect(readFileSync('src/components/BestSkyPage.tsx', 'utf8')).toMatch(/useSkyCalls\(/)
  })
})
