import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { skyMotionState, type SkyMotionIn } from '../src/core/skyGlass.ts'
import { STILL_KEY } from '../src/lib/liveSkySetting.ts'

/*
 * SIMPLE-8 (the W1 gesture strikes): the drawn sky moves only while someone
 * can see it, and never in an audit.
 */
const seen: SkyMotionIn = { moving: true, reduceMotion: false, lowPower: false, still: false, hidden: false, onScreen: true, covered: false }

describe('when the sky moves', () => {
  it('on only when it moves, can move, and can be seen', () => {
    expect(skyMotionState(seen)).toBe('on')
  })
  it('a still frame under Reduce Motion, on a low-power phone, in an audit, or with nothing to move', () => {
    for (const k of ['reduceMotion', 'lowPower', 'still'] as const) expect(skyMotionState({ ...seen, [k]: true }), k).toBe('static')
    expect(skyMotionState({ ...seen, moving: false })).toBe('static')
  })
  it('paused while the tab is hidden, the canvas is off the screen, or something covers it (the map, a sheet)', () => {
    expect(skyMotionState({ ...seen, hidden: true })).toBe('paused')
    expect(skyMotionState({ ...seen, onScreen: false })).toBe('paused')
    expect(skyMotionState({ ...seen, covered: true })).toBe('paused')
  })
  it('a still frame wins over paused: an audit never animates, seen or not', () => {
    expect(skyMotionState({ ...seen, still: true, covered: true })).toBe('static')
  })
})

describe('the renderer and the audits', () => {
  const renderer = readFileSync('src/components/SkyGlass.tsx', 'utf8')
  it('the renderer asks skyMotionState, watches the screen (IntersectionObserver), what is on top (elementFromPoint) and the still key', () => {
    for (const s of ['skyMotionState(', 'IntersectionObserver', 'elementFromPoint', 'readStillSky()', "addEventListener('visibilitychange'"]) expect(renderer, s).toContain(s)
    /* The covered check is a timer, not a per-frame cost. */
    expect(renderer).toMatch(/setInterval\(check, 1000\)/)
  })
  it('every audit browser starts with the still key on, Playwright and CDP alike', () => {
    expect(STILL_KEY).toBe('scoutngo.liveSky.still.v1')
    expect(readFileSync('scripts/gate/playwright.mjs', 'utf8')).toContain(`localStorage.setItem('${STILL_KEY}', 'on')`)
    expect(readFileSync('scripts/cdp.mjs', 'utf8')).toContain(`localStorage.setItem('${STILL_KEY}', 'on')`)
  })
})
