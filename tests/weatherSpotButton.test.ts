import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * SIMPLE-8b, decided 10 Dec: the Weather page's header spot name stays the
 * way to change the spot, with a chevron (src/components/PageShell.tsx onSub;
 * src/components/weatherGlass.test.tsx holds the markup, scripts/audit-weather.mjs
 * the 44 px and the tap in the browser). Read as a file: a Vite import of a
 * stylesheet is an empty string under vitest (docs/failure-modes.md, B).
 */
describe('the header\'s spot button', () => {
  const css = readFileSync('src/styles/one-style.css', 'utf8')
  const rule = (sel: string) => new RegExp(`\\n${sel.replace(/[.]/g, '\\.')} \\{([^}]*)\\}`).exec(css)?.[1] ?? ''
  it('is a finger\'s 44 px tall, without moving the title row', () => {
    const r = rule('.ppage__subbtn')
    expect(r).toMatch(/min-height: 44px;/)
    /* The extra height is taken back by the margins: 18 + 8 px of padding, -18 and -8 px of margin. */
    expect(r).toMatch(/margin: -18px 0 -8px -8px;/)
    expect(r).toMatch(/padding: 18px 8px 8px;/)
  })
  it('its colours are the subtitle\'s tokens; the chevron is drawn in the words\' colour', () => {
    expect(rule('.ppage__subbtn')).toMatch(/color: var\(--glass-ink-2\);/)
    expect(rule('.ppage__chev')).toMatch(/stroke: currentColor;/)
  })
})
