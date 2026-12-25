import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { dayParts } from '../core/surfDayParts.ts'
import { advisoryDays, surfTileLine, weekStrip, type StripDayIn } from '../core/surfWeekStrip.ts'
import { clearSurfDay, peekSurfDay, askSurfDay, SURF_DAY_ASK_MS } from '../lib/surfDayAsk.ts'
import { weekPick } from '../lib/surfGlass.ts'
import type { SurfDay } from '../lib/useSurfNow.ts'
import { SurfWeekStrip } from './SurfWeekStrip.tsx'

/*
 * SIMPLE-8d-2, 3: THE HOME'S "THIS WEEK" STRIP (src/core/surfWeekStrip.ts,
 * src/components/SurfWeekStrip.tsx). A FIXTURE WEEK, NOT AN OBSERVATION: Mon
 * to Sun from 21 Dec 2026, Tuesday a 3–4 ft day that is Fair in the morning
 * and Poor after, the rest small and Poor.
 */
const TZ = 'America/New_York'
const NOW = new Date('2026-12-21T14:00:00Z')
const hours = (am: string, mid: string, pm: string) => [
  ...[5, 6, 7, 8, 9, 10].map((hour) => ({ hour, quality: am })),
  ...[11, 12, 13, 14].map((hour) => ({ hour, quality: mid })),
  ...[15, 16, 17, 18, 19, 20].map((hour) => ({ hour, quality: pm })),
]
const call = (words: string, quality: string, confidence: 'firm' | 'guess' = 'firm') => ({ words, quality, confidence })
const DATES = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']
const WEEK: StripDayIn[] = DATES.map((date, i) =>
  i === 1
    ? { date, call: call('3–4 ft', 'Fair'), centerFt: 3.5, parts: dayParts(hours('Fair', 'Poor', 'Poor')) }
    : i === 6
      ? { date, call: null, centerFt: null }
      : { date, call: call('1–2 ft', 'Poor', i > 2 ? 'guess' : 'firm'), centerFt: 1.5, parts: dayParts(hours('Poor', 'Poor', 'Poor')) },
)

