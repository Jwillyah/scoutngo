import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * Batch SIMPLE-4, Section 2.1 (gate 30 Nov, iPhone home screen: "Surface in the wind bar's ⋯
 * menu cannot be tapped: at [223,47,353,91] in 390x844, under button.pill-venue"). The menu
 * opened upward from ⋯ inside the sheet's stacking, so its top went under the top bar's place
 * pill from the home-screen icon and past the top of a 664 px screen. It is on the body now,
 * fixed at the foot of the screen over everything on the map. scripts/audit-map-layers.mjs
 * taps every item at 390 x 844 and 390 x 664, tab and standalone.
 */
const tsx = readFileSync('src/components/LayerTimeline.tsx', 'utf8')
const css = readFileSync('src/styles/timeline.css', 'utf8')
const rule = (sel: string) => css.match(new RegExp(`\\n${sel.replace('.', '\\.')} \\{([^}]*)\\}`))?.[1] ?? ''

describe('the ⋯ menu where a finger is', () => {
  it('is put on the body, out of the sheet and its stacking', () => {
    expect(tsx).toMatch(/createPortal\(<LayerMenu [\s\S]*?\/>, document\.body\)/)
  })
  it('sits fixed at the foot of the screen, above the home indicator, over the top bar and the dock', () => {
    const menu = rule('.ltl__menu')
    expect(menu).toMatch(/position: fixed;/)
    expect(menu).toMatch(/bottom: calc\(var\(--safe-bottom, 0px\) \+ 8px\);/)
    expect(menu).not.toMatch(/bottom: calc\(100%/)
    expect(menu).toMatch(/grid-auto-flow: column;/)
    const z = Number(menu.match(/z-index: (\d+);/)?.[1] ?? 0)
    for (const other of ['.lmark', '.lmark__card']) expect(z).toBeGreaterThan(Number(rule(other).match(/z-index: (\d+);/)?.[1] ?? 99))
  })
  it('each item stays a finger high', () => {
    expect(rule('.ltl__item')).toMatch(/min-height: 44px;/)
  })
})
