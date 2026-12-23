import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { callGrade, callStrip, confidenceLine, recordSteps, skyStep, stepDots, stepMiss, stepRange, stepRecorded, stepsOfWords, stepStored, STEP_WORD, type SkyStep, type StepEvidence } from '../src/core/skyStep.ts'
import { NO_CLOUD_NOTE, skyFloor } from '../src/core/skyFloor.ts'
import { entryGraded, ratingHit } from '../src/lib/fireLog.ts'
import { markStep, MARK_EVERY_MS, SKY_STEPS_KEY, stepMarks, stepsKey } from '../src/lib/skyCallSteps.ts'
import { parseFireLog, RATING_LABEL, RATING_STEP, RATINGS } from '../src/lib/fireLog.ts'
import { formatShortHour, wallClock } from '../src/core/timezone.ts'

/*
 * BATCH SIMPLE-6, H12: the sky call on one 5-step scale, the same as the
 * "How was it?" rating. 1 Flat · 2 A little · 3 Some color · 4 Good · 5 Fire.
 */
const r = (call: StepEvidence['call'], agree: number, of: number, more: Partial<StepEvidence> = {}): StepEvidence => ({ call, agree, of, ...more })

describe('the step, computed from the call and its evidence, never a model\'s word', () => {
  it('the words and the scale', () => {
    expect([1, 2, 3, 4, 5].map((s) => STEP_WORD[s as SkyStep])).toEqual(['Flat', 'A little', 'Some color', 'Good', 'Fire'])
  })
  it('Possible (Maybe) is 3, whatever the count', () => {
    expect(skyStep(r('Maybe', 0, 5))).toBe(3)
    expect(skyStep(r('Maybe', 5, 5))).toBe(3)
  })
  it('Likely (Go) is 4; 5 only when every named model lights it AND the gap toward the sun was seen open', () => {
    expect(skyStep(r('Go', 4, 5, { gapAt: new Date() }))).toBe(4)
    expect(skyStep(r('Go', 5, 5, { gapAt: null }))).toBe(4)
    expect(skyStep(r('Go', 5, 5, { gapAt: new Date() }))).toBe(5)
    /* Two models are not enough to say "every model". */
    expect(skyStep(r('Go', 2, 2, { gapAt: new Date() }))).toBe(4)
    /* A Go the stations made over the models (0 of 5 light it) is Good, not Fire. */
    expect(skyStep(r('Go', 0, 5, { gapAt: new Date() }))).toBe(4)
  })
  it('Unlikely (Skip) is 2 when anything computed sees some light, else 1', () => {
    expect(skyStep(r('Skip', 0, 5))).toBe(1)
    expect(skyStep(r('Skip', 0, 5, { glowAgree: 0, meanLit: false }))).toBe(1)
    expect(skyStep(r('Skip', 1, 5))).toBe(2)
    expect(skyStep(r('Skip', 0, 5, { glowAgree: 1 }))).toBe(2)
    expect(skyStep(r('Skip', 0, 5, { meanLit: true }))).toBe(2)
  })
  it('SIMPLE-8b, 1.10: a mean sky read and lighting nothing is Flat, whatever one model sees (its why says "not expected to light")', () => {
    expect(skyStep(r('Skip', 1, 5, { glowAgree: 1, meanLit: false }))).toBe(1)
    expect(confidenceLine(r('Skip', 1, 5, { meanLit: false }))).toBe('could go 1–2')
  })
  it('no call, no step: a dash, never a guess', () => {
    expect(skyStep(r(null, 3, 5))).toBeNull()
    expect(skyStep(null)).toBeNull()
  })
})

describe('the dots', () => {
  it('five, filled to the step', () => {
    expect(stepDots(1)).toBe('●○○○○')
    expect(stepDots(3)).toBe('●●●○○')
    expect(stepDots(5)).toBe('●●●●●')
  })
})

