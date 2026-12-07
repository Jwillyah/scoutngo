import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/*
 * NEVER ANY ADS, UPSELLS OR "UNLOCK" PROMPTS (Batch SIMPLE-6, H1.4; the
 * friend liked The Weather Channel's one scroll and hated its ads).
 *
 * The words the user can read are the app's string literals and JSX text
 * (src/, comments and tests left out; the built page carries nothing else of
 * ours). None may say upgrade, unlock, premium, or "ad"/"ads".
 *
 * HOW "AD" IS BOUNDED. /\bads?\b/i: "ad" or "ads" as a whole word, with a
 * non-letter-or-digit on both sides (\b is a word/non-word edge, and "_" is
 * a word character, so a class name like "x__ad" is not copy and is not
 * caught either). "add", "road", "head", "loaded", "adjust", "shadow" are
 * one word with more letters round the "ad", so \b never stands next to it;
 * "ad-free", "No ads", "(ad)" are caught. The other three are bounded at the
 * front only (\bupgrade, \bunlock, \bpremium), so "Upgrades", "unlocked" and
 * "premiums" are caught too.
 */
export const UPSELL = /\b(?:upgrade|unlock|premium)|\bads?\b/i

/** The quoted strings and JSX text of a source file, its comments gone. */
export function copyOf(src: string): string[] {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')
  const out: string[] = []
  for (const m of code.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) out.push(m[1] ?? m[2] ?? m[3] ?? '')
  /* JSX text: between a tag's > and the next <, with no code braces. */
  for (const m of code.matchAll(/>([^<>{}=;()]*[A-Za-z][^<>{}=;()]*)</g)) out.push(m[1])
  return out.map((s) => s.trim()).filter((s) => s !== '')
}

/*
 * Two readings that are not a sell, said once each and kept here by name:
 * - "No ads" / "no ads": the promise itself (About, Credits). Taken out
 *   before the check, so "ads" anywhere else still fails.
 * - "Upgraded" in src/core/callChange.ts: a sky call that went up ("Upgraded
 *   to Likely at 4:10 PM"), the forecast's word, not ours to the user's
 *   wallet. Only that file, only that word.
 */
const PROMISE = /\bno ads\b/gi
const ALLOWED: { file: string; word: RegExp }[] = [{ file: join('src', 'core', 'callChange.ts'), word: /\bUpgraded\b/g }]
function upsell(file: string, s: string): boolean {
  let t = s.replace(PROMISE, '')
  for (const a of ALLOWED) if (a.file === file) t = t.replace(a.word, '')
  return UPSELL.test(t)
}

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    /* src/data: encoded shapes and tables, no words for anyone to read. */
    if (statSync(p).isDirectory()) return p === join('src', 'data') ? [] : files(p)
    return /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : []
  })
}

describe('no ads, no upsells, no "unlock" (H1.4)', () => {
  it('the check can fail: it catches the words, and only as words', () => {
    for (const bad of ['Upgrade to Pro', 'Unlock 10-day forecasts', 'Go premium', 'Remove ads', 'ad-free', 'An ad', 'Sponsored (Ad)']) expect(UPSELL.test(bad), bad).toBe(true)
    for (const ok of ['Add a spot', 'road', 'head out', 'loaded', 'Adjust', 'shadow', 'Made here', 'radar', 'gradient', 'hourly ADU', 'x__ad']) expect(UPSELL.test(ok), ok).toBe(false)
    expect(upsell('src/core/aboutWords.ts', 'No ads, no tracking.')).toBe(false)
    expect(upsell('src/core/aboutWords.ts', 'No ads. Remove ads for $2')).toBe(true)
    expect(upsell('src/core/other.ts', 'Upgraded to Likely')).toBe(true)
    expect(copyOf(`const a = 'Unlock it' // 'ad'\n/* Go premium */ <p>No ads here</p>`)).toEqual(['Unlock it', 'No ads here'])
  })

  it('no string or JSX text in src/ says it', () => {
    const all = files('src')
    expect(all.length).toBeGreaterThan(200)
    const hits = all.flatMap((f) => copyOf(readFileSync(f, 'utf8')).filter((s) => upsell(f, s)).map((s) => `${f}: ${s}`))
    expect(hits).toEqual([])
  })

  it('nor the page itself', () => {
    const html = readFileSync('index.html', 'utf8').replace(/<!--[\s\S]*?-->/g, '')
    const text = html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ')
    expect(text).not.toMatch(UPSELL)
  })
})
