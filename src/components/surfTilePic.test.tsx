import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BarsPic } from './HomePics.tsx'

/* SIMPLE-5 addendum 3, D1.1: the Surf tile's bars by quality (the Surf page's colours) and ONE height label, no gridlines. */
describe('the Surf tile\'s picture', () => {
  it('the picture: each bar its quality\'s class, the one label, no gridlines', () => {
    const h = renderToStaticMarkup((<BarsPic {...{ values: [{ v: 1, on: false, tone: 'small' }, { v: 2, on: true, tone: 'fun' }, { v: 3, on: true, tone: 'firing' }], floor: 3, tone: 'surf', scale: { top: 3, label: '3 ft' }, ticks: [{ x: 0, text: 'now', tone: 'now' }, { x: 0.33, text: '11a' }, { x: 0.66, text: '4p' }] }} />))
    expect([...h.matchAll(/hpic__bar hpic__bar--(\w+)/g)].map((m) => m[1])).toEqual(['small', 'fun', 'firing'])
    expect(h).toMatch(/<span class="hpic__scale num" data-scale="true">3 ft<\/span>/)
    expect(h).not.toMatch(/grid/)
  })
})