describe('the confidence line, only when the models disagree', () => {
  it('"could go 2–4" for a Some color 2 of 5 models light', () => {
    expect(confidenceLine(r('Maybe', 2, 5))).toBe('could go 2–4')
  })
  it('kept inside 1-5', () => {
    expect(confidenceLine(r('Skip', 1, 5))).toBe('could go 1–3')
    expect(stepRange(r('Go', 4, 5, { gapAt: new Date() }))).toEqual({ lo: 3, hi: 5 })
  })
  it('the opposite sky\'s split counts too', () => {
    expect(confidenceLine(r('Skip', 0, 5, { glowAgree: 2 }))).toBe('could go 1–3')
  })
  it('no line when they agree: none light it, or all do, or there is one model', () => {
    expect(confidenceLine(r('Skip', 0, 5))).toBeNull()
    expect(confidenceLine(r('Go', 5, 5, { gapAt: new Date() }))).toBeNull()
    expect(confidenceLine(r('Maybe', 1, 1))).toBeNull()
    expect(confidenceLine(null)).toBeNull()
  })
})

describe('the old words, mapped (H12: Unlikely 1-2, Possible 3, Likely 4, Fire 5)', () => {
  it('a stored forecast reads back as its steps', () => {
    expect(stepsOfWords('Color unlikely')).toEqual({ lo: 1, hi: 2 })
    expect(stepsOfWords('Color unlikely: no clouds to catch the light')).toEqual({ lo: 1, hi: 2 })
    expect(stepsOfWords('Color possible')).toEqual({ lo: 3, hi: 3 })
    expect(stepsOfWords('Fire possible')).toEqual({ lo: 3, hi: 3 })
    expect(stepsOfWords('Color likely')).toEqual({ lo: 4, hi: 4 })
    expect(stepsOfWords('Fire')).toEqual({ lo: 5, hi: 5 })
    expect(stepsOfWords(null)).toBeNull()
  })
  it('the new store is the step itself, and reads back exactly', () => {
    for (const s of [1, 2, 3, 4, 5] as SkyStep[]) expect(stepsOfWords(stepStored(s))).toEqual({ lo: s, hi: s })
    expect(stepStored(4)).toBe('Good · 4/5')
  })
  it('a miss is the steps to the range\'s nearer end', () => {
    expect(stepMiss(2, { lo: 1, hi: 2 })).toBe(0)
    expect(stepMiss(3, { lo: 1, hi: 2 })).toBe(1)
    expect(stepMiss(1, { lo: 3, hi: 3 })).toBe(2)
  })
})

describe('the rating: the same five steps; stored ratings need no rewrite', () => {
  it('each stored key sits on the step of the same name', () => {
    expect(RATINGS.map((k) => [k, RATING_STEP[k], RATING_LABEL[k]])).toEqual([
      ['nothing', 1, 'Flat'],
      ['little', 2, 'A little'],
      ['some', 3, 'Some color'],
      ['good', 4, 'Good'],
      ['fired', 5, 'Fire'],
    ])
  })
  it('a log kept by an older build reads back with its ratings as they were, now on the step scale', () => {
    const old = JSON.stringify([
      { id: 'a', date: '2026-11-23', event: 'sunset', place: 'P', outcome: 'fired', forecast: 'Color likely', photo: null, rating: 'fired' },
      { id: 'b', date: '2026-11-22', event: 'sunset', place: 'P', outcome: 'meh', forecast: 'Color unlikely', photo: null, rating: 'little' },
      /* Before ratings: an outcome alone stays unrated ("fired" is Good or Fire; which, was not kept). */
      { id: 'c', date: '2026-11-21', event: 'sunset', place: 'P', outcome: 'fired', forecast: null, photo: null },
    ])
    const log = parseFireLog(old)!
    expect(log.map((e) => (e.rating == null ? null : RATING_STEP[e.rating]))).toEqual([5, 2, null])
  })
})

