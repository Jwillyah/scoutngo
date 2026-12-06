#!/usr/bin/env node
/*
 * NOTHING ABOUT ONE PERSON SHIPS (Batch SIMPLE-5, addendum 6, G1).
 *
 * A fresh browser on scoutngo.com showed the owner's own bodies and lenses,
 * his shooting style ("Tight and compressed… Drone heavy") and notes like
 * "Added the Sony 70-200 … as asked on 25 October". The default kit was his
 * kit. It now starts empty, and his lives in docs/private/jwilly-kit.json,
 * gitignored, imported by hand.
 *
 * This reads the BUILT bundle (dist/, after `npm run build`) and fails on any
 * personal string, and on a default kit that is not empty. The same strings are
 * held out of src/ and public/ by tests/noPersonalKit.test.ts, which needs no
 * build. With no dist/ it says so and exits 0: it checks a build, it does not
 * make one.
 *
 *   node scripts/audit-personal-kit.mjs [distDir]
 *
 * Prints every hit (file, string, count) so the evidence is on screen.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

/* Text that describes one person. None of it may appear in anything shipped. */
export const PERSONAL_STRINGS = [
  'Tight and compressed',
  'Drone heavy',
  'Rarely shoots wide',
  'Primary video body',
  'Primary photo body',
  'Paired with DJI wireless mics',
  'where most of the ground time lives',
  'Mostly comes out only when close to the subject',
  'Default kit',
]

/* "as asked on 25 October": the date is what makes it a note about one person ("was asked once" is not). */
export const PERSONAL_PATTERNS = [/\bas (?:asked|you said) on \d/g]

/*
 * The default kit as the minifier leaves it: `{id:`default`,name:`…`,bodies:[…`.
 * Whatever follows the name has to be three empty lists.
 */
const DEFAULT_KIT_HEAD = /id:\s*[`"']default[`"'],\s*name:\s*[`"'][^`"']*[`"'],\s*/g
const EMPTY_LISTS = /^bodies:\s*\[\],\s*lenses:\s*\[\],\s*drones:\s*\[\]/

/* Generic model names that may remain as CATALOG options only; reported, not failed. */
const MODEL_NAMES = ['a7IV', 'a7 IV', 'a7III', 'a7 III', 'a6300', 'Air 3S', '70-200', '200-600', '75-300', 'Sigma 28-75']

function walk(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) out.push(...walk(path))
    else if (/\.(js|mjs|html|json|webmanifest|css|txt)$/.test(name)) out.push(path)
  }
  return out
}

const count = (text, needle) => text.split(needle).length - 1

const dist = process.argv[2] ?? 'dist'
if (!existsSync(dist)) {
  console.log(`personal kit: no ${dist}/ to check (run npm run build first). Nothing checked.`)
  process.exit(0)
}

let failures = 0
let defaultsSeen = 0
const models = new Map()
for (const file of walk(dist)) {
  const text = readFileSync(file, 'utf8')
  for (const needle of PERSONAL_STRINGS) {
    const n = count(text, needle)
    if (n > 0) {
      failures += n
      console.log(`FAIL ${file}: "${needle}" x${n}`)
    }
  }
  for (const pattern of PERSONAL_PATTERNS) {
    const n = [...text.matchAll(pattern)].length
    if (n > 0) {
      failures += n
      console.log(`FAIL ${file}: ${pattern} x${n}`)
    }
  }
  for (const head of text.matchAll(DEFAULT_KIT_HEAD)) {
    defaultsSeen += 1
    const after = text.slice(head.index + head[0].length, head.index + head[0].length + 120)
    if (!EMPTY_LISTS.test(after)) {
      failures += 1
      console.log(`FAIL ${file}: the default kit is not empty: ${after.slice(0, 80)}…`)
    }
  }
  for (const name of MODEL_NAMES) {
    const n = count(text, name)
    if (n > 0) models.set(name, [...(models.get(name) ?? []), `${file.replace(`${dist}/`, '')} x${n}`])
  }
}

console.log(`default kit objects found in ${dist}/: ${defaultsSeen}`)
for (const [name, where] of models) console.log(`catalog/model name "${name}": ${where.join(', ')}`)
if (failures > 0) {
  console.log(`personal kit: ${failures} personal string(s) in ${dist}/`)
  process.exit(1)
}
console.log(`personal kit: no personal strings in ${dist}/, default kit empty`)
