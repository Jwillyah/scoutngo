import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Ticks } from './HomePics.tsx'

/*
 * SIMPLE-8c, 0 (the Drone tile's "7p"). placeTicks puts the last hour's word
 * against the row's end by a 12 px estimate of its width; at the largest text
 * the word is wider and ran 2 px past the picture's right edge (390 x 844 home
 * screen, root 20 px: "2a" right 363, picture right 361), cut by its overflow.
 * A word placed against the end is held by its right edge now.
 */
const html = (ticks: Parameters<typeof Ticks>[0]['ticks']) => renderToStaticMarkup(<Ticks ticks={ticks} />)

describe('a time word at the end of a picture is held by its right edge', () => {
  it('the Drone tile\'s "now" … "7p": "7p" is right-anchored at 100%, "now" left-anchored at 0', () => {
    const out = html([
      { x: 0, text: 'now', tone: 'now' },
      { x: 1, text: '7p' },
    ])
    expect(out).toMatch(/data-anchor="start" style="left:0\.0%">now</)
    expect(out).toMatch(/data-anchor="end" style="left:100%">7p</)
  })

  it('a word in the middle keeps its own place', () => {
    const out = html([
      { x: 0, text: 'now', tone: 'now' },
      { x: 0.5, text: '3p' },
    ])
    expect(out).toMatch(/data-anchor="start" style="left:\d+\.\d%">3p</)
    expect(out).not.toContain('data-anchor="end"')
  })
})
