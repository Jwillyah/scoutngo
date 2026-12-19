import { describe, expect, it } from 'vitest'
import { checkMarkdown, findSecrets, isDocsOnly } from '../scripts/gate/docs-check.mjs'

/* The docs fast path (SIMPLE-8d-1b section 0): which commits skip the app
 * gate, and what the text checks still refuse. */

describe('docs fast path: which commits it covers', () => {
  it('covers docs/, measurements/ and any .md file', () => {
    expect(isDocsOnly(['docs/batches/batch-simple8d1b.md', 'docs/design/privacy-location.md'])).toBe(true)
    expect(isDocsOnly(['measurements/2026-12-12-big-swell.md', 'CLAUDE.md', 'docs/mockups/map3r.png'])).toBe(true)
  })

  it('one code file anywhere sends the whole commit through the full gate', () => {
    expect(isDocsOnly(['docs/gate.md', 'src/core/surfHandoff.ts'])).toBe(false)
    expect(isDocsOnly(['docs/gate.md', '.githooks/pre-commit'])).toBe(false)
    expect(isDocsOnly(['docs/gate.md', 'scripts/gate/docs-check.mjs'])).toBe(false)
    expect(isDocsOnly(['public/skill/model.json'])).toBe(false)
  })

  it('an empty commit is not a docs commit', () => {
    expect(isDocsOnly([])).toBe(false)
  })
})

describe('docs fast path: markdown and links', () => {
  const exists = (p: string) => ['docs/gate.md', 'docs/design/surf-transform.md', 'docs'].includes(p)

  it('passes closed fences and links that resolve', () => {
    const text = '# T\n\nSee [the gate](../gate.md#how) and [web](https://example.com).\n\n```\n[x](nowhere.md)\n```\n'
    expect(checkMarkdown('docs/design/x.md', text, exists)).toEqual([])
  })

  it('refuses an unclosed fence, a conflict marker and a dead link', () => {
    const text = '# T\n\n[gone](missing.md)\n<<<<<<< HEAD\n```ts\nconst a = 1\n'
    const problems = checkMarkdown('docs/design/x.md', text, exists)
    expect(problems.some((p: string) => p.includes('missing.md'))).toBe(true)
    expect(problems.some((p: string) => p.includes('conflict'))).toBe(true)
    expect(problems.some((p: string) => p.includes('never closed'))).toBe(true)
  })
})

describe('docs fast path: no secrets', () => {
  it('finds keys, tokens, a home path and a personal email', () => {
    const home = ['', 'Users', 'someone', 'Projects', ''].join('/')
    const text = [
      '-----BEGIN RSA PRIVATE KEY-----',
      'token ghp_' + 'a'.repeat(36),
      `ran from ${home}scoutngo`,
      'mail ' + ['someone', 'mail.test'].join('@') + '.com',
    ].join('\n')
    expect(findSecrets(text)).toHaveLength(4)
  })

  it('lets a noreply address and plain prose through', () => {
    const noreply = ['noreply', 'anthropic.com'].join('@')
    expect(findSecrets(`Co-Authored-By: Claude <${noreply}>\nThe home tile reads 2–3 ft.`)).toEqual([])
  })
})
