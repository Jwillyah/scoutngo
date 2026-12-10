import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/*
 * ONE NAME EACH (Batch QA, Section 2; docs/words.md). Every string literal
 * and JSX text in the components and the code that words things, checked for
 * the banned variants. Comments are skipped: they may say what a thing used
 * to be called.
 */
const BANNED: [RegExp, string][] = [
  [/\bSky fire\b/, 'Sky color'],
  [/\bSunset color\b/, 'Sky color'],
  [/\bFire (likely|possible|unlikely)\b/, 'Color likely / possible / unlikely'],
  [/\bTmrw\b|\bTom\.\s/, 'Tomorrow'],
  [/\d\s?(Am|Pm|a\.m\.|p\.m\.)\b/, 'AM / PM'],
  [/\bdid not load\b|\bfailed to load\b/i, "didn't load"],
  [/\bkts\b/, 'kt'],
  [/\bPre-flight\b/, 'Preflight'],
  /* SIMPLE-8, 3.4: no shorthand. "g6" is "gusts 6"; a METAR's cloud code is its word; "avg" is said. */
  [/\b[gG]\d+\b/, 'gusts 6'],
  [/\b(?:FEW|SCT|BKN|OVC)\d{3}\b/, 'few / scattered / broken / overcast at 2,500 ft'],
  [/\bavg\b/i, 'average, or the value with its word ("40% cloud")'],
]
/*
 * NO EXCEPTIONS LEFT. The Sky page's "Tmrw PM" pill (Batch SIMPLE-2, Section 4) went with Batch SIMPLE-3,
 * Section 3.1: the pills are fixed (Now · Sunrise · Sunset · Night) and the day is said in full in the
 * eyebrow ("Tomorrow PM"). A new exception goes here, by file and exact string, with its reason.
 */
const ALLOWED: [string, string][] = []
const allowed = (f: string, s: string) => ALLOWED.some(([file, str]) => f === file && s === str)
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) && !/\.test\./.test(e.name) ? [join(dir, e.name)] : []))
/* Strings only: '…', "…", `…` and JSX text between > and <, with comments taken out first. */
const strings = (src: string): string[] => {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  return [...code.matchAll(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`|>([^<>{}\n]+)</g)].map((m) => m[1] ?? m[0])
}

/*
 * SIMPLE-8, 3.4: a template that writes a letter and a number together, "g${gust}" or
 * "G${scale}" (8 Dec: the map's "5 kt SSW · g6", the Drone page's "storm G2").
 * The strings above miss it when one template sits inside another, so the code
 * itself is read for a lone g or G before a ${ after a space or a "·"; a
 * React key ("g${b.x}", at a string's start) is not text.
 */
const SHORTHAND_TEMPLATE = /[\s·(][gG]\$\{/
const code = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

describe('the word list', () => {
  for (const dir of ['src/components', 'src/core', 'src/lib']) {
    it(`${dir}: no banned variant in what the app shows`, () => {
      const hits: string[] = []
      for (const f of files(dir)) for (const s of strings(readFileSync(f, 'utf8'))) for (const [re, say] of BANNED) if (re.test(s) && !allowed(f, s)) hits.push(`${f}: ${s.slice(0, 70)} (say "${say}")`)
      expect(hits).toEqual([])
    })
    it(`${dir}: no "g\${…}" shorthand written by a template`, () => {
      const hits = files(dir).flatMap((f) => code(readFileSync(f, 'utf8')).split('\n').filter((l) => SHORTHAND_TEMPLATE.test(l)).map((l) => `${f}: ${l.trim().slice(0, 90)}`))
      expect(hits).toEqual([])
    })
  }
  it('the scan sees the 8 Dec shorthand', () => {
    expect(BANNED.some(([re]) => re.test('5 kt SSW · g6'))).toBe(true)
    expect(BANNED.some(([re]) => re.test('KNTU BKN120: a deck at 12k'))).toBe(true)
    expect(BANNED.some(([re]) => re.test('avg 40%'))).toBe(true)
    expect(SHORTHAND_TEMPLATE.test("? '' : ` · g${round(gust)}`}`")).toBe(true)
    expect(SHORTHAND_TEMPLATE.test('return `storm G${n}`')).toBe(true)
    expect(SHORTHAND_TEMPLATE.test('<rect key={`g${b.x}`} />')).toBe(false)
    expect(BANNED.some(([re]) => re.test('5 kt SSW · gusts 9'))).toBe(false)
  })
})
