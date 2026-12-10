import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/* SIMPLE-8, 3.1: the 48 hours are in the summary's card, not a card of their own; the 7 days use the card's width. */
describe('the glass page\'s layout rules (src/styles/weather-glass.css)', () => {
  const css = readFileSync(new URL('../src/styles/weather-glass.css', import.meta.url), 'utf8')
  const rule = (sel: string) => {
    const i = css.lastIndexOf(`${sel} {`)
    expect(i, sel).toBeGreaterThanOrEqual(0)
    return css.slice(i, css.indexOf('}', i))
  }
  it('the hour strip has no ground, edge or corner of its own', () => {
    const r = rule('.wglass .wglass__hours')
    expect(r).toContain('background: none')
    expect(r).toContain('border: 0')
  })
  it('each day row spans the card, the bar taking what is left', () => {
    const r = rule('.wglass .wglass__day')
    expect(r).toContain('width: 100%')
    expect(r).toContain('minmax(0, 1fr)')
  })
  it('the filled icons\' colours are tokens', () => {
    expect(rule('.skyfill__sun')).toContain('var(--sun)')
    expect(rule('.skyfill__rain')).toContain('var(--d-tide)')
  })
})
