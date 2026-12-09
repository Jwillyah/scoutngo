import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FLY_LOAD_ANDROID_MS, FLY_LOAD_DEFAULT_MS, FLY_MEMORY_TITLE, flyLoadMs, flyPlatform, flyStart } from '../src/core/threeDGuard.ts'
import { FLY_LOAD_MS } from '../src/lib/clayStatus.ts'

/*
 * SIMPLE-8, Section 1.6b (8 Dec 5:48 PM, New Smyrna Beach, Jwilly's iPhone:
 * "Fly didn't load · Not open in 3 s"). The guard decides before trying.
 */
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const IPAD_AS_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'
const PIXEL = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

describe('1.6b: Test flight is decided before it is tried', () => {
  it('which phone', () => {
    expect(flyPlatform(IPHONE, 5)).toBe('iphone')
    expect(flyPlatform(IPAD_AS_MAC, 5)).toBe('iphone')
    expect(flyPlatform(PIXEL, 5)).toBe('android')
    expect(flyPlatform(MAC, 0)).toBe('other')
  })
  it('on an iPhone: not started, the memory words and Back to 2D, and a line for Debug', () => {
    const d = flyStart('iphone', false)
    expect(d.go).toBe(false)
    if (d.go) return
    expect(d.title).toBe('Test flight needs more memory than this phone allows')
    expect(d.title).toBe(FLY_MEMORY_TITLE)
    expect(d.log).toMatch(/not started on this iPhone: decided before trying/)
  })
  it('on Android: 8 s, not 3; elsewhere 3 s as before; an iPhone that opted back in is tried', () => {
    expect(flyStart('android', false)).toEqual({ go: true, waitMs: 8000 })
    expect(FLY_LOAD_ANDROID_MS).toBe(8000)
    expect(flyStart('other', false)).toEqual({ go: true, waitMs: FLY_LOAD_DEFAULT_MS })
    expect(FLY_LOAD_MS).toBe(FLY_LOAD_DEFAULT_MS)
    expect(flyStart('iphone', true)).toEqual({ go: true, waitMs: 3000 })
    expect(flyLoadMs('android')).toBe(8000)
  })
  it('the planner asks the guard before anything is built, logs the decision, and the card has no Try again', () => {
    const plan = readFileSync('src/components/PlanMode.tsx', 'utf8')
    const start = plan.slice(plan.indexOf('const startFly = (record: boolean) => {'))
    const body = start.slice(0, start.indexOf('setFlySession('))
    const guard = body.indexOf('flyStart(flyPlatformHere(), flyOptedIn())')
    expect(guard).toBeGreaterThan(0)
    expect(guard).toBeLessThan(body.indexOf('setThreeD('))
    expect(body).toMatch(/recordError\('Fly', decided\.log\)/)
    expect(body).toMatch(/setMemoryCard\(\{ title: decided\.title, message: decided\.words, retry: null, noRetry: true \}\)/)
    expect(plan).toMatch(/title=\{memoryCard\.title \?\? MEMORY_TITLE\}/)
    expect(plan).toMatch(/onWait=\{memoryCard\.noRetry === true \? undefined :/)
    /* And Fly's own timer is the platform's (Clay3D). */
    const clay = readFileSync('src/components/Clay3D.tsx', 'utf8')
    expect(clay).toMatch(/const flyWaitMs = flyLoadMs\(flyPlatformHere\(\)\)/)
    expect(clay).toMatch(/\}, flyWaitMs\)/)
  })
})