describe('how the call moved: only from the steps this phone kept', () => {
  const TZ = 'America/New_York'
  const at = (hhmm: string) => new Date(`2026-12-06T${hhmm}:00-05:00`)
  const label = (d: Date) => formatShortHour(d, TZ, 12)
  const hourStart = (d: Date) => new Date(Math.floor(d.getTime() / 60_000) * 60_000 - (wallClock(d, TZ)?.minute ?? 0) * 60_000)

  it('3p, 4p, now: each hour the last step kept in it', () => {
    const marks = [
      { at: at('15:05').getTime(), step: 3 as SkyStep },
      { at: at('15:40').getTime(), step: 3 as SkyStep },
      { at: at('16:10').getTime(), step: 3 as SkyStep },
      { at: at('16:50').getTime(), step: 2 as SkyStep },
    ]
    const cells = callStrip(marks, 2, at('17:02'), label, hourStart)
    expect(cells.map((c) => `${c.label} ${c.step}`)).toEqual(['3p 3', '4p 2', 'now 2'])
  })
  it('an hour the app was closed is left out, never filled', () => {
    const cells = callStrip([{ at: at('14:20').getTime(), step: 3 }], 3, at('16:30'), label, hourStart)
    expect(cells.map((c) => c.label)).toEqual(['2p', 'now'])
  })
  it('nothing kept before now\'s hour: no strip', () => {
    expect(callStrip([], 3, at('16:30'), label, hourStart)).toEqual([])
    expect(callStrip([{ at: at('16:05').getTime(), step: 3 }], 3, at('16:30'), label, hourStart)).toEqual([])
    expect(callStrip([{ at: at('15:05').getTime(), step: 3 }], null, at('16:30'), label, hourStart)).toEqual([])
  })
})

describe('the steps kept on the phone (src/lib/skyCallSteps.ts)', () => {
  const store: Record<string, string> = {}
  const s = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v) }
  const event = new Date('2026-12-06T21:48:00Z')
  const key = stepsKey('36.850,-76.290', 'sunset', event)
  const t = (min: number) => new Date(event.getTime() - 120 * 60_000 + min * 60_000)
  beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k]
  })
  afterEach(() => vi.unstubAllGlobals())

  it('a mark on a change, or every 15 min while shown; the same step a minute later adds nothing', () => {
    markStep(key, event, 3, t(0), s)
    markStep(key, event, 3, t(1), s)
    markStep(key, event, 3, t(MARK_EVERY_MS / 60_000), s)
    markStep(key, event, 2, t(16), s)
    expect(stepMarks(key, s).map((m) => m.step)).toEqual([3, 3, 2])
  })
  it('kept per spot and event, dropped a day and a half after the event', () => {
    markStep(key, event, 3, t(0), s)
    const later = new Date(event.getTime() + 40 * 3_600_000)
    const other = new Date(event.getTime() + 39 * 3_600_000)
    markStep(stepsKey('36.850,-76.290', 'sunset', other), other, 4, later, s)
    expect(stepMarks(key, s)).toEqual([])
    expect(Object.keys(JSON.parse(store[SKY_STEPS_KEY]))).toHaveLength(1)
  })
  it('a store that cannot be read gives no marks, so no strip', () => {
    store[SKY_STEPS_KEY] = '{not json'
    expect(stepMarks(key, s)).toEqual([])
    expect(stepMarks(key, null)).toEqual([])
  })
})

/*
 * THE LOGGED EVENINGS, RE-GRADED (H12). Each row: what the app said at the
 * event (the call and, where it was logged, the models' counts), the step
 * the code gives it, and the step the sky was rated (Jwilly's words, as a
 * range where the words span two steps). Sources: fixtures/truth/*.json,
 * docs/batches/run-queue-3.md, and the replays in measurements/ named per
 * row. The table is in docs/batches/run-queue-3.md.
 */
