import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { limitLabelSide, placeTicks, tickWidth, ticksOverlap, TICK_ROW_PX } from '../src/core/tileTicks.ts'

/*
 * THE HOME TILES' PICTURE WORDS (Batch SIMPLE-4, Section 5.7; field, 30 Nov:
 * the Fish tile's "now" on "12:01p", the Drone tile's "limit 23" cut off).
 * The old rule put each word at its x, centred, the first 15% held to the
 * left edge: "now" at 0 and a tide turn at 0.04 both started at the left.
 */
const FISH = [
  { x: 0, text: 'now', tone: 'now' },
  { x: 0.04, text: '12:01p', tone: 'tide' },
  { x: 1, text: '6p' },
]

describe('the words under a tile picture', () => {
  it('the 30 Nov Fish tile: "now" and "12:01p" no longer share the row', () => {
    const p = placeTicks(FISH)
    expect(p.map((x) => x.tick.text)).toEqual(['now', '12:01p', '6p'])
    expect(ticksOverlap(p)).toBe(false)
    /* "now" stays at the start; the turn moves just clear of it. */
    expect(p[0].left).toBe(0)
    expect(p[1].left).toBeGreaterThanOrEqual(tickWidth('now'))
  })

  it('the old rule overlapped them (the cause, measured in the same units)', () => {
    const oldLeft = (x: number, text: string) => (x < 0.15 ? x : x > 0.85 ? x - tickWidth(text) : x - tickWidth(text) / 2)
    const old = FISH.map((t) => ({ tick: t, left: oldLeft(t.x, t.text) }))
    expect(ticksOverlap(old)).toBe(true)
  })

  it('a word that cannot move clear within a quarter of the row goes; "now" never does', () => {
    const crowded = [
      { x: 0, text: 'now', tone: 'now' },
      { x: 0.02, text: '12:01p', tone: 'tide' },
      { x: 0.05, text: '12:40p', tone: 'moon' },
      { x: 0.08, text: '1:15p' },
    ]
    const p = placeTicks(crowded)
    expect(p.some((x) => x.tick.text === 'now')).toBe(true)
    expect(p.length).toBeLessThan(crowded.length)
    expect(ticksOverlap(p)).toBe(false)
  })

  it('holds for every x on the row, at the narrowest tile and a wide one', () => {
    let looked = 0
    for (const rowPx of [TICK_ROW_PX, 220])
      for (let a = 0; a <= 1; a += 0.02)
        for (let b = 0; b <= 1; b += 0.05) {
          const p = placeTicks([{ x: 0, text: 'now', tone: 'now' }, { x: a, text: '12:01p', tone: 'tide' }, { x: b, text: '11:30p' }, { x: 1, text: '6p' }], rowPx)
          looked += 1
          expect(ticksOverlap(p, rowPx)).toBe(false)
          for (const x of p) {
            expect(x.left).toBeGreaterThanOrEqual(0)
            expect(x.left + tickWidth(x.tick.text, rowPx)).toBeLessThanOrEqual(1 + 1e-9)
          }
        }
    /* Assert the precondition: the sweep looked. */
    expect(looked).toBeGreaterThan(1000)
  })
})

describe('the drone limit line’s words', () => {
  it('sit on the side with room: under the line in the top half, over it in the bottom half', () => {
    expect(limitLabelSide(0.85)).toBe('below')
    expect(limitLabelSide(0.5)).toBe('above')
    expect(limitLabelSide(0.2)).toBe('above')
  })

  /* SIMPLE-8 (9 Dec): the words left the drawing for the row above it, at its right end (src/components/homePicsWords.test.tsx draws the 30 Nov tile; scripts/audit-home-fit.mjs fails any word on a bar). */
  it('the CSS puts the words at the right end of the row above the drawing, not placed inside it', () => {
    const css = readFileSync('src/styles/home-tiles.css', 'utf8')
    expect(css).toMatch(/\.hpic__limitt \{\s*flex: none;\s*margin-left: auto;/)
    expect(css).not.toMatch(/\.hpic__limitt\[data-side=/)
    expect(css.slice(css.indexOf('.hpic__limitt {'), css.indexOf('}', css.indexOf('.hpic__limitt {')))).not.toMatch(/position: absolute/)
  })
})
