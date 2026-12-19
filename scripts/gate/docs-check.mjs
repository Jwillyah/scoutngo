#!/usr/bin/env node
/**
 * THE DOCS FAST PATH (SIMPLE-8d-1b section 0).
 *
 * WHY THIS EXISTS. On 19 Dec a docs-only commit (a batch file and three design
 * notes) was refused three times by the gesture audit, a timing check that
 * fails when the machine is busy. Nothing in a markdown file can reach the
 * app: the build never imports docs/ or measurements/. The full gate was
 * measuring the CPU, not the commit.
 *
 * So when every staged path is under docs/ or measurements/, or is a .md
 * file, the pre-commit hook runs only the text checks here (plus the
 * measurement audit, which reads exactly these files). Any other path in the
 * commit runs the full gate, unchanged.
 *
 * What it checks, in the STAGED blobs (`git show :path`), not the disk, since
 * the disk is not what gets committed (docs/failure-modes.md, shape C):
 *   - markdown lint: every ``` fence is closed; no merge-conflict markers;
 *   - links: a relative link in a .md file names a file that is in the commit
 *     (tracked or staged), anchors and web links aside;
 *   - no secrets: private keys, cloud and chat tokens, an email address other
 *     than a noreply one, a home-directory path.
 *
 * usage: node scripts/gate/docs-check.mjs            (staged files; exit 1 on a problem)
 *        node scripts/gate/docs-check.mjs --is-docs-only   (exit 0 if the fast path applies)
 */
import { execFileSync } from 'node:child_process'
import path from 'node:path'

/** A path the fast path may cover: under docs/ or measurements/, or any .md. */
export function isDocsPath(p) {
  return /^(docs|measurements)\//.test(p) || /\.md$/i.test(p)
}

/** True when there is something staged and all of it is docs. */
export function isDocsOnly(paths) {
  return paths.length > 0 && paths.every(isDocsPath)
}

const SECRET_PATTERNS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'an AWS access key'],
  [/\bgh[pousr]_[A-Za-z0-9]{36,}\b/, 'a GitHub token'],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}\b/, 'a GitHub token'],
  [/\bsk-(?:ant-)?[A-Za-z0-9_-]{20,}\b/, 'an API secret key'],
  [/\bxox[abprs]-[A-Za-z0-9-]{10,}\b/, 'a Slack token'],
  [/\bAIza[0-9A-Za-z_-]{35}\b/, 'a Google API key'],
  [/(?:\/Users|\/home)\/[a-z][a-z0-9._-]*\//, 'a home-directory path'],
]

/** Emails that name nobody. */
const EMAIL_OK = /^(?:noreply|no-reply)@|@(?:example\.(?:com|org|net)|users\.noreply\.github\.com)$/i

/** Each secret-looking thing in a text, as "line N: what". */
export function findSecrets(text) {
  const found = []
  text.split('\n').forEach((line, i) => {
    for (const [re, what] of SECRET_PATTERNS) if (re.test(line)) found.push(`line ${i + 1}: ${what}`)
    for (const m of line.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g)) {
      if (!EMAIL_OK.test(m[0])) found.push(`line ${i + 1}: an email address`)
    }
  })
  return found
}

/** Markdown lint and relative links for one .md file. `exists(p)` answers for repo paths. */
export function checkMarkdown(file, text, exists) {
  const problems = []
  const lines = text.split('\n')
  let fence = null
  lines.forEach((line, i) => {
    const f = line.match(/^\s*(`{3,}|~{3,})/)
    if (f) {
      if (fence === null) fence = { mark: f[1][0], line: i + 1 }
      else if (f[1][0] === fence.mark) fence = null
    }
    if (/^(<{7}|>{7}|={7})(\s|$)/.test(line)) problems.push(`${file}:${i + 1}: merge-conflict marker`)
  })
  if (fence) problems.push(`${file}:${fence.line}: code fence never closed`)

  // Links outside code: strip fenced blocks and inline code first.
  const prose = text.replace(/^\s*(```|~~~)[\s\S]*?^\s*\1.*$/gm, '').replace(/`[^`\n]*`/g, '')
  for (const m of prose.matchAll(/!?\[[^\]\n]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const target = m[1]
    if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#') || target.startsWith('<')) continue
    const bare = decodeURIComponent(target.split('#')[0].split('?')[0])
    if (!bare) continue
    const resolved = path.posix.normalize(
      bare.startsWith('/') ? bare.slice(1) : path.posix.join(path.posix.dirname(file), bare),
    )
    if (!exists(resolved)) problems.push(`${file}: link to ${target} names a file not in the commit`)
  }
  return problems
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
}

function main() {
  const staged = git(['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z']).split('\0').filter(Boolean)
  const all = git(['diff', '--cached', '--name-only', '-z']).split('\0').filter(Boolean)
  if (process.argv.includes('--is-docs-only')) process.exit(isDocsOnly(all) ? 0 : 1)

  // What the commit will hold: the index (tracked plus staged), directories included.
  const inIndex = new Set(git(['ls-files', '-z']).split('\0').filter(Boolean))
  const dirs = new Set()
  for (const p of inIndex) for (let d = path.posix.dirname(p); d !== '.'; d = path.posix.dirname(d)) dirs.add(d)
  const exists = (p) => inIndex.has(p) || dirs.has(p.replace(/\/$/, ''))

  const problems = []
  let checked = 0
  for (const file of staged) {
    const buf = execFileSync('git', ['show', `:${file}`], { maxBuffer: 64 * 1024 * 1024 })
    if (buf.includes(0)) continue // binary (an image): nothing to read
    const text = buf.toString('utf8')
    checked++
    for (const s of findSecrets(text)) problems.push(`${file} ${s}`)
    if (/\.md$/i.test(file)) problems.push(...checkMarkdown(file, text, exists))
  }
  for (const p of problems) console.log(`PROBLEM ${p}`)
  console.log(`=== docs check: ${checked} text file(s), ${problems.length} problem(s) ===`)
  process.exit(problems.length ? 1 : 0)
}

if (import.meta.url === `file://${process.argv[1]}`) main()
