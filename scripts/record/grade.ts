/*
 * A BY-EYE GRADE, QUEUED (LEDGER-0, 3 and Addendum A):
 *
 *   npm run grade -- 2026-12-23 lynnhaven sunset 1 "clear, clean gradient"
 *   npm run grade -- 2026-12-23 1st-st-jetty sunrise 1-2ft "knee to thigh"
 *
 * Appends to docs/private/grade-queue.json (gitignored). Nothing goes public
 * at grade time: `npm run grade:publish` moves it once it is 7 days old.
 * Nothing about when it was graded is kept.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { enqueue, parseGrade } from '../../src/core/record/queue.ts'
import { QUEUE_PATH } from './common.ts'
import type { ManualGrade } from '../../src/core/record/scores.ts'

const path = process.env.SCOUTNGO_GRADE_QUEUE ?? QUEUE_PATH
try {
  const g = parseGrade(process.argv.slice(2))
  const queue = existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as ManualGrade[]) : []
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, `${JSON.stringify(enqueue(queue, g), null, 1)}\n`)
  console.log(`queued in ${path}: ${g.date} ${g.spot} ${g.event} ${JSON.stringify(g.grade)} (public after 7 days, by grade:publish)`)
} catch (e) {
  console.error(`not queued: ${(e as Error).message}`)
  process.exit(1)
}
