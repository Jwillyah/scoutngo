/*
 * THE WEEKLY GRADES (LEDGER-0, Addendum A). By hand, once a week:
 *
 *   npm run grade:publish
 *   git add public/record/grades/manual.json && git commit -m "record: weekly grades"
 *
 * Moves the queue's entries 7 or more days old into
 * public/record/grades/manual.json, sorted by the event's date; newer ones
 * stay queued. Prints the commit message to use, which is that and nothing else.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { publish, PUBLISH_MESSAGE } from '../../src/core/record/queue.ts'
import type { ManualGrade } from '../../src/core/record/scores.ts'
import { localDay, MANUAL_PATH, QUEUE_PATH } from './common.ts'

const queuePath = process.env.SCOUTNGO_GRADE_QUEUE ?? QUEUE_PATH
const manualPath = process.env.SCOUTNGO_GRADE_MANUAL ?? MANUAL_PATH
const today = process.env.SCOUTNGO_GRADE_TODAY ?? localDay(Date.now())
const read = (p: string): ManualGrade[] => (existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as ManualGrade[]) : [])

const r = publish(read(queuePath), read(manualPath), today)
mkdirSync(dirname(manualPath), { recursive: true })
writeFileSync(manualPath, `${JSON.stringify(r.published, null, 1)}\n`)
writeFileSync(queuePath, `${JSON.stringify(r.queue, null, 1)}\n`)
console.log(`${r.moved} moved into ${manualPath}; ${r.queue.length} still queued. Commit message: "${PUBLISH_MESSAGE}"`)
