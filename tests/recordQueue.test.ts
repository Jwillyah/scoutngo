import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { QUEUE_PATH } from '../scripts/record/common.ts'
import { enqueue, parseGrade, publish, publicGrade } from '../src/core/record/queue.ts'
import type { ManualGrade } from '../src/core/record/scores.ts'

/*
 * THE GRADE QUEUE (LEDGER-0, Addendum A): nothing goes public at grade time;
 * grade:publish moves entries 7 or more days old, sorted by the event's date.
 */
const g = (date: string, grade: ManualGrade['grade'] = 1): ManualGrade => ({ date, spot: 'lynnhaven', event: 'sunset', what: 'sky', grade, source: 'by eye' })

describe('npm run grade', () => {
  it('reads the batch example', () => {
    expect(parseGrade(['2026-12-23', 'lynnhaven', 'sunset', '1', 'clear, clean gradient'])).toEqual({ ...g('2026-12-23'), note: 'clear, clean gradient' })
    expect(parseGrade(['2026-12-23', '1st-st-jetty', 'sunrise', '1-2ft'])).toEqual({ date: '2026-12-23', spot: '1st-st-jetty', event: 'sunrise', what: 'surf', grade: [1, 2], source: 'by eye' })
    expect(parseGrade(['2026-12-21', 'lynnhaven', 'sunset', '2-2.5']).grade).toEqual([2, 2.5])
  })
  it('refuses a spot that is not a record spot, a grade off the scale, a long note', () => {
    expect(() => parseGrade(['2026-12-23', 'my-house', 'sunset', '1'])).toThrow(/spot/)
    expect(() => parseGrade(['2026-12-23', 'lynnhaven', 'sunset', '7'])).toThrow(/sky grade/)
    expect(() => parseGrade(['2026-12-23', 'lynnhaven', 'sunset', '1', 'x'.repeat(81)])).toThrow(/note/)
  })
  it('a second grade for the same event replaces the first', () => {
    expect(enqueue([g('2026-12-23', 1)], g('2026-12-23', 2))).toEqual([g('2026-12-23', 2)])
  })
})

describe('npm run grade:publish', () => {
  it('a grade made today is absent after publish; one 8 days old is present, sorted by date', () => {
    const r = publish([g('2026-12-23'), g('2026-12-15'), g('2026-12-14')], [], '2026-12-23')
    expect(r.published.map((x) => x.date)).toEqual(['2026-12-14', '2026-12-15'])
    expect(r.queue.map((x) => x.date)).toEqual(['2026-12-23'])
    expect(r.moved).toBe(2)
  })
  it('only the public fields go out', () => {
    const extra = { ...g('2026-12-10'), photo: 'x.jpg', gradedAt: '2026-12-10T22:01:00Z', onSite: true } as unknown as ManualGrade
    expect(Object.keys(publicGrade(extra))).toEqual(['date', 'spot', 'event', 'what', 'grade', 'source'])
  })
  it('the scripts, end to end: graded today, nothing in the public file; published 8 days on, there', () => {
    const dir = mkdtempSync(join(tmpdir(), 'record-queue-'))
    const env = { ...process.env, SCOUTNGO_GRADE_QUEUE: join(dir, 'queue.json'), SCOUTNGO_GRADE_MANUAL: join(dir, 'manual.json') }
    writeFileSync(env.SCOUTNGO_GRADE_MANUAL, '[]\n')
    const run = (args: string[], today: string) => spawnSync(process.execPath, args, { env: { ...env, SCOUTNGO_GRADE_TODAY: today }, encoding: 'utf8' })
    expect(run(['scripts/record/grade.ts', '2026-12-23', 'lynnhaven', 'sunset', '1', 'clear, clean gradient'], '2026-12-23').status).toBe(0)
    expect(run(['scripts/record/grade-publish.ts'], '2026-12-23').status).toBe(0)
    expect(JSON.parse(readFileSync(env.SCOUTNGO_GRADE_MANUAL, 'utf8'))).toEqual([])
    expect(run(['scripts/record/grade-publish.ts'], '2026-12-31').status).toBe(0)
    expect(JSON.parse(readFileSync(env.SCOUTNGO_GRADE_MANUAL, 'utf8'))).toEqual([{ ...g('2026-12-23'), note: 'clear, clean gradient' }])
    expect(JSON.parse(readFileSync(env.SCOUTNGO_GRADE_QUEUE, 'utf8'))).toEqual([])
  })
  it('the queue file is gitignored', () => {
    const r = spawnSync('git', ['check-ignore', '-q', QUEUE_PATH])
    expect(r.status).toBe(0)
  })
})
