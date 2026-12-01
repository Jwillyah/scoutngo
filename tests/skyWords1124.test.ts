import { readFileSync } from 'node:fs'
import { getPosition, getTimes } from 'suncalc'
import { describe, expect, it } from 'vitest'
import { viewWhen } from '../src/core/bestView.ts'
import { CLOUD_LAYER_NAME } from '../src/core/cloudLayerName.ts'
import { LAYER_WORD } from '../src/core/skyColour.ts'
import { AFTERGLOW_HEAD, AFTERGLOW_LINE, afterglowNow, clearsWords } from '../src/core/skyNowWords.ts'
import { SKY_TAB_LABEL } from '../src/core/skyTabs.ts'
import { formatClock } from '../src/core/timezone.ts'

/*
 * SKY WORDS (Batch SIMPLE-4, Section 4.3). The field case: 24 Nov 2026 at
 * Atlantic Park, Virginia Beach, sunset. The Now line said "Nothing special
 * now" under a sky pink overhead. The archived forecast for that evening
 * (tests/data/wx-2026-11-21-24-vb/open-meteo-beach.json) has the high layer
 * at 100% and no low cloud.
 */
const VB = { lat: 36.851, lon: -75.98 }
const TZ = 'America/New_York'
const clock = (d: Date) => formatClock(d, TZ)
const wx = JSON.parse(readFileSync(new URL('./data/wx-2026-11-21-24-vb/open-meteo-beach.json', import.meta.url), 'utf8')) as {
  payload: { hourly: { time: string[]; cloud_cover_mid: number[]; cloud_cover_high: number[]; cloud_cover_low: number[] } }
}
const hour = (iso: string) => {
  const h = wx.payload.hourly
  const i = h.time.indexOf(iso)
  return { low: h.cloud_cover_low[i], mid: h.cloud_cover_mid[i], high: h.cloud_cover_high[i] }
}

describe('24 Nov, 15 minutes after sunset: "Afterglow now · pink overhead"', () => {
  const sunset = getTimes(new Date('2026-11-24T17:00:00Z'), VB.lat, VB.lon).sunset as Date
  const now = new Date(sunset.getTime() + 15 * 60_000)
  const sunAltDeg = getPosition(now, VB.lat, VB.lon).altitude
  const model = hour('2026-11-24T22:00')
  it('the fixture is the case: the sun in civil twilight, a high deck over you, no low cloud', () => {
    expect(sunAltDeg).toBeLessThan(0)
    expect(sunAltDeg).toBeGreaterThan(-6)
    expect(model.high).toBe(100)
    expect(model.low).toBe(0)
  })
  it('with the models lighting the deck, the line names the afterglow, whatever the call said', () => {
    for (const call of ['Go', 'Maybe', 'Skip', null]) {
      const g = afterglowNow({ sunAltDeg, stationDeck: null, model, call, afterglowFires: false, layerFires: true })
      expect(g).toEqual({ head: AFTERGLOW_HEAD, line: AFTERGLOW_LINE })
    }
  })
  it('a Go or a Maybe lights it on its own', () => {
    expect(afterglowNow({ sunAltDeg, stationDeck: null, model, call: 'Maybe', afterglowFires: null })).not.toBeNull()
  })
  it('a deck nobody says is lit is never called pink', () => {
    expect(afterglowNow({ sunAltDeg, stationDeck: null, model, call: 'Skip', afterglowFires: false, layerFires: false })).toBeNull()
  })
  it('a fresh station with no broken deck speaks for the sky: no deck, no pink', () => {
    expect(afterglowNow({ sunAltDeg, stationDeck: false, model, call: 'Go', afterglowFires: true })).toBeNull()
  })
  it('only in the afterglow\'s light: not with the sun up, not after civil dusk', () => {
    expect(afterglowNow({ sunAltDeg: 2, stationDeck: true, model, call: 'Go', afterglowFires: true })).toBeNull()
    expect(afterglowNow({ sunAltDeg: -7, stationDeck: true, model, call: 'Go', afterglowFires: true })).toBeNull()
  })
})

describe('never "clears ~5:16" at 5:16', () => {
  const event = new Date('2026-11-24T23:00:00Z')
  const at516 = new Date('2026-11-24T22:16:00Z')
  it('a clearing at now (the models already clear) is not said', () => {
    expect(clock(at516)).toBe('5:16 PM')
    expect(clearsWords(at516, event, at516, clock)).toBeNull()
    expect(clearsWords(new Date(at516.getTime() + 30_000), event, at516, clock)).toBeNull()
  })
  it('a clearing ahead and before the event is', () => {
    expect(clearsWords(new Date('2026-11-24T22:30:00Z'), event, at516, clock)).toBe('clears ~5:30 PM')
  })
  it('a clearing past or at the event is not', () => {
    expect(clearsWords(event, event, at516, clock)).toBeNull()
    expect(clearsWords(null, event, at516, clock)).toBeNull()
  })
})

describe('the tabs and the day words', () => {
  it('the pills are fixed: no "Tmrw PM", no "Tonight"', () => {
    expect(Object.values(SKY_TAB_LABEL)).toEqual(['Now', 'Sunrise', 'Sunset', 'Night'])
  })
  it('"tonight" never on a sunrise: the best view says "at sunrise" for a rising sun', () => {
    const rise = getTimes(new Date('2026-11-25T17:00:00Z'), VB.lat, VB.lon).sunrise as Date
    const set = getTimes(new Date('2026-11-25T17:00:00Z'), VB.lat, VB.lon).sunset as Date
    expect(viewWhen(getPosition(rise, VB.lat, VB.lon).azimuth)).toBe('at sunrise')
    expect(viewWhen(getPosition(set, VB.lat, VB.lon).azimuth)).toBe('at sunset')
    expect(viewWhen(getPosition(rise, VB.lat, VB.lon).azimuth)).not.toMatch(/tonight/)
  })
})

describe('a layer is named by height, one name everywhere', () => {
  it('the models\' bands say the same words as the height rule, and never "cirrus"', () => {
    expect(LAYER_WORD).toEqual(CLOUD_LAYER_NAME)
    for (const w of Object.values(LAYER_WORD)) expect(w).not.toMatch(/cirrus/)
  })
})
