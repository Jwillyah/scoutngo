/*
 * NO FROZEN LEAD CHANGES (LEDGER-0, 1). Run by .github/workflows/record.yml
 * before it commits: every call file in HEAD is compared with the working
 * copy, and the run fails if a lead that was there is gone or different
 * (src/core/record/calls.ts leadsChanged).
 */
import { execSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { leadsChanged, type CallFile } from '../../src/core/record/calls.ts'

const files = execSync('git ls-tree -r --name-only HEAD -- public/record/calls', { encoding: 'utf8' }).split('\n').filter((f) => f.endsWith('.json'))
const bad: string[] = []
for (const f of files) {
  const before = JSON.parse(execSync(`git show HEAD:${f}`, { encoding: 'utf8' })) as CallFile
  const after = existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as CallFile) : null
  bad.push(...leadsChanged(before, after))
}
if (bad.length > 0) {
  console.error(`record: a frozen lead changed:\n  ${bad.join('\n  ')}`)
  process.exit(1)
}
console.log(`record: ${files.length} call files, every frozen lead kept`)
