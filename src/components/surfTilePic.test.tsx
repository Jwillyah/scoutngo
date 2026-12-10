import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BarsPic } from './HomePics.tsx'
import { surfScale, SURF_TILE_MIN_HOURS, surfTileSpan } from '../core/surfTileSpan.ts'
import { daylightAt } from '../lib/surfTapIn.ts'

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
  it('the one height label, then the window\'s words, on the row above the drawing; the time words below (SIMPLE-8, 1.1)', () => {
    const h = pic(0.9)
    const top = h.indexOf('class="hpic__top hpic__top--window"')
    const scale = h.indexOf('data-scale')
    const words = h.indexOf('data-window-words')
    const draw = h.indexOf('class="hpic__draw"')
    const ticks = h.indexOf('class="hpic__ticks"')
    expect(top).toBeGreaterThan(-1)
    expect(top).toBeLessThan(scale)
    expect(scale).toBeLessThan(words)
    expect(words).toBeLessThan(draw)
    expect(draw).toBeLessThan(ticks)
    expect((h.match(/data-scale/g) ?? []).length).toBe(1)
  })
  it('at the right edge the words are held inside the row: shifted back by their own share', () => {
    expect(pic(0.9)).toMatch(/left:90\.0%;transform:translateX\(-90\.0%\)/)
    expect(pic(0)).toMatch(/left:0\.0%;transform:translateX\(-0\.0%\)/)
  })
  it('no window: the row holds the height label alone; no scale and no window, no row', () => {
    const h = renderToStaticMarkup(<BarsPic values={[{ v: 1, on: false }]} floor={3} tone="surf" scale={{ top: 3, label: '3 ft' }} ticks={[]} />)
    expect(h.indexOf('hpic__top')).toBeGreaterThan(-1)
    expect(h.indexOf('hpic__top')).toBeLessThan(h.indexOf('data-scale'))
    expect(h.indexOf('data-scale')).toBeLessThan(h.indexOf('class="hpic__draw"'))
    expect(h).not.toMatch(/data-window-words/)
    expect(renderToStaticMarkup(<BarsPic values={[{ v: 1, on: false }]} floor={3} tone="surf" ticks={[]} />)).not.toMatch(/hpic__top/)
  })
})

/* SIMPLE-8, 1.1 (8 Dec 3:42 PM: the Drone tile's "10 kt" on its bars): the drone's height label is on the row above the bars too, never inside the drawing. */
describe('the Drone tile\'s height label', () => {
  /* SIMPLE-8 (9 Dec: "limit 23" over the bars at 390 x 844): the limit's words joined it on that row, at its right end (src/components/homePicsWords.test.tsx). */
  it('sits on the row above the drawing, and so do the limit\'s words', () => {
    const h = renderToStaticMarkup(<BarsPic values={[{ v: 9, on: false }, { v: 8, on: false }]} floor={0} tone="drone" limit={7} limitText="limit 7" scale={{ top: 10, label: '10 kt' }} ticks={[{ x: 0, text: 'now', tone: 'now' }]} />)
    const draw = h.indexOf('class="hpic__draw"')
    const drawEnd = h.indexOf('</svg>', draw)
    const scale = h.indexOf('data-scale')
    expect(scale).toBeGreaterThan(h.indexOf('class="hpic__top hpic__top--window"'))
    expect(scale).toBeLessThan(draw)
    expect(drawEnd).toBeGreaterThan(draw)
    expect(h.indexOf('hpic__limitt')).toBeGreaterThan(scale)
    expect(h.indexOf('hpic__limitt')).toBeLessThan(draw)
    expect((h.match(/data-scale/g) ?? []).length).toBe(1)
  })
})

/* SIMPLE-8, 1.1 (8 Dec 3:42 PM, 1st Street Jetty: "one solid green block"): the marks the tile draws at that minute. */
describe('the Surf tile at 3:42 PM, an hour before dark', () => {
  const HOUR = 3_600_000
  const half = Array.from({ length: 48 }, (_, i) => ({ at: new Date(Date.parse('2026-12-08T12:30:00Z') + i * HOUR), ft: 2 + (i % 3) * 0.4, tone: i % 2 === 0 ? 'q3' : 'q4' }))
  const span = surfTileSpan(half, new Date('2026-12-08T20:42:00Z'), daylightAt({ lat: 36.8318, lon: -75.9678 }))
  const h = renderToStaticMarkup(<BarsPic values={span.map((x) => ({ v: x.ft, on: true, tone: x.tone }))} floor={3} tone="surf" scale={surfScale(span.map((x) => x.ft), 2)} ticks={[]} />)
  const widths = [...h.matchAll(/<rect [^>]*width="([\d.]+)"[^>]*class="hpic__bar/g)].map((m) => Number(m[1]))
  it('hourly bars, one per daylight hour, none wider than a third of the drawing (the block was 157 of 160)', () => {
    expect(widths.length).toBe(span.length)
    expect(widths.length).toBeGreaterThanOrEqual(SURF_TILE_MIN_HOURS)
    expect(Math.max(...widths)).toBeLessThan(160 / 3)
  })
  it('each bar its quality\'s colour, and the height label off the bars', () => {
    expect([...h.matchAll(/hpic__bar hpic__bar--(q\d)/g)].map((m) => m[1])).toEqual(span.map((x) => x.tone))
    expect(h.indexOf('data-scale')).toBeLessThan(h.indexOf('class="hpic__draw"'))
  })
})