describe('the logged evenings on the 5-step scale', () => {
  const rows: { day: string; said: StepEvidence; rated: { lo: SkyStep; hi: SkyStep } }[] = [
    /* measurements/2026-11-02-truth-5-replay.md "before", T-30: Maybe. FIRED: Good or Fire. */
    { day: '2026-11-02 sunset Chix Beach', said: r('Maybe', 1, 5), rated: { lo: 4, hi: 5 } },
    /* fixtures/truth/2026-11-11-lynnhaven-sunset.json: Maybe; "kinda good, not a banger". */
    { day: '2026-11-11 sunset Lynnhaven', said: r('Maybe', 0, 5), rated: { lo: 3, hi: 4 } },
    /* fixtures/truth/2026-11-12-vb-sunset.json "Unlikely"; measurements/2026-11-12-sunset-stages.md T-3h: 0 of 5 toward the sun, 1 of 5 the afterglow. "okay, prob more pink". */
    { day: '2026-11-12 sunset VB pier', said: r('Skip', 0, 5, { glowAgree: 1 }), rated: { lo: 3, hi: 3 } },
    /* measurements/2026-11-13-sunrise-stages.md T-30: Go, 4 of 5; fixtures/truth/2026-11-13-vb.json truth "Maybe". */
    { day: '2026-11-13 sunrise VB pier', said: r('Go', 4, 5, { gapAt: new Date(0) }), rated: { lo: 3, hi: 3 } },
    /* measurements/2026-11-16-sunset-replay-before.md T-30: color possible; fixtures/truth/2026-11-14-vb-sunset.json "Good toward WSW". */
    { day: '2026-11-14 sunset VB', said: r('Maybe', 0, 5, { glowAgree: 5 }), rated: { lo: 4, hi: 4 } },
    /* measurements/2026-11-16-sunset-replay-before.md T-30: color likely, 3 of 5; fixtures/truth/2026-11-15-vb-sunset.json "Fire". */
    { day: '2026-11-15 sunset VB', said: r('Go', 3, 5), rated: { lo: 5, hi: 5 } },
    /* fixtures/truth/2026-12-04-norfolk-sunset.json: Likely from about 4:45 PM; no colour. */
    { day: '2026-12-04 sunset Norfolk', said: r('Go', 0, 0), rated: { lo: 1, hi: 1 } },
    /* docs/batches/run-queue-3.md: called Possible; the cams "Some / Good". */
    { day: '2026-12-06 sunrise Sandbridge', said: r('Maybe', 0, 0), rated: { lo: 3, hi: 4 } },
    /* fixtures/truth/2026-12-06-norfolk-sunset.json: Possible all afternoon (Unlikely only at 4:57, after the 4:47 sunset); "about 2 of 5". */
    { day: '2026-12-06 sunset Norfolk', said: r('Maybe', 2, 5), rated: { lo: 2, hi: 2 } },
  ]
  const graded = rows.map((x) => {
    const step = skyStep(x.said) as SkyStep
    return { day: x.day, step, miss: stepMiss(step, x.rated) }
  })
  it('the steps the code gives the calls as they were said', () => {
    expect(graded.map((g) => g.step)).toEqual([3, 3, 2, 4, 3, 4, 4, 3, 3])
  })
  it('hit rate: exact 2 of 9, within one step 8 of 9 (the miss: 4 Dec, Good said, Flat seen)', () => {
    expect(graded.filter((g) => g.miss === 0).length).toBe(2)
    expect(graded.filter((g) => g.miss <= 1).length).toBe(8)
    expect(graded.filter((g) => g.miss > 1).map((g) => g.day)).toEqual(['2026-12-04 sunset Norfolk'])
  })
})

