import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LEADS_WITH_STATION_ID } from '../src/core/stationNames.ts'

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
/*
 * SIMPLE-8, 3.4 leftovers (10 Dec): a station is said by its name, "Oceana airport", "Cape Henry buoy".
 * A line led by an airport's id ("KNTU sees …", "KORF 3:36 PM") or a buoy's bare number ("44099 · 2.3 ft")
 * fails, written as a string or by a template: a METAR's station (`.sky.station`, `.station.station`) or a
 * report's id put straight into the words (src/core/stationNames.ts airportName / skyStation say it by name).
 */
const STATION_ID_TEMPLATE = /\$\{[\w?.!]*\b(?:sky|station)\??\.station\}|`\$\{[\w?.!]*\b(?:s|vicinity|report)\.(?:id|station)\}|\[r\.b\.buoy\.id,/
const code = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

describe('the word list', () => {
  for (const dir of ['src/components', 'src/core', 'src/lib']) {
    it(`${dir}: no banned variant in what the app shows`, () => {
      const hits: string[] = []
      for (const f of files(dir)) for (const s of strings(readFileSync(f, 'utf8'))) for (const [re, say] of BANNED) if (re.test(s) && !allowed(f, s)) hits.push(`${f}: ${s.slice(0, 70)} (say "${say}")`)
      expect(hits).toEqual([])
    })
    it(`${dir}: no line led by a station's bare id`, () => {
      const said = files(dir).flatMap((f) => strings(readFileSync(f, 'utf8')).filter((s) => LEADS_WITH_STATION_ID.test(s.replace(/^[`'"]/, ''))).map((s) => `${f}: ${s.slice(0, 70)}`))
      const built = files(dir).flatMap((f) => code(readFileSync(f, 'utf8')).split('\n').filter((l) => STATION_ID_TEMPLATE.test(l)).map((l) => `${f}: ${l.trim().slice(0, 110)}`))
      expect([...said, ...built]).toEqual([])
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
  it('the scan sees a line led by a station id (10 Dec: "KORF sees …", "44099 · 2.3 ft · 8 s")', () => {
    for (const s of ['KORF sees broken low cloud now', 'KNTU · 19 min', 'PHNL clear below', '44099 · 2.3 ft · 8 s']) expect(LEADS_WITH_STATION_ID.test(s)).toBe(true)
    for (const s of ['Oceana airport · 19 min', 'Cape Henry buoy · 2.3 ft · 8 s', 'Kite 12 kt', 'Peak gust 41 kt · Norfolk airport 3:36 PM', 'POST', '44099', '12000 ft']) expect(LEADS_WITH_STATION_ID.test(s)).toBe(false)
    expect(STATION_ID_TEMPLATE.test("line: `${station.sky.station} sees ${amount} cloud now`")).toBe(true)
    expect(STATION_ID_TEMPLATE.test("{ big: 'Clear', line: `below 12,000 ft, at ${sky.station}` }")).toBe(true)
    expect(STATION_ID_TEMPLATE.test("line: `${report.station}'s report is 40 min old`")).toBe(true)
    expect(STATION_ID_TEMPLATE.test("const text = [r.b.buoy.id, waveHeight(r.b.waveM, units)]")).toBe(true)
    expect(STATION_ID_TEMPLATE.test("line: `${skyStation(station.sky)} sees ${amount} cloud now`")).toBe(false)
  })
})
