import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HOME_TOAST_KEY, HOME_TOAST_MS, homeToastOnce } from './homeToast.ts'

/*
 * SIMPLE-8, 3.1 (8 Dec 10:12 PM: "Home: Weather · change in Settings" stayed
 * up and pushed the Weather-first home down): 3 s, once only for the same
 * words, floating, never in the flow and never over the spot ⌄.
 */
const store = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) })

describe('the home\'s one line after the picker', () => {
  beforeEach(() => store.clear())
  it('goes in 3 s', () => {
    expect(HOME_TOAST_MS).toBe(3000)
  })
  it('shows once for the same words; new words show once again', () => {
    expect(homeToastOnce('Home: Weather · change in Settings')).toBe('Home: Weather · change in Settings')
    expect(store.get(HOME_TOAST_KEY)).toBe('Home: Weather · change in Settings')
    expect(homeToastOnce('Home: Weather · change in Settings')).toBeNull()
    expect(homeToastOnce('Home: Weather · Surf · change in Settings')).toBe('Home: Weather · Surf · change in Settings')
    expect(homeToastOnce(null)).toBeNull()
  })
})
