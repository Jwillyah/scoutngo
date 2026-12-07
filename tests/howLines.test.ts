import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/* SIMPLE-5 addendum 4, E4.4: "How we got this" on the Sky page shows its first 5 lines; the rest behind "Read all" (the sky audit opens it and taps it). */
describe('the first lines of "How we got this"', () => {
  it('the Sky page asks for 5, and PageShell marks the body short until "Read all"', () => {
    expect(readFileSync('src/components/SkyPage.tsx', 'utf8')).toMatch(/title="Sky"[\s\S]*?howLines=\{5\}/)
    expect(readFileSync('src/components/PageShell.tsx', 'utf8')).toMatch(/data-short=\{howLines === undefined \|\| howAll \? undefined : ''\}/)
  })
  it('the CSS keeps that many lines and "Read all" is a 44 px button', () => {
    const css = readFileSync('src/styles/app.css', 'utf8')
    expect(css).toMatch(/\.dhow__body\[data-short\] \{[^}]*max-height: calc\(var\(--how-lines, 5\) \* 1lh\)/)
    expect(css).toMatch(/\.dhow__all \{[^}]*min-height: 44px/)
  })
})
