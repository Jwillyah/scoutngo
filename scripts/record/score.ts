/*
 * THE SCORES (LEDGER-0, 4). Run each night by .github/workflows/record.yml
 * after the truth; by hand:
 *
 *   node scripts/record/score.ts public/record [YYYY-MM-DD]
 *
 * Reads every call and truth file, the published by-eye grades
 * (grades/manual.json) and the backfill that is public on that date
 * (scripts/record/backfill.ts), and writes scores.json and scores.csv
 * through src/core/record/scores.ts. No network.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { backfillPublic } from './backfill.ts'
import type { CallFile } from '../../src/core/record/calls.ts'
import { backfillRows, rowsCsv, rowsOf, scores, type ManualGrade, type Row, type TruthFile } from '../../src/core/record/scores.ts'
import { localDay } from './common.ts'

const [outDir = 'public/record', dateArg] = process.argv.slice(2)
const today = dateArg ?? localDay(Date.now())
const read = <T>(p: string): T | null => (existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as T) : null)

const manual = read<ManualGrade[]>(join(outDir, 'grades', 'manual.json')) ?? []
const rows: Row[] = []
const callsDir = join(outDir, 'calls')
for (const d of existsSync(callsDir) ? readdirSync(callsDir).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).sort() : []) {
  if (d > today) continue
  for (const f of readdirSync(join(callsDir, d)).filter((x) => x.endsWith('.json')).sort()) {
    const call = read<CallFile>(join(callsDir, d, f))
    if (call === null) continue
    rows.push(...rowsOf(call, read<TruthFile>(join(outDir, 'truth', d, f)), manual))
  }
}
const back = backfillRows(backfillPublic(today))
const all = [...rows, ...back]
const s = scores(all, today)
writeFileSync(join(outDir, 'scores.json'), `${JSON.stringify({ ...s, rows: all }, null, 1)}\n`)
writeFileSync(join(outDir, 'scores.csv'), rowsCsv(all))
console.log(`scores for ${today}: ${rows.length} frozen rows, ${back.length} backfilled rows`)