describe('the strip: each day its name, size, three parts and rating word', () => {
  const s = weekStrip(WEEK)
  it('one column a day, in order, the call\'s own words', () => {
    expect(s.days.map((d) => d.name)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
    expect(s.days.map((d) => d.size)).toEqual(['1–2', '3–4', '1–2', '1–2', '1–2', '1–2', '—'])
    expect(s.days.map((d) => d.word)).toEqual(['Poor', 'Fair', 'Poor', 'Poor', 'Poor', 'Poor', ''])
    expect(s.days[1].parts).toEqual([4, 2, 2])
  })
  it('a day the forecast did not call is a dash, never a zero, and never the best', () => {
    expect(s.days[6]).toMatchObject({ size: '—', step: null, parts: [null, null, null], best: false })
  })
  it('the best day is the Surf page\'s pick (weekPick, the same bestWeekDay), outlined, with "Best: Tue morning · …" under it', () => {
    const asSurfDays = WEEK.map((d) => ({ date: d.date, call: d.call, hour: d.centerFt === null ? null : { centerFt: d.centerFt } })) as unknown as SurfDay[]
    expect(s.days.findIndex((d) => d.best)).toBe(weekPick(asSurfDays)?.index)
    expect(s.days.filter((d) => d.best).map((d) => d.date)).toEqual(['2026-12-22'])
    expect(s.bestLine).toBe('Best: Tue morning · 3–4 ft · Fair')
  })
  it('no best day, no line (every called day the same)', () => {
    const same = WEEK.map((d) => (d.call === null ? d : { ...d, call: call('1–2 ft', 'Poor'), parts: dayParts(hours('Poor', 'Poor', 'Poor')) }))
    expect(weekStrip(same).bestLine).toBeNull()
    expect(weekStrip(same).days.some((d) => d.best)).toBe(false)
  })
})

describe('NWS advisory days: marked from the alerts, never a day said clear', () => {
  const sca = { event: 'Small Craft Advisory', onset: new Date('2026-12-22T15:00:00Z'), ends: new Date('2026-12-24T05:00:00Z') }
  it('a small craft advisory Tue 10 AM to Thu 12 AM marks Tue and Wed (the spot\'s days), nothing else', () => {
    const m = advisoryDays([sca], DATES, NOW, TZ)
    expect([...m.keys()]).toEqual(['2026-12-22', '2026-12-23'])
    expect(m.get('2026-12-22')).toEqual(['Small Craft Advisory'])
  })
  it('a land alert marks no surf day; a passed one marks nothing; no end marks its first day only', () => {
    expect(advisoryDays([{ event: 'Winter Storm Warning', onset: null, ends: null }], DATES, NOW, TZ).size).toBe(0)
    expect(advisoryDays([{ ...sca, ends: new Date('2026-12-21T13:00:00Z') }], DATES, NOW, TZ).size).toBe(0)
    expect([...advisoryDays([{ event: 'High Surf Advisory', onset: null, ends: null }], DATES, NOW, TZ).keys()]).toEqual(['2026-12-21'])
  })
  /* POLISH-3 1: the "NWS" tag under the days is gone; the day's name for it is spoken, and the Surf page's day says it (src/components/SurfGlass.tsx DayView). */
  it('the strip draws no NWS tag; the marked day still says the alert to a screen reader; an unmarked day says nothing about alerts', () => {
    const h = renderToStaticMarkup(<SurfWeekStrip strip={weekStrip(WEEK, advisoryDays([sca], DATES, NOW, TZ))} onDay={() => {}} />)
    expect(h).not.toContain('data-nws')
    expect(h).not.toContain('hweek__nws')
    expect(h).not.toMatch(/>NWS</)
    expect(h).toContain('NWS: Small Craft Advisory')
    expect(h).not.toMatch(/\b(clear|safe|no advisor)/i)
  })
})

describe('the strip on the tile: tap a day, the Surf page on that day', () => {
  it('seven 44 px buttons, each naming its day and what a tap does', () => {
    const h = renderToStaticMarkup(<SurfWeekStrip strip={weekStrip(WEEK)} onDay={() => {}} />)
    expect(h.match(/<button type="button" class="hweek__day"/g)?.length).toBe(7)
    expect(h).toContain('aria-label="Tue: 3–4 ft, Fair; morning Fair, midday Poor, afternoon Poor; the best day. Open the Surf page on this day"')
    expect(h).toContain('data-best-line="true">Best: Tue morning · 3–4 ft · Fair<')
  })
  it('the ask is kept for the page to read (twice over in a strict render) until it opens; an old ask is not read', () => {
    askSurfDay('2026-12-22', 1000)
    expect(peekSurfDay(1500)).toBe('2026-12-22')
    expect(peekSurfDay(1600)).toBe('2026-12-22')
    clearSurfDay()
    expect(peekSurfDay(1700)).toBeNull()
    askSurfDay('2026-12-22', 1000)
    expect(peekSurfDay(1000 + SURF_DAY_ASK_MS + 1)).toBeNull()
    clearSurfDay()
  })
})

describe('cleanups: the tile says a thing once', () => {
  it('"Ankle high" over "ankle high · 8 s" is "8 s" (13 Dec), a size in feet keeps its body word', () => {
    expect(surfTileLine('Ankle high', 'ankle high · 8 s')).toBe('8 s')
    expect(surfTileLine('Flat', 'flat')).toBeNull()
    expect(surfTileLine('2–3 ft', 'knee to waist · 8 s')).toBe('knee to waist · 8 s')
    expect(surfTileLine(null, 'ankle high · 8 s')).toBe('ankle high · 8 s')
  })
})

/* SIMPLE-8d-2i, 6: one today mark and one best mark, whatever the NWS days (tests/galeDayB8d2i.test.ts holds the CSS to one meaning). */
describe('one today and one best on the strip', () => {
  it('Thu today, Fri best, the NWS on Thu, Fri and Sat said in words', () => {
    const call = (words: string, quality: string) => ({ words, quality, confidence: 'firm' as const })
    const dates = ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30']
    const week: StripDayIn[] = dates.map((date, i) => ({ date, call: i === 1 ? call('3–4 ft', 'Fair') : call('1–2 ft', 'Poor'), centerFt: i === 1 ? 3.5 : 1.5 }))
    const nws = new Map([dates[0], dates[1], dates[2]].map((d) => [d, ['Small Craft Advisory']]))
    const h = renderToStaticMarkup(<SurfWeekStrip strip={weekStrip(week, nws)} onDay={() => {}} />)
    expect(h.match(/data-today="true"/g)?.length).toBe(1)
    expect(h.match(/data-best="true"/g)?.length).toBe(1)
    expect(h).not.toContain('data-nws')
    expect(h).toMatch(/data-strip-day="2026-12-24" data-today="true"/)
  })
})
