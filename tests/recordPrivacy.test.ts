import { execSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseDenylist, scanText } from '../src/core/record/privacy.ts'

/*
 * THE RECORD SAYS NOTHING ABOUT A PERSON (LEDGER-0, Addendum A): everything
 * in public/record/ and every commit message that touched it. The denylist
 * (docs/private/denylist.txt) is gitignored and filled in by the owner; its
 * check is skipped when the file is missing.
 */
const DIR = 'public/record'
const walk = (d: string): string[] => (existsSync(d) ? readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)])) : [])
const files = walk(DIR)
const texts = files.map((f) => ({ f, t: readFileSync(f, 'utf8') }))
const messages = (() => {
  try {
    return execSync(`git log --format=%B -- ${DIR}`, { encoding: 'utf8' })
  } catch {
    return ''
  }
})()
const DENY = 'docs/private/denylist.txt'

describe('the scan', () => {
  it('finds an email, a coordinate finer than 2 decimals and a time-of-grading field', () => {
    /* Addresses are built from parts: no test spells one out. */
    const at = (user: string, host: string) => [user, host].join('@')
    expect(scanText(`mail ${at('tester', 'scoutngo.local')}`).map((x) => x.what)).toEqual(['email'])
    /* Only GitHub's noreply addresses and the Co-Authored-By sender pass; every other noreply or example address fails. */
    for (const other of [at('noreply', 'example.com'), at('no-reply', 'scoutngo.local'), at('noreply', 'anthropic.com.evil.test'), at('tester', 'example.org')]) expect(scanText(other).map((x) => x.what), other).toEqual(['email'])
    const noreply = at('noreply', 'anthropic.com')
    const bot = at('41898282+github-actions[bot]', 'users.noreply.github.com')
    expect(scanText(at('12345+someone', 'users.noreply.github.com'))).toEqual([])
    expect(scanText(`Co-Authored-By: Claude <${noreply}>, ${bot}`)).toEqual([])
    expect(scanText('{"lat": 36.9076, "lon": -76.09}').map((x) => x.text)).toEqual(['36.9076'])
    expect(scanText('{"gradedAt": "2026-12-23"}').map((x) => x.what)).toEqual(['grading time'])
    expect(scanText('{"lat": 36.91, "ft": 1.98, "at": "2026-12-23T21:52Z"}')).toEqual([])
  })
  it('finds a denylist word, whole words only, and never echoes it', () => {
    const list = parseDenylist('# names\nZed\n\n')
    expect(list).toEqual(['Zed'])
    expect(scanText('a note by zed', list)).toEqual([{ what: 'denylist', text: 'a denylist word at 10' }])
    expect(scanText('zedonk', list)).toEqual([])
  })
})

describe('public/record/', () => {
  it('holds a LICENSE (CC BY 4.0) and no photos', () => {
    expect(readFileSync(join(DIR, 'LICENSE'), 'utf8')).toMatch(/CC BY 4\.0/)
    expect(files.filter((f) => /\.(jpe?g|png|heic|webp|gif|tiff?)$/i.test(f))).toEqual([])
  })
  it('no email, no coordinate finer than 2 decimals, no time-of-grading field, in the files or the commit messages', () => {
    const found = [...texts.flatMap(({ f, t }) => scanText(t).map((x) => `${f}: ${x.what} ${x.text}`)), ...scanText(messages).map((x) => `commit message: ${x.what} ${x.text}`)]
    expect(found).toEqual([])
  })
  it.skipIf(!existsSync(DENY))('no word from the owner\'s denylist', () => {
    const list = parseDenylist(readFileSync(DENY, 'utf8'))
    const found = [...texts.flatMap(({ f, t }) => scanText(t, list).filter((x) => x.what === 'denylist').map(() => f)), ...scanText(messages, list).filter((x) => x.what === 'denylist').map(() => 'a commit message')]
    expect(found).toEqual([])
  })
})
