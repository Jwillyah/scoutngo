import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEFAULT_KIT } from '../src/core/kit.ts'
import { AMENDMENTS, applyAmendments } from '../src/lib/kitAmendments.ts'
import { auditKit, kitAuditLines } from '../src/lib/kitAudit.ts'
import { defaultSelection, reviveKitProfile, reviveSelection } from '../src/lib/kitSelection.ts'
import { readScoutFile } from '../src/lib/scoutFile.ts'
import { TEST_KIT } from '../src/test/testKit.ts'

/*
 * ONE PERSON'S KIT SHIPPED TO EVERYONE (Batch SIMPLE-5, addendum 6, G1).
 *
 * A fresh browser on scoutngo.com showed the owner's bodies and lenses, his
 * shooting style ("Tight and compressed... Drone heavy"), notes like "Added
 * the Sony 70-200 ... as asked on 25 October", and his drone with its wind
 * rating. The default kit was his. It is empty now, his kit lives in a
 * gitignored file he imports, and this holds the source to it with no build:
 * scripts/audit-personal-kit.mjs holds a built dist/ to the same strings.
 */
const ROOT = new URL('../', import.meta.url).pathname

/* Kept in step with scripts/audit-personal-kit.mjs, which reads the bundle. */
const PERSONAL = [
  'Tight and compressed',
  'Drone heavy',
  'Rarely shoots wide',
  'Primary video body',
  'Primary photo body',
  'Paired with DJI wireless mics',
  'where most of the ground time lives',
  'Mostly comes out only when close to the subject',
]
const DATED_ASK = /\bas (?:asked|you said) on \d/

function walk(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) out.push(...walk(path))
    else out.push(path)
  }
  return out
}

/* What ships: src/ without tests or test helpers, and public/. */
const shipped = [
  ...walk(`${ROOT}src`).filter((f) => /\.(ts|tsx|css|json|html)$/.test(f) && !/\.test\.tsx?$/.test(f) && !f.includes('/src/test/')),
  ...walk(`${ROOT}public`).filter((f) => /\.(js|json|html|txt|webmanifest|css|svg)$/.test(f)),
]

describe('nothing about one person is in what ships', () => {
  it('reads a real tree', () => {
    expect(shipped.length).toBeGreaterThan(100)
  })

  it('carries none of the style text or dated "as asked on" notes', () => {
    const hits: string[] = []
    for (const file of shipped) {
      const text = readFileSync(file, 'utf8')
      for (const needle of PERSONAL) if (text.includes(needle)) hits.push(`${file.replace(ROOT, '')}: ${needle}`)
      if (DATED_ASK.test(text)) hits.push(`${file.replace(ROOT, '')}: ${DATED_ASK}`)
    }
    expect(hits).toEqual([])
  })

  it('ships an empty default kit and no amendments', () => {
    expect(DEFAULT_KIT.bodies).toEqual([])
    expect(DEFAULT_KIT.lenses).toEqual([])
    expect(DEFAULT_KIT.drones).toEqual([])
    expect(DEFAULT_KIT.style.notes).toEqual([])
    expect(AMENDMENTS).toEqual([])
  })

  it('a first run has nothing in the bag and no style text', () => {
    const fresh = applyAmendments(DEFAULT_KIT, [], [])
    expect(fresh.profile).toEqual(DEFAULT_KIT)
    expect(defaultSelection(fresh.profile)).toEqual({ bodyIds: [], lensIds: [], droneIds: [], styleNotes: '' })
  })

  it('keeps the owner kit file out of git', () => {
    expect(readFileSync(`${ROOT}.gitignore`, 'utf8').split('\n')).toContain('docs/private/')
  })
})

/*
 * AN EXISTING USER'S STORED KIT IS NOT TOUCHED. Every device that already ran
 * the app stored a kit; the empty default only applies where there is none.
 */