/* SIMPLE-8d-2f 2 (Jwilly, 22 Dec): with no cloud in any model, 1 with a second line, graded 1-2. */
describe('the no-cloud 1: its second line and the record\'s 1-2', () => {
  const clear = Array(8).fill(0)
  const floor = skyFloor({ lineCover: clear, lineHigh: clear, lineMid: clear, aod: null })!
  const read = r('Skip', 0, 5, { meanLit: false, floor })
  it('the step stays 1; the second line is the note, not "could go 1–2"', () => {
    expect(skyStep(read)).toBe(1)
    expect(confidenceLine(read)).toBe(NO_CLOUD_NOTE)
    expect(NO_CLOUD_NOTE).toBe('Could be 2 if thin high cloud shows up · look at the sky')
  })
  it('the record grades it 1-2, kept as "Flat · 1–2/5" and read back; a rating of 2 is a hit, 3 within one step', () => {
    expect(recordSteps(read)).toEqual({ lo: 1, hi: 2 })
    expect(stepRecorded(read)).toBe('Flat · 1–2/5')
    expect(stepsOfWords('Flat · 1–2/5')).toEqual({ lo: 1, hi: 2 })
    expect(ratingHit('little', stepsOfWords(stepRecorded(read))!)).toBe(true)
    expect(stepMiss(3, stepsOfWords(stepRecorded(read))!)).toBe(1)
  })
  it('every other call is graded by its step alone (a split, thin high\'s 2-3)', () => {
    expect(recordSteps(r('Maybe', 2, 5))).toEqual({ lo: 3, hi: 3 })
    expect(stepRecorded(r('Maybe', 2, 5))).toBe('Some color · 3/5')
    const thin = skyFloor({ lineCover: clear, lineHigh: [30, 0, 0, 0, 0, 0, 0, 0], aod: null })!
    expect(recordSteps(r('Skip', 0, 5, { floor: thin }))).toEqual({ lo: 2, hi: 2 })
    expect(confidenceLine(r('Skip', 0, 5, { floor: thin }))).toBe('could go 2–3')
    expect(stepRecorded(null)).toBeNull()
  })
  it('haze only from a known aerosol figure: none (null) is no haze line and lifts nothing', () => {
    expect(skyFloor({ lineCover: clear, lineHigh: clear, lineMid: clear, aod: null })?.why).not.toMatch(/haze/)
    expect(skyFloor({ lineCover: clear, lineHigh: clear, lineMid: clear })?.lo).toBe(1)
    expect(skyFloor({ lineCover: clear, lineHigh: clear, lineMid: clear, aod: 0.1 })?.why).not.toMatch(/haze/)
    /* SIMPLE-8d-2g 2: real haze is above about 0.3 (Jwilly, 23 Dec); 0.22 and 0.3 are no haze line. */
    expect(skyFloor({ lineCover: clear, lineHigh: clear, lineMid: clear, aod: 0.22 })?.lo).toBe(1)
    expect(skyFloor({ lineCover: clear, lineHigh: clear, lineMid: clear, aod: 0.3 })?.why).not.toMatch(/haze/)
    expect(skyFloor({ lineCover: clear, lineHigh: clear, lineMid: clear, aod: 0.32 })?.why).toMatch(/haze/)
    expect(skyFloor({ lineCover: clear, lineHigh: clear, lineMid: clear, aod: 0.32 })?.lo).toBe(1)
  })
  /* SIMPLE-8d-2g 2 (Jwilly, 23 Dec): hit inside the range, within one step one outside, else a miss; the log shows the range as it was kept. */
  it('the grade: a 1-2 call is a hit at 1 or 2, within one step at 3, a miss at 4; the log says the range', () => {
    expect(callGrade({ lo: 1, hi: 2 }, { lo: 2, hi: 2 })).toBe('hit')
    expect(callGrade({ lo: 1, hi: 2 }, { lo: 1, hi: 1 })).toBe('hit')
    expect(callGrade({ lo: 1, hi: 2 }, { lo: 3, hi: 3 })).toBe('near')
    expect(callGrade({ lo: 1, hi: 2 }, { lo: 4, hi: 4 })).toBe('miss')
    expect(callGrade({ lo: 1, hi: 1 }, { lo: 3, hi: 3 })).toBe('miss')
    expect(entryGraded({ rating: 'some', forecast: 'Flat · 1–2/5' })).toBe('called 1–2 · within one step')
    expect(entryGraded({ rating: 'little', forecast: 'Flat · 1–2/5' })).toBe('called 1–2 · called right')
    expect(entryGraded({ rating: 'good', forecast: 'Some color · 3/5' })).toBe('called 3 · within one step')
    expect(entryGraded({ rating: null, forecast: 'Flat · 1–2/5' })).toBeNull()
    expect(entryGraded({ rating: 'good', forecast: null })).toBeNull()
  })
  it('an airport clear report never takes the high cloud away', () => {
    const high = { lineCover: clear, lineHigh: [12, 0, 0, 0, 0, 0, 0, 0], lineMid: clear }
    expect(skyFloor(high, true)).toEqual(skyFloor(high, false))
    expect(skyFloor(high, true)?.lo).toBe(2)
  })
})
