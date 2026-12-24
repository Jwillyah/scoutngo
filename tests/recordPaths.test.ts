import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/*
 * THE PATH CHECK (LEDGER-0, 1): scripts/record/check-paths.sh, the step in
 * .github/workflows/record.yml before the commit, passes a run that changed
 * only public/record/ and fails one that touched anything else, staged or not.
 */
const SCRIPT = resolve('scripts/record/check-paths.sh')

function repo(): { dir: string; git: (...a: string[]) => void; check: () => { status: number | null; out: string } } {
  const dir = mkdtempSync(join(tmpdir(), 'record-paths-'))
  const git = (...a: string[]) => {
    const r = spawnSync('git', ['-c', 'user.name=t', '-c', `user.email=${['t', 'scoutngo.local'].join('@')}`, '-c', 'commit.gpgsign=false', ...a], { cwd: dir, encoding: 'utf8' })
    if (r.status !== 0) throw new Error(r.stderr)
  }
  git('init', '-q')
  writeFileSync(join(dir, 'README.md'), 'x\n')
  mkdirSync(join(dir, 'public/record/calls'), { recursive: true })
  writeFileSync(join(dir, 'public/record/LICENSE'), 'CC BY 4.0\n')
  git('add', '-A')
  git('commit', '-q', '--no-verify', '-m', 'base')
  copyFileSync(SCRIPT, join(dir, 'check.sh'))
  const check = () => {
    const r = spawnSync('sh', [join(dir, 'check.sh')], { cwd: dir, encoding: 'utf8' })
    return { status: r.status, out: r.stdout + r.stderr }
  }
  return { dir, git, check }
}

describe('the record path check', () => {
  it('passes a run that wrote only under public/record/', () => {
    const { dir, git, check } = repo()
    writeFileSync(join(dir, 'public/record/calls/x.json'), '{}\n')
    git('add', 'public/record')
    /* check.sh itself sits untracked in this scratch repo: ignored for the test. */
    writeFileSync(join(dir, '.git/info/exclude'), 'check.sh\n')
    expect(check()).toMatchObject({ status: 0 })
  })
  it('fails a run that touched a file outside, staged, unstaged or new, and names it', () => {
    for (const touch of ['staged', 'unstaged', 'new'] as const) {
      const { dir, git, check } = repo()
      writeFileSync(join(dir, '.git/info/exclude'), 'check.sh\n')
      writeFileSync(join(dir, 'public/record/calls/x.json'), '{}\n')
      if (touch === 'new') writeFileSync(join(dir, 'src.ts'), 'x\n')
      else writeFileSync(join(dir, 'README.md'), 'changed\n')
      if (touch === 'staged') git('add', '-A')
      const r = check()
      expect(r.status, touch).toBe(1)
      expect(r.out, touch).toMatch(touch === 'new' ? /src\.ts/ : /README\.md/)
    }
  })
})
