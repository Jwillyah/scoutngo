import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { fitWords, hasShortForm, lineFitsRow, skyLookPiece } from '../src/core/tileLineFit.ts'

/*
 * SIMPLE-8d-2b, 5 (Jwilly, 21 Dec): on the iPhone SE the Sky tile's
 * "sunset 5:05p · look WSW" took two rows and left the arc 10.5 px. Where the
 * whole line does not fit the tile's one row it says "sunset 5:05p · WSW".
 * The rule is the tile's width against the words', never a device name; the
 * browser half is scripts/audit-home-fit.mjs (the lines, the 12 px arc).
 */
describe('SIMPLE-8d-2b, 5: a tile line says its short words where the whole ones do not fit', () => {
  const sky = [{ text: 'sunset 5:05p' }, skyLookPiece('WSW')]

  it('the Sky line: whole where it fits, "· WSW" where it does not, never anything else dropped', () => {
    expect(fitWords(sky, true).join('')).toBe('sunset 5:05p · look WSW')
    expect(fitWords(sky, false).join('')).toBe('sunset 5:05p · WSW')
    expect(hasShortForm(sky)).toBe(true)
    /* A line with no short form says the same at any width and is never measured. */
    const tide = [{ text: 'high 4:12p' }, { text: ' · falling' }]
    expect(hasShortForm(tide)).toBe(false)
    expect(fitWords(tide, false)).toEqual(fitWords(tide, true))
  })

  it('fits is the words\' width against the box\'s, with half a pixel for layout', () => {
    expect(lineFitsRow(140, 150)).toBe(true)
    expect(lineFitsRow(150.4, 150)).toBe(true)
    expect(lineFitsRow(151, 150)).toBe(false)
    /* A box not laid out keeps the whole words: nothing is shortened on a guess. */
    expect(lineFitsRow(500, 0)).toBe(true)
    expect(lineFitsRow(Number.NaN, 150)).toBe(true)
  })

  it('the rule names no device: no viewport width or phone in the rule or in the Tile that uses it', () => {
    const core = readFileSync('src/core/tileLineFit.ts', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(core).not.toMatch(/innerWidth|matchMedia|375|320|iPhone|userAgent/)
    const tile = readFileSync('src/components/TileHome.tsx', 'utf8')
    const body = tile.slice(tile.indexOf('function TileLine('), tile.indexOf('function Skel('))
    expect(body).toMatch(/lineFitsRow\(ctx\.measureText\(whole\)\.width, box\)/)
    expect(body).not.toMatch(/innerWidth|matchMedia|375|iPhone/)
    /* The Sky tile's look piece comes from the rule's own words. */
    expect(tile).toMatch(/skyLookPiece\(compassPoint\(c\.lookDeg\)\)/)
  })
})