describe('a stored kit survives the empty default', () => {
  const stored = JSON.parse(JSON.stringify({ ...TEST_KIT, style: { notes: ['Mine, typed by me.'], droneHeavy: true } })) as unknown

  it('comes back as it was, style included', () => {
    const back = reviveKitProfile(stored)
    expect(back.bodies).toEqual(TEST_KIT.bodies)
    expect(back.lenses).toEqual(TEST_KIT.lenses)
    expect(back.drones).toEqual(TEST_KIT.drones)
    expect(back.style.notes).toEqual(['Mine, typed by me.'])
    expect(back.style.droneHeavy).toBe(true)
  })

  it('keeps its stored selection, and no amendment runs on it', () => {
    const back = reviveKitProfile(stored)
    const selection = reviveSelection({ bodyIds: ['ff-photo'], lensIds: ['zoom-28-75'], droneIds: [], styleNotes: 'mine' }, back)
    expect(selection).toEqual({ bodyIds: ['ff-photo'], lensIds: ['zoom-28-75'], droneIds: [], styleNotes: 'mine' })
    const after = applyAmendments(back, [], [])
    expect(after.profile).toEqual(back)
    expect(after.said).toEqual([])
  })

  it('says nothing about a "shipped list" that is empty', () => {
    const back = reviveKitProfile(stored)
    expect(kitAuditLines(auditKit(stored, back, defaultSelection(back)))).toEqual([])
  })
})

/* The owner's file is a ScoutNGo file; Kit › Import kit reads exactly this shape. */
describe('the private kit file shape imports', () => {
  it('reads a ScoutNGo file carrying a kit', () => {
    const file = {
      format: 'scoutngo',
      version: 2,
      exportedAt: '2026-12-06T15:00:00.000Z',
      kit: { profile: { ...TEST_KIT, style: { notes: ['note'] } }, selection: defaultSelection(TEST_KIT), shelved: ['zoom-70-200'] },
    }
    const read = readScoutFile(JSON.stringify(file))
    expect(read.ok).toBe(true)
    if (!read.ok) return
    expect(read.file.kit?.profile.lenses.map((l) => l.id)).toEqual(TEST_KIT.lenses.map((l) => l.id))
    expect(read.file.kit?.profile.style.notes).toEqual(['note'])
    expect(read.file.kit?.shelved).toEqual(['zoom-70-200'])
    expect(read.file.kit?.selection.lensIds).not.toContain('zoom-70-200')
  })
})

/* The bundle check: run against a made-up dist, it fails on a personal string and passes clean. */
describe('scripts/audit-personal-kit.mjs', () => {
  const run = (dist: string) => {
    try {
      return { code: 0, out: execFileSync('node', [`${ROOT}scripts/audit-personal-kit.mjs`, dist], { encoding: 'utf8' }) }
    } catch (error) {
      const e = error as { status: number; stdout: string }
      return { code: e.status, out: e.stdout }
    }
  }
  const dist = (js: string) => {
    const dir = mkdtempSync(join(tmpdir(), 'g1-dist-'))
    mkdirSync(join(dir, 'assets'))
    writeFileSync(join(dir, 'assets', 'index.js'), js)
    return dir
  }

  it('fails on style text, a dated ask, and a non-empty default kit', () => {
    const bad = run(dist('const k={id:`default`,name:`Default kit`,bodies:[{id:`x`}],lenses:[],drones:[]};const s="Drone heavy.";const n="Added it, as asked on 25 October."'))
    expect(bad.code).toBe(1)
    expect(bad.out).toContain('"Drone heavy"')
    expect(bad.out).toContain('as (?:asked|you said) on')
    expect(bad.out).toContain('the default kit is not empty')
  })

  it('passes an empty default kit and catalog model names', () => {
    const good = run(dist('const k={id:`default`,name:`Your kit`,bodies:[],lenses:[],drones:[],style:{notes:[]}};const c=[{name:`DJI Air 3S`}];const w="it was asked once"'))
    expect(good.code).toBe(0)
    expect(good.out).toContain('default kit objects found')
    expect(good.out).toContain('catalog/model name "Air 3S"')
  })

  it('says so and passes when there is no build to check', () => {
    const none = run(join(tmpdir(), 'g1-no-such-dist'))
    expect(none.code).toBe(0)
    expect(none.out).toContain('Nothing checked')
  })
})
