import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LOCATE_FINDING, LOCATE_FIX, LOCATE_TAP_MS, locateInTap, locateTapWords, type TapLocateResult } from './locateOnce.ts'

/*
 * SIMPLE-8b 1.12 ("Use my location once" does nothing in the installed app):
 * the phone is asked inside the tap, with no await before the call; after
 * 10 s of silence or a refusal the one line names the switch to change.
 * Mock geolocation: a fix, a refusal, and a phone that never answers (the
 * installed iPhone app with no prompt shown) under fake timers.
 */
const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
function install(getCurrentPosition: (ok: (p: unknown) => void, no: (e: unknown) => void, o: PositionOptions) => void) {
  Object.defineProperty(globalThis, 'navigator', { value: { geolocation: { getCurrentPosition } }, configurable: true, writable: true })
}
const flush = async () => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve()
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  if (original === undefined) delete (globalThis as { navigator?: unknown }).navigator
  else Object.defineProperty(globalThis, 'navigator', original)
})

describe('locateInTap', () => {
  it('asks the phone before it returns: inside the tap, no await first', () => {
    const ask = vi.fn()
    install(ask)
    const stop = locateInTap(() => {})
    expect(ask).toHaveBeenCalledTimes(1)
    stop()
  })

  it('a fix: the answer, and the 10 s clock does not fire after it', async () => {
    install((ok) => ok({ coords: { latitude: 36.84, longitude: -75.97, accuracy: 120 }, timestamp: 0 }))
    const got: TapLocateResult[] = []
    locateInTap((r) => got.push(r))
    await flush()
    expect(got).toEqual([{ status: 'ok', at: { lat: 36.84, lon: -75.97 }, accuracyMeters: 120 }])
    vi.advanceTimersByTime(LOCATE_TAP_MS + 1000)
    expect(got).toHaveLength(1)
  })

  it('a refusal: the line names the switch, word for word', async () => {
    install((_ok, no) => no({ code: 1, message: 'User denied Geolocation' }))
    const got: TapLocateResult[] = []
    locateInTap((r) => got.push(r))
    await flush()
    expect(got.map((r) => r.status)).toEqual(['denied'])
    const r = got[0] as Exclude<TapLocateResult, { status: 'ok' }>
    expect(locateTapWords(r, true)).toBe('Location is off for this app: Settings › Privacy & Security › Location Services › Safari Websites › While Using')
  })

  it('a phone that never answers: nothing before 10 s, then "No answer" with the switch; a late fix is still taken', async () => {
    let late: ((p: unknown) => void) | null = null
    install((ok) => {
      late = ok
    })
    const got: TapLocateResult[] = []
    locateInTap((r) => got.push(r))
    vi.advanceTimersByTime(LOCATE_TAP_MS - 1)
    await flush()
    expect(got).toEqual([])
    vi.advanceTimersByTime(1)
    expect(got).toEqual([{ status: 'silent' }])
    expect(locateTapWords({ status: 'silent' }, true)).toBe(`No answer from the phone: ${LOCATE_FIX}, then Retry`)
    late!({ coords: { latitude: 36.84, longitude: -75.97, accuracy: 120 }, timestamp: 0 })
    await flush()
    expect(got.map((r) => r.status)).toEqual(['silent', 'ok'])
  })

  it('after the silence line, the browser\'s own timeout does not replace it; a late refusal does', async () => {
    let late: ((e: unknown) => void) | null = null
    install((_ok, no) => {
      late = no
    })
    const got: TapLocateResult[] = []
    locateInTap((r) => got.push(r))
    vi.advanceTimersByTime(LOCATE_TAP_MS)
    late!({ code: 3, message: 'Timeout expired' })
    await flush()
    expect(got.map((r) => r.status)).toEqual(['silent'])
    const again: TapLocateResult[] = []
    install((_ok, no) => {
      late = no
    })
    locateInTap((r) => again.push(r))
    vi.advanceTimersByTime(LOCATE_TAP_MS)
    late!({ code: 1, message: 'denied' })
    await flush()
    expect(again.map((r) => r.status)).toEqual(['silent', 'denied'])
  })

  it('stopped (the page closed): nothing more comes', async () => {
    install(() => {})
    const got: TapLocateResult[] = []
    const stop = locateInTap((r) => got.push(r))
    stop()
    vi.advanceTimersByTime(LOCATE_TAP_MS * 2)
    await flush()
    expect(got).toEqual([])
  })
})

describe('the words', () => {
  it('"Finding you…" while asking; 10 s', () => {
    expect(LOCATE_FINDING).toBe('Finding you…')
    expect(LOCATE_TAP_MS).toBe(10_000)
    expect(LOCATE_FIX).toBe('Settings › Privacy & Security › Location Services › Safari Websites › While Using')
  })
  it('a Safari tab keeps saying location is off for Safari websites; a prompt answered No in a tab keeps its own setting', () => {
    expect(locateTapWords({ status: 'denied', prompted: false }, false)).toBe(`Location is off for Safari websites: ${LOCATE_FIX}`)
    expect(locateTapWords({ status: 'denied', prompted: true }, false)).toMatch(/^Location not shared with this site/)
    expect(locateTapWords({ status: 'denied', prompted: true }, true)).toBe(`Location is off for this app: ${LOCATE_FIX}`)
  })
  it('every failure is a line, never empty', () => {
    const all: Exclude<TapLocateResult, { status: 'ok' }>[] = [{ status: 'silent' }, { status: 'denied', prompted: false }, { status: 'denied', prompted: true }, { status: 'unavailable' }, { status: 'timeout' }, { status: 'unsupported' }, { status: 'insecure' }]
    for (const installed of [true, false]) for (const r of all) expect(locateTapWords(r, installed).length).toBeGreaterThan(20)
  })
})
