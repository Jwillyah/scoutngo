import { describe, expect, it } from 'vitest'
import { isInstalled, isIphoneInstalled } from './displayMode.ts'

/* Batch SIMPLE-6, H5: the app's own pull only in the installed app; a Safari or Chrome tab keeps the browser's. */
const mm = (on: string[]) => (q: string) => ({ matches: on.includes(q) })

describe('installed or in a tab', () => {
  it('iOS from the home screen (navigator.standalone) is installed', () => {
    expect(isInstalled({ navigator: { standalone: true }, matchMedia: mm([]) })).toBe(true)
  })
  it('Android or desktop launched from the icon (display-mode standalone or fullscreen) is installed', () => {
    expect(isInstalled({ navigator: {}, matchMedia: mm(['(display-mode: standalone)']) })).toBe(true)
    expect(isInstalled({ navigator: {}, matchMedia: mm(['(display-mode: fullscreen)']) })).toBe(true)
  })
  it('a Safari or Chrome tab is not', () => {
    expect(isInstalled({ navigator: { standalone: false }, matchMedia: mm(['(display-mode: browser)']) })).toBe(false)
    expect(isInstalled({ navigator: {} })).toBe(false)
    expect(isInstalled(null)).toBe(false)
  })
  it('a matchMedia that throws is a tab', () => {
    expect(
      isInstalled({
        navigator: {},
        matchMedia: () => {
          throw new Error('no')
        },
      }),
    ).toBe(false)
  })
})

/* SIMPLE-8, 4.7: the app's own edge swipe back only where iOS gives a web app none. */
describe('the installed iPhone app', () => {
  it('iOS from the home screen is it', () => {
    expect(isIphoneInstalled({ navigator: { standalone: true }, matchMedia: mm(['(display-mode: standalone)']) })).toBe(true)
  })
  it('a Safari tab is not: Safari swipes back itself', () => {
    expect(isIphoneInstalled({ navigator: { standalone: false }, matchMedia: mm(['(display-mode: browser)']) })).toBe(false)
  })
  it('Android installed is not: the system Back gesture already works (B2)', () => {
    expect(isIphoneInstalled({ navigator: {}, matchMedia: mm(['(display-mode: standalone)']) })).toBe(false)
    expect(isIphoneInstalled({ navigator: {}, matchMedia: mm(['(display-mode: fullscreen)']) })).toBe(false)
  })
  it('no window is not', () => {
    expect(isIphoneInstalled(null)).toBe(false)
  })
})
