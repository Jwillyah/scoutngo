import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * THE WEATHER TILE ON A SMALL SCREEN (SIMPLE-8d-2c, 3; 22 Dec, 320 px: "WEATHER" ran into the strip's "Now",
 * "H 59° · L 59°" into the first hour's "59°"). Six 34 px slots and the 8 px gap left the number's column
 * 48 px of a 288 px tile. A tile whose content box is under 300 px (a screen under 360 px) shows five slots,
 * read from the tile's own width by a container query (src/styles/home-tiles.css). These are the sums the CSS
 * makes; scripts/audit-home-fit.mjs (OVERLAP) measures the words on screen.
 */
const css = readFileSync('src/styles/home-tiles.css', 'utf8')
const px = (re: RegExp) => {
  const m = re.exec(css)
  if (m === null) throw new Error(`not in home-tiles.css: ${re}`)
  return Number(m[1])
}
const SLOT = px(/\.hwtile \{\s*--hslot: (\d+)px;/)
const GAP = px(/\.hwtile \{[^}]*column-gap: (\d+)px;/)
const PAD = px(/\.hwtile \{[^}]*padding: \d+px (\d+)px \d+px \d+px;/) + px(/\.hwtile \{[^}]*padding: \d+px \d+px \d+px (\d+)px;/)
const BORDER = 2 * px(/\.hwtile \{[^}]*border: (\d+)px solid/)
const GUTTERS = 2 * px(/\.homep \{[^}]*padding-inline: (\d+)px;/)
const narrow = /@container hwtile \(max-width: ([\d.]+)px\) \{\s*\.hwtile__strip \{\s*width: calc\((\d) \* var\(--hslot\)\);/.exec(css)
/** The tile's content box and the number's column on a screen `w` px wide, with the slots the CSS gives it. */
const tile = (w: number) => {
  const box = w - GUTTERS - PAD - BORDER
  const slots = narrow !== null && box <= Number(narrow[1]) ? Number(narrow[2]) : 6
  return { box, slots, main: box - GAP - slots * SLOT }
}

describe('the Weather tile on a small screen', () => {
  it('reads its own width: the tile is the container, five slots under 300 px', () => {
    expect(css).toMatch(/\.hwtile \{\s*container: hwtile \/ inline-size;/)
    expect(narrow).not.toBeNull()
    expect(Number(narrow![2])).toBe(5)
  })

  it('320 px: five slots, the number 82 px (48 before)', () => {
    expect(tile(320)).toEqual({ box: 260, slots: 5, main: 82 })
    expect(260 - GAP - 6 * SLOT).toBe(48)
  })

  it('360 px and wider keep six slots', () => {
    for (const w of [360, 375, 390, 412]) expect(tile(w).slots, `${w} px`).toBe(6)
    expect(tile(359).slots).toBe(5)
  })

  it('every screen from 320 px leaves the number 80 px or more', () => {
    for (let w = 320; w <= 430; w += 1) expect(tile(w).main, `${w} px`).toBeGreaterThanOrEqual(80)
  })
})
