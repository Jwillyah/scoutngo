import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { findPrivate, parseDenylist } from '../scripts/gate/private-text.mjs'

/*
 * The commit check for private text (scripts/gate/private-text.mjs). The
 * scratch paths here are built from pieces so this file is not itself one.
 */
const SCRATCH = '/private/tmp/' + 'claude-501/-Users-someone-Projects-x/0000/scratchpad/shot.png'
const diff = (file: string, ...added: string[]) => [`diff --git a/${file} b/${file}`, `--- a/${file}`, `+++ b/${file}`, `@@ -1,0 +7,${added.length} @@`, ...added.map((a) => `+${a}`)].join('\n')

describe('private text in a commit', () => {
  it('refuses a scratch path on an added line, with its file and line', () => {
    expect(findPrivate(diff('measurements/x.md', 'ok', `screenshots: ${SCRATCH}`))).toEqual([{ file: 'measurements/x.md', line: 8, kind: 'scratch path' }])
    expect(findPrivate(diff('a.md', '/tmp/' + 'claude-12/foo'))).toHaveLength(1)
  })

  it('passes <scratchpad>, a path the pattern only names, and removed lines', () => {
    expect(findPrivate(diff('a.md', 'screenshots: <scratchpad>/shot.png', 'paths like /private/tmp/claude-<n>/ are refused'))).toEqual([])
    expect(findPrivate(['--- a/a.md', '+++ b/a.md', '@@ -3 +3,0 @@', `-${SCRATCH}`].join('\n'))).toEqual([])
  })

  it('refuses a denylisted word, whole-word and any case, and never names it', () => {
    const words = parseDenylist('# private\nElmwood\n\n  Rd 12  # a phrase\n')
    expect(words).toEqual(['Elmwood', 'Rd 12'])
    const hits = findPrivate(diff('docs/b.md', 'down ELMWOOD lane', 'elmwoods is another word', 'at rd 12 today'), words)
    expect(hits).toEqual([
      { file: 'docs/b.md', line: 7, kind: 'a word from the denylist' },
      { file: 'docs/b.md', line: 9, kind: 'a word from the denylist' },
    ])
    expect(JSON.stringify(hits)).not.toMatch(/elmwood/i)
  })

  it('checks a new file’s path too', () => {
    expect(findPrivate(diff('docs/elmwood-notes.md', 'fine'), ['Elmwood'])).toEqual([{ file: 'docs/elmwood-notes.md', line: 0, kind: 'a word from the denylist' }])
  })

  it('runs on every commit: the hook calls it before the docs fast path', () => {
    const hook = readFileSync('.githooks/pre-commit', 'utf8')
    const at = hook.indexOf('node scripts/gate/private-text.mjs')
    expect(at).toBeGreaterThan(-1)
    expect(at).toBeLessThan(hook.indexOf('docs-check.mjs --is-docs-only'))
  })

  it('no tracked file carries a scratch path', async () => {
    const { execFileSync } = await import('node:child_process')
    /* git grep exits 1 when nothing matches. */
    let out = ''
    try {
      out = execFileSync('git', ['grep', '-l', '-E', '/tmp/claude-[0-9]+', '--', '.'], { encoding: 'utf8' }).trim()
    } catch (e) {
      if ((e as { status?: number }).status !== 1) throw e
    }
    expect(out).toBe('')
  })
})
