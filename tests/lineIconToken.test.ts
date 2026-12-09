import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/* SIMPLE-8, 3.2: the line icons' colour is a token (src/components/LineIcons.tsx, src/styles/line-icons.css), the mockups' #8fd6ff. */
describe('the line icons\' colour', () => {
  it('is the --line-icon token, defined once in tokens.css', () => {
    const css = readFileSync(new URL('../src/styles/line-icons.css', import.meta.url), 'utf8')
    const tokens = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8')
    expect(css).toContain('color: var(--line-icon)')
    expect(tokens.match(/--line-icon: #8fd6ff;/g)?.length).toBe(1)
  })
})
