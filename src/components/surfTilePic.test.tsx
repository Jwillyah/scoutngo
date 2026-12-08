import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BarsPic } from './HomePics.tsx'

/* SIMPLE-5 addendum 3, D1.1: the Surf tile's bars by quality (the Surf page's colours) and ONE height label, no gridlines. */
describe('the Surf tile\'s picture', () => {
  it('the picture: each bar its quality\'s class, the one label, no gridlines', () => {
    const h = renderToStaticMarkup((<BarsPic {...{ values: [{ v: 1, on: false, tone: 'q2' }, { v: 2, on: true, tone: 'q4' }, { v: 3, on: true, tone: 'q5' }], floor: 3, tone: 'surf', scale: { top: 3, label: '3 ft' }, ticks: [{ x: 0, text: 'now', tone: 'now' }, { x: 0.33, text: '11a' }, { x: 0.66, text: '4p' }] }} />))
    expect([...h.matchAll(/hpic__bar hpic__bar--(\w+)/g)].map((m) => m[1])).toEqual(['q2', 'q4', 'q5'])
    expect(h).toMatch(/<span class="hpic__scale num" data-scale="true">3 ft<\/span>/)
    expect(h).not.toMatch(/grid/)
  })
})

/* SIMPLE-7b, item 2 (8 Dec, 7:56 AM: "2 ft" over "clean" at the right edge). */
describe('the Surf tile\'s words never meet', () => {
  const pic = (from: number) =>
    renderToStaticMarkup(<BarsPic values={[{ v: 1, on: false, tone: 'q2' }, { v: 2, on: true, tone: 'q4' }]} floor={3} tone="surf" scale={{ top: 2, label: '2 ft' }} window={{ from, to: 1, text: 'clean → 5p' }} ticks={[{ x: 0, text: 'now', tone: 'now' }]} />)
  it('the window\'s words are on their own row above the drawing; the one height label is inside it; the time words below', () => {
    const h = pic(0.9)
    const top = h.indexOf('class="hpic__top hpic__top--window"')
    const words = h.indexOf('data-window-words')
    const draw = h.indexOf('class="hpic__draw"')
    const scale = h.indexOf('data-scale')
    const ticks = h.indexOf('class="hpic__ticks"')
    expect(top).toBeGreaterThan(-1)
    expect(top).toBeLessThan(words)
    expect(words).toBeLessThan(draw)
    expect(draw).toBeLessThan(scale)
    expect(scale).toBeLessThan(ticks)
    expect((h.match(/data-scale/g) ?? []).length).toBe(1)
  })
  it('at the right edge the words are held inside the row: shifted back by their own share', () => {
    expect(pic(0.9)).toMatch(/left:90\.0%;transform:translateX\(-90\.0%\)/)
    expect(pic(0)).toMatch(/left:0\.0%;transform:translateX\(-0\.0%\)/)
  })
  it('no window, no row', () => {
    const h = renderToStaticMarkup(<BarsPic values={[{ v: 1, on: false }]} floor={3} tone="surf" scale={{ top: 3, label: '3 ft' }} ticks={[]} />)
    expect(h).not.toMatch(/hpic__top/)
  })
})
