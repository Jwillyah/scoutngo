import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/* SIMPLE-8, 3.1 (8 Dec 10:12 PM): the picker's one line, 3 s, once (src/lib/homeToast.ts), floating above the dock, never over the spot ⌄ and never pushing the home down. */
describe('the home toast is wired and floats', () => {
  it('App uses it, and the toast floats (out of the flow, above the dock, under nothing at the top)', () => {
    const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
    expect(app).toContain('setTimeout(() => setPickToast(null), HOME_TOAST_MS)')
    /* SIMPLE-8b 1.12: through answered(), which holds the line for the home when the first run's picker comes before the where page. */
    expect(app.match(/answered\(homeToastOnce\(homeToast\(/g)?.length).toBe(2)
    expect(app).toContain('} else setPickToast(line)')
    expect(app).toContain('if (whatToast.current !== null) setPickToast(whatToast.current)')
    const home = readFileSync(new URL('../src/components/TileHome.tsx', import.meta.url), 'utf8')
    expect(home).toContain('className="homep__toast homep__toast--float" role="status" data-home-toast')
    const css = readFileSync(new URL('../src/styles/home-tiles.css', import.meta.url), 'utf8')
    const r = css.slice(css.indexOf('.homep__toast--float {'), css.indexOf('}', css.indexOf('.homep__toast--float {')))
    expect(r).toContain('position: absolute')
    expect(r).toMatch(/bottom: calc\(var\(--safe-bottom, 0px\) \+ \d+px\)/)
    expect(r).not.toMatch(/\btop:/)
  })
})
