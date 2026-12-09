import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FAILED_3D_KEY, failedWords, mayOpen3D, MEMORY_TITLE, parseFailed3D, serializeFailed3D } from '../src/core/threeDGuard.ts'
import { budgetStep, canvasBytes, floorBytes, MB } from '../src/core/gpuBudget.ts'
import { BUDGET_IOS_BYTES, LITE_PX, STEPPED_PX, labs3DOn } from '../src/core/lite3d.ts'
import { IOS_LABS_3D_DEFAULT_ON } from '../src/config/flags.ts'
import { ringTileCount } from '../src/three/world/ground.ts'

/*
 * BATCH SIMPLE-4, SECTION 0: THE APP NEVER CRASHES. Field 29 Nov, 5:27 PM on
 * Jwilly's iPhone: "Fly didn't load · phone reloaded… out of memory", then
 * "Loading the 3D view…" stuck, then Safari's "A problem repeatedly occurred".
 * Fail once, stay failed: nothing opens 3D or Fly again by itself, not a
 * rebuild, not a reload; Try again is a tap. The memory cause itself (the
 * water masks): tests/waterMaskMemory.test.ts. The opens in WebKit:
 * scripts/audit-3d-five.mjs and scripts/audit-3d-guard.mjs.
 */

const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const store = () => {
  let m: Record<string, string> = {}
  return { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => void (m[k] = v), removeItem: (k: string) => void delete m[k], clear: () => void (m = {}) }
}
afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('a failure is kept, and only the user clears it', () => {
  it('reads back what was kept; anything else is nothing kept', () => {
    const f = { at: '2026-11-29T22:27:00.000Z', where: 'Fly' as const, why: 'reloaded' as const }
    expect(parseFailed3D(serializeFailed3D(f))).toEqual(f)
    expect(parseFailed3D(null)).toBeNull()
    expect(parseFailed3D('garbage')).toBeNull()
    expect(parseFailed3D(JSON.stringify({ ...f, where: 'Map' }))).toBeNull()
    expect(parseFailed3D(JSON.stringify({ ...f, why: 'bored' }))).toBeNull()
    expect(parseFailed3D(JSON.stringify({ ...f, at: 'yesterday' }))).toBeNull()
  })

  it('opens with nothing kept; after a failure only on a tap', () => {
    const f = { at: '2026-11-29T22:27:00.000Z', where: '3D' as const, why: 'context-lost' as const }
    expect(mayOpen3D(null, false)).toBe(true)
    expect(mayOpen3D(f, false)).toBe(false)
    expect(mayOpen3D(f, true)).toBe(true)
  })

  it('the card says the batch\'s words, and never that anything is fine', () => {
    expect(MEMORY_TITLE).toBe('3D needs more memory than this phone allows')
    for (const why of ['context-lost', 'refused', 'over-budget', 'reloaded'] as const) expect(failedWords({ where: 'Fly', why })).toMatch(/Fly/)
  })

  it('a reload while Fly was open is kept on the phone, and the next reload still finds it', async () => {
    vi.stubGlobal('localStorage', store())
    vi.stubGlobal('sessionStorage', store())
    const first = await import('../src/lib/errorLog.ts')
    first.markScreenOpen('Fly')
    vi.resetModules()
    const reloaded = await import('../src/lib/errorLog.ts')
    expect(reloaded.diedIn()).toBe('Fly')
    expect(parseFailed3D(localStorage.getItem(FAILED_3D_KEY))?.why).toBe('reloaded')
    /* The second reload: the marker is gone, the failure is not. */
    vi.resetModules()
    const again = await import('../src/lib/errorLog.ts')
    expect(again.diedIn()).toBeNull()
    const guard = await import('../src/lib/threeDGuard.ts')
    expect(guard.readFailed3D()?.where).toBe('Fly')
    guard.clearFailed3D()
    expect(guard.readFailed3D()).toBeNull()
  })

  it('every way into 3D and Fly asks first, and only the Try again tap clears the failure', () => {
    const plan = strip(readFileSync('src/components/PlanMode.tsx', 'utf8'))
    const no3D = plan.slice(plan.indexOf('const no3D = (retry?: () => void): boolean => {'), plan.indexOf('const toggleThreeD'))
    expect(no3D).toMatch(/const failed = readFailed3D\(\)\s*if \(failed !== null\) \{\s*setMemoryCard\(/)
    expect(plan).toMatch(/if \(!threeD && no3D\(\(\) => toggleThreeD\(\)\)\) return/)
    expect(plan).toMatch(/if \(no3D\(\(\) => startFly\(record\)\)\) return/)
    expect(plan).toMatch(/if \(no3D\(\(\) => playFlight\(record\)\)\) return/)
    /* clearFailed3D only in the card's Try again. */
    const clears = [...plan.matchAll(/clearFailed3D\(\)/g)].map((m) => m.index)
    expect(clears.length).toBe(1)
    const card = plan.slice(plan.indexOf('{memoryCard === null ? null : ('), plan.indexOf('{memoryCard === null ? null : (') + 900)
    /* SIMPLE-8, 1.6: no Try again on the card for Test flight not started on an iPhone (nothing failed, nothing to clear). */
    expect(card).toMatch(/waitLabel=\{TRY_AGAIN\}\s*onWait=\{memoryCard\.noRetry === true \? undefined : \(\) => \{[\s\S]*clearFailed3D\(\)/)
    expect(card).toMatch(/backLabel=\{BACK_TO_2D\}/)
    for (const f of ['src/App.tsx', 'src/components/Clay3D.tsx', 'src/lib/errorLog.ts', 'src/three/world/scene.ts']) expect(strip(readFileSync(f, 'utf8'))).not.toMatch(/clearFailed3D/)
  })

  it('a refused context and the budget\'s floor are failures for memory; a thrown frame is not', () => {
    const clay = strip(readFileSync('src/components/Clay3D.tsx', 'utf8'))
    expect(clay).toMatch(/error\.name === 'GraphicsRefused' \|\| error\.name === 'MemoryRefused'\)\) giveUpForMemory\(/)
    expect(clay).toMatch(/overBudget: \(bytes, cap\) => \{[\s\S]{0,300}giveUpForMemory\('over-budget'\)/)
    const error = clay.slice(clay.indexOf('error: (message) => {'), clay.indexOf('error: (message) => {') + 300)
    expect(error).not.toMatch(/giveUpForMemory|writeFailed3D/)
  })
})

describe('the budget is a wall, not a hint', () => {
  it('over once: shrink; still over after shrinking: stop; no cap: never', () => {
    const cap = BUDGET_IOS_BYTES
    expect(budgetStep(cap - 1, cap, false)).toBe('ok')
    expect(budgetStep(cap + 1, cap, false)).toBe('shrink')
    expect(budgetStep(cap + 1, cap, true)).toBe('stop')
    expect(budgetStep(cap - 1, cap, true)).toBe('ok')
    expect(budgetStep(10 * cap, null, true)).toBe('ok')
  })

  it('the scene stops on "stop", and refuses to open over its floor before it borrows the renderer', () => {
    const scene = strip(readFileSync('src/three/world/scene.ts', 'utf8'))
    expect(scene.indexOf('if (overBudget(floor, cap)) throw new MemoryRefused(')).toBeGreaterThan(-1)
    expect(scene.indexOf('if (overBudget(floor, cap)) throw new MemoryRefused(')).toBeLessThan(scene.indexOf('borrowRenderer('))
    expect(scene).toMatch(/const step = budgetStep\(bytes, cap, shrunk\)/)
    expect(scene).toMatch(/step === 'stop'\) \{[\s\S]{0,300}cancelAnimationFrame\(raf\)[\s\S]{0,80}trouble\.overBudget\?\.\(/)
  })

  it('an iPhone 13 at the pier opens lite well under the floor; stepped too; a 4096 picture would not fit an iPad Pro', () => {
    const pier = { lat: 36.8435575, lon: -75.9713104 }
    const rings = ringTileCount(pier)
    const lite = floorBytes({ ringTiles: rings, nearPx: LITE_PX, width: 390, height: 844 })
    const stepped = floorBytes({ ringTiles: rings, nearPx: STEPPED_PX, width: 390, height: 844 })
    console.log(`  the pier: ${rings} ring tiles; floor lite ${Math.round(lite / MB)} MB, stepped ${Math.round(stepped / MB)} MB, of ${BUDGET_IOS_BYTES / MB}; the canvas alone ${Math.round(canvasBytes({ width: 390, height: 844, dpr: 1, samples: 4 }) / MB)} MB`)
    expect(rings).toBe(149)
    expect(lite).toBeLessThan(BUDGET_IOS_BYTES)
    expect(stepped).toBeLessThan(BUDGET_IOS_BYTES)
    /* The check can fail: a desktop-size picture on a 12.9-inch iPad's canvas is over. */
    expect(floorBytes({ ringTiles: rings, nearPx: 4096, width: 1024, height: 1366 })).toBeGreaterThan(BUDGET_IOS_BYTES)
  })
})

describe('Labs off by default on iOS until 3D and Fly pass 10 opens on a real iPhone', () => {
  it('the flag is off, so an iPhone with nothing chosen gets no 3D; switched on it does', () => {
    expect(IOS_LABS_3D_DEFAULT_ON).toBe(false)
    expect(labs3DOn(true, null, IOS_LABS_3D_DEFAULT_ON)).toBe(false)
    expect(labs3DOn(true, 'on', IOS_LABS_3D_DEFAULT_ON)).toBe(true)
    expect(labs3DOn(false, null, IOS_LABS_3D_DEFAULT_ON)).toBe(true)
    expect(readFileSync('src/lib/labs3d.ts', 'utf8')).toMatch(/labs3DOn\(onIOS\(\), stored\(\), IOS_LABS_3D_DEFAULT_ON\)/)
  })
})
