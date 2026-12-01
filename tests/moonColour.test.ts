import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * THE MOON IS MOON-COLOURED, IN EVERY SIZE (Batch SIMPLE-4, Section 4.5).
 * SIMPLE-3 drew the big moon (MoonDrawing) in --moon-face, but the small
 * moons (MoonGlyph: the calendar, the map pills, the time bar) kept
 * `.calm__lit { fill: var(--moon) }` from 5e4ac05: the night's violet, a flat
 * purple disc. Read as files, not through Vite (vitest resolves CSS imports
 * to '', docs/failure-modes.md B).
 */
const css = readFileSync(new URL('../src/styles/app.css', import.meta.url), 'utf8')
const tokens = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8')
const rule = (sel: string) => {
  const m = new RegExp(`(^|\\n)${sel.replace(/\./g, '\\.')}\\s*\\{([^}]*)\\}`).exec(css)
  return m === null ? null : m[2]
}

describe('the lit moon', () => {
  it('the rule is there to read (a missing rule is a failure, not a pass)', () => {
    expect(rule('.calm__lit')).not.toBeNull()
  })
  it('is filled with the moon\'s face, never the night\'s violet', () => {
    expect(rule('.calm__lit')).toMatch(/fill:\s*var\(--moon-face\)/)
    expect(rule('.calm__lit')).not.toMatch(/var\(--moon\)/)
  })
  it('--moon-face is a warm cream, not a violet: red and green above blue', () => {
    const hex = /--moon-face:\s*#([0-9a-f]{6})/i.exec(tokens)?.[1]
    expect(hex).toBeDefined()
    const [r, g, b] = [0, 2, 4].map((i) => parseInt((hex as string).slice(i, i + 2), 16))
    expect(r).toBeGreaterThan(b)
    expect(g).toBeGreaterThan(b)
  })
})
