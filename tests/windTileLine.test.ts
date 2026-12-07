import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { windSideWords, windTileLine } from '../src/core/homeDay.ts'

/*
 * SIMPLE-6 (found by H3's location-once flow, 6 Dec): at 390 x 664 the Wind
 * tile's "gusts 10 kt · cross-onshore" wrapped and left the arrows 3 px. The
 * side word leads and is never cut; the gusts are one piece that gives way.
 * The browser half (one row, arrows >= 12 px at 390 x 664) is
 * scripts/audit-briefing.mjs, first run.
 */
describe('the Wind tile line', () => {
  it('the side word first, whole; the gusts after it, as one piece that gives way', () => {
    expect(windTileLine('gusts 10 kt', 'cross-onshore')).toEqual([{ text: 'cross-onshore' }, { text: '· gusts 10 kt', give: true }])
  })

  it('every side word Jwilly asked for is a piece that never gives way', () => {
    for (const side of ['offshore', 'cross-offshore', 'cross-shore', 'cross-onshore', 'onshore']) {
      const line = windTileLine('gusts 22 kt', side)
      expect(line[0]).toEqual({ text: side })
      expect(line.filter((x) => x.give === true).map((x) => x.text)).toEqual(['· gusts 22 kt'])
    }
  })

  it('no side (no beach, or calm): the gusts alone, nothing to give way; nothing said: no line', () => {
    expect(windSideWords(null, 90)).toBeNull()
    expect(windTileLine('gusts 10 kt', null)).toEqual([{ text: 'gusts 10 kt' }])
    expect(windTileLine(null, 'onshore')).toEqual([{ text: 'onshore' }])
    expect(windTileLine(null, null)).toEqual([])
  })

  it('the piece that gives way goes whole to a row that is not shown: no ellipsis, no break inside a piece', () => {
    const css = readFileSync('src/styles/home-tiles.css', 'utf8')
    const rule = /\.htile__line--give\s*\{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(rule).toMatch(/flex-wrap:\s*wrap/)
    expect(rule).toMatch(/white-space:\s*nowrap/)
    expect(rule).toMatch(/overflow:\s*hidden/)
    expect(rule).toMatch(/max-height:\s*1lh/)
    expect(rule).not.toMatch(/text-overflow/)
  })
})
