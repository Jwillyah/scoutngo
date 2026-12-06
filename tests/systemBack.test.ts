import { describe, expect, it } from 'vitest'
import { BACK_CONTROLS, installSystemBack, LOOK_AFTER_MS, type BackEnv } from '../src/lib/systemBack.ts'

/*
 * THE SYSTEM BACK (Batch SIMPLE-5, B2). A fake browser: a history with an
 * index, a screen stack with an on-screen Back, and timers run by hand.
 * The real browser's half is scripts/audit-android.mjs.
 */
function fake(startIndex = 0) {
  const handlers: Record<string, (() => void)[]> = { popstate: [], pointerup: [], keyup: [] }
  const timers: (() => void)[] = []
  const w = {
    index: startIndex,
    entries: startIndex + 1,
    screens: [] as string[],
    pressed: [] as string[],
    exited: false,
  }
  const env: BackEnv = {
    navigation: { currentEntry: { index: 0 } },
    pushGuard: () => {
      w.index += 1
      w.entries = w.index + 1
      env.navigation!.currentEntry = { index: w.index }
    },
    canPress: () => w.screens.length > 0,
    press: () => {
      const top = w.screens.pop()
      if (top === undefined) return false
      w.pressed.push(top)
      return true
    },
    on: (type, fn) => {
      handlers[type].push(fn)
      return () => (handlers[type] = handlers[type].filter((f) => f !== fn))
    },
    later: (fn) => void timers.push(fn),
  }
  env.navigation!.currentEntry = { index: startIndex }
  return {
    w,
    env,
    open: (name: string) => w.screens.push(name),
    tap: () => handlers.pointerup.forEach((f) => f()),
    settle: () => {
      while (timers.length > 0) timers.shift()!()
    },
    /** The system Back: one entry down, then the app hears popstate. A Back from entry 0 leaves. */
    back: () => {
      if (w.index === 0) {
        w.exited = true
        return
      }
      w.index -= 1
      env.navigation!.currentEntry = { index: w.index }
      handlers.popstate.forEach((f) => f())
    },
  }
}

describe('the system Back follows the on-screen Back', () => {
  it('closes a page opened over the home and stays in the app', () => {
    const f = fake()
    const sb = installSystemBack(f.env)
    expect(sb.supported).toBe(true)
    f.open('weather')
    f.tap()
    f.settle()
    expect(sb.log.guards).toBe(1)
    f.back()
    expect(f.w.pressed).toEqual(['weather'])
    expect(f.w.exited).toBe(false)
  })

  it('one press per Back through two screens, then the home, then out', () => {
    const f = fake()
    installSystemBack(f.env)
    f.open('map')
    f.open('surf')
    f.tap()
    f.settle()
    f.back()
    f.settle()
    f.back()
    f.settle()
    expect(f.w.pressed).toEqual(['surf', 'map'])
    expect(f.w.exited).toBe(false)
    /* The home: nothing to press and no guard under it, so Back leaves, the way Android's own apps do. */
    f.back()
    expect(f.w.exited).toBe(true)
  })

  it('a home that never opened a page has no guard: one Back leaves', () => {
    const f = fake()
    const sb = installSystemBack(f.env)
    f.tap()
    f.settle()
    expect(sb.log.guards).toBe(0)
    f.back()
    expect(f.w.exited).toBe(true)
  })

  it('looks again after a lazy page arrives, not only at the tap', () => {
    const f = fake()
    const sb = installSystemBack(f.env)
    f.tap()
    expect(LOOK_AFTER_MS.length).toBeGreaterThan(1)
    /* The first look finds nothing (the file is still coming down), the page arrives, the second finds it. */
    f.settle()
    expect(sb.log.guards).toBe(0)
    f.open('sky')
    f.tap()
    f.settle()
    expect(sb.log.guards).toBe(1)
  })

  it('pushes one guard however many touches', () => {
    const f = fake()
    const sb = installSystemBack(f.env)
    f.open('sky')
    for (let i = 0; i < 5; i += 1) f.tap()
    f.settle()
    expect(sb.log.guards).toBe(1)
    expect(f.w.entries).toBe(2)
  })

  it('a page left by its own Back leaves the guard where it is, and the next system Back still stays in', () => {
    const f = fake()
    installSystemBack(f.env)
    f.open('fish')
    f.tap()
    f.settle()
    f.w.screens.pop()
    f.open('menu')
    f.back()
    expect(f.w.exited).toBe(false)
    expect(f.w.pressed).toEqual(['menu'])
  })

  it('does nothing without the Navigation API (Safari has no system Back)', () => {
    const f = fake()
    f.env.navigation = undefined
    const sb = installSystemBack(f.env)
    expect(sb.supported).toBe(false)
    f.open('weather')
    f.tap()
    f.settle()
    expect(sb.log.guards).toBe(0)
  })

  it('a reload above entry 0 finds the old guard under it and pushes no second', () => {
    const f = fake(1)
    const sb = installSystemBack(f.env)
    f.open('sky')
    f.tap()
    f.settle()
    expect(sb.log.guards).toBe(0)
    f.back()
    expect(f.w.pressed).toEqual(['sky'])
  })

  it('takes itself out', () => {
    const f = fake()
    const sb = installSystemBack(f.env)
    sb.remove()
    f.open('sky')
    f.tap()
    f.settle()
    expect(sb.log.guards).toBe(0)
  })

  it('names the controls it presses, the sheets before the map Back to the home', () => {
    expect(BACK_CONTROLS.length).toBeGreaterThan(5)
    expect(BACK_CONTROLS[BACK_CONTROLS.length - 1]).toBe('.topbar__back')
  })
})

describe('a screen with an address of its own (the Weather map, 5 Dec)', () => {
  it('no guard over it: its own Back closes it, once, and nothing under it is pressed', () => {
    const f = fake()
    const sb = installSystemBack(f.env)
    f.open('sky')
    f.tap()
    f.settle()
    expect(sb.log.guards).toBe(1)
    /* The Sky page's "clouds map ›": the Weather map pushes its own entry (?layer=clouds). */
    f.open('weather map')
    f.env.pushGuard.call(null)
    const before = sb.log.guards
    f.tap()
    f.settle()
    expect(sb.log.guards).toBe(before)
    /* Back pops the map's entry: the map closes on its own popstate (not this module's press). */
    f.w.screens.pop()
    f.back()
    expect(f.w.pressed).toEqual([])
    /* The next Back is the guard's: the Sky page's Back is pressed. */
    f.back()
    expect(f.w.pressed).toEqual(['sky'])
  })

  it('opened straight from the home: Back pops the map\'s entry and presses nothing', () => {
    const f = fake()
    const sb = installSystemBack(f.env)
    f.open('weather map')
    f.env.pushGuard.call(null)
    f.tap()
    f.settle()
    expect(sb.log.guards).toBe(0)
    f.w.screens.pop()
    f.back()
    expect(f.w.pressed).toEqual([])
    expect(f.w.exited).toBe(false)
  })
})

