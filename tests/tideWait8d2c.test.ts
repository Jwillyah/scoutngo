import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { tideStationLine } from '../src/lib/planChips.ts'
import type { TideInfo } from '../src/lib/useTide.ts'

/*
 * SIMPLE-8d-2c 1 (Jwilly, 22 Dec): "any Tide tile that's still 'Asking for
 * the tide…' after 5 s, or has no station, says 'No tide station nearby'".
 * The gate's abroad audit, 21 Dec 22:50: "Bali: the surf page still says
 * "Asking for the tide…" after 8 s". Outside the US useTide answers at once
 * with { status: 'unavailable', reason: 'Tide: no station data here' }, and
 * the day view's Tide tile asked tideNoneWords with reason: false, so it got
 * its waiting words back, for ever.
 */

/* NOAA never answers: the station list is asked and nothing comes back. */
vi.mock('../src/lib/noaa.ts', async (orig) => ({ ...(await orig<object>()), fetchStations: () => new Promise(() => {}) }))

const { clearTides, NO_TIDE_STATION, TIDE_WAIT_MS, tideAnswer, tideNoneWords, tideOutsideUs, tideWaited, useTide } = await import('../src/lib/useTide.ts')

const BALI = { lat: -8.72, lon: 115.17 }
const SANDBRIDGE = { lat: 36.72, lon: -75.94 }
const DAY = new Date('2026-12-22T15:00:00Z')
const ASKING = { waiting: 'Asking for the tide…', reason: false }

afterEach(() => {
  vi.useRealTimers()
  clearTides()
})

describe('no tide station: the one wording, on every screen', () => {
  it('Bali (outside the US): "No tide station nearby", never the waiting words', () => {
    const bali = tideOutsideUs(BALI.lat, BALI.lon)!
    expect(bali.status).toBe('unavailable')
    expect(tideNoneWords(bali, ASKING)).toBe(NO_TIDE_STATION)
    expect(tideNoneWords(bali, { waiting: 'Waiting for NOAA.' })).toBe(NO_TIDE_STATION)
    expect(tideNoneWords(bali, { waiting: '' })).toBe(NO_TIDE_STATION)
    /* The plan strip too. */
    expect(tideStationLine(bali)).toBe(NO_TIDE_STATION)
  })
  it('a NOAA failure where a reason is asked for still says its reason; not asked, the waiting words until the wait has passed', () => {
    const down: TideInfo = { status: 'unavailable', reason: 'NOAA did not answer.' }
    expect(tideNoneWords(down, { waiting: 'Waiting for NOAA.' })).toBe('NOAA did not answer.')
    expect(tideNoneWords(down, ASKING)).toBe('Asking for the tide…')
    expect(tideNoneWords({ ...down, waited: true }, ASKING)).toBe(NO_TIDE_STATION)
    expect(tideNoneWords({ status: 'loading' }, ASKING)).toBe('Asking for the tide…')
    expect(tideNoneWords({ status: 'loading', waited: true }, ASKING)).toBe(NO_TIDE_STATION)
    expect(tideStationLine({ status: 'loading' })).toBeNull()
    expect(tideStationLine({ status: 'loading', waited: true })).toBe(NO_TIDE_STATION)
  })
})

describe('the 5 s wait: one timer per spot, for every screen', () => {
  const Words = () => createElement('p', null, tideNoneWords(useTide(SANDBRIDGE, DAY), ASKING))
  it('still asking at 4.999 s says the waiting words; at 5 s "No tide station nearby"', () => {
    vi.useFakeTimers()
    expect(TIDE_WAIT_MS).toBe(5000)
    void tideAnswer(SANDBRIDGE, DAY)
    expect(renderToStaticMarkup(createElement(Words))).toBe('<p>Asking for the tide…</p>')
    vi.advanceTimersByTime(TIDE_WAIT_MS - 1)
    expect(renderToStaticMarkup(createElement(Words))).toBe('<p>Asking for the tide…</p>')
    vi.advanceTimersByTime(1)
    expect(renderToStaticMarkup(createElement(Words))).toBe(`<p>${NO_TIDE_STATION}</p>`)
    /* A second screen mounted later reads the same answer: no timer of its own. */
    expect(renderToStaticMarkup(createElement('div', null, createElement(Words), createElement(Words)))).toBe(`<div><p>${NO_TIDE_STATION}</p><p>${NO_TIDE_STATION}</p></div>`)
  })
  it('only a wait is a wait: an answer is never "waited"', () => {
    expect(tideWaited({ status: 'no-station', nearestKm: 80, nearestName: 'X' })).toBe(false)
  })
})
