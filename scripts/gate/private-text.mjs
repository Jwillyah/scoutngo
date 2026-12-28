#!/usr/bin/env node
/*
 * NOTHING PRIVATE GOES INTO A COMMIT (28 Dec, after the repo audit:
 * docs/batches/safety-decisions.md). Two kinds of text, refused in what a
 * commit adds (its staged lines and its paths), on every commit, docs-only
 * ones included:
 *
 *   - a Claude scratch path, /private/tmp/claude-<n>/… or /tmp/claude-<n>/…: it
 *     spells the machine's user name. Write <scratchpad> instead.
 *   - any word in docs/private/denylist.txt (gitignored, one word or phrase a
 *     line, # for a comment; matched whole-word, any case). With no list on
 *     this machine the scratch-path check runs alone and says so.
 *
 * A hit prints its file and line, and for a denylisted word only "a word from
 * the denylist": the word itself is the private thing, and the log is text too.
 *
 *   node scripts/gate/private-text.mjs            the staged diff (the hook)
 */
import { existsSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

export const SCRATCH_PATH = /(?:\/private)?\/tmp\/claude-\d+/
export const DENYLIST = 'docs/private/denylist.txt'

/** The denylist's words: one a line, blank lines and # comments skipped. */
export function parseDenylist(text) {
  return text
    .split('\n')
    .map((l) => l.replace(/#.*$/, '').trim())
    .filter((l) => l !== '')
}

const escape = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * The hits in a unified diff (git diff --cached -U0): each added line and each
 * new path, checked for a scratch path and for every denylisted word.
 */
export function findPrivate(diff, words = []) {
  const deny = words.map((w) => ({ re: new RegExp(`(?<![\\p{L}\\p{N}])${escape(w)}(?![\\p{L}\\p{N}])`, 'iu') }))
  const hits = []
  let file = null
  let line = 0
  const check = (text, where) => {
    if (SCRATCH_PATH.test(text)) hits.push({ ...where, kind: 'scratch path' })
    if (deny.some((d) => d.re.test(text))) hits.push({ ...where, kind: 'a word from the denylist' })
  }
  for (const l of diff.split('\n')) {
    if (l.startsWith('+++ ')) {
      file = l.slice(4).replace(/^b\//, '')
      if (file !== '/dev/null') check(file, { file, line: 0 })
      continue
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(l)
    if (hunk) {
      line = Number(hunk[1])
      continue
    }
    if (file === null || l.startsWith('---')) continue
    if (l.startsWith('+')) {
      check(l.slice(1), { file, line })
      line += 1
    }
  }
  return hits
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const diff = execFileSync('git', ['diff', '--cached', '-U0', '--no-color', '--no-ext-diff', '--text'], { encoding: 'utf8', maxBuffer: 1 << 28 })
  const words = existsSync(DENYLIST) ? parseDenylist(readFileSync(DENYLIST, 'utf8')) : null
  const hits = findPrivate(diff, words ?? [])
  for (const h of hits) console.log(`  PRIVATE: ${h.file}${h.line > 0 ? `:${h.line}` : ' (its path)'}: ${h.kind}${h.kind === 'scratch path' ? ' (write <scratchpad>)' : ''}`)
  const list = words === null ? `no ${DENYLIST} on this machine, so scratch paths only` : `${words.length} denylisted word(s)`
  console.log(`=== PRIVATE TEXT PROBLEMS: ${hits.length} (${list}) ===`)
  process.exit(hits.length === 0 ? 0 : 1)
}
