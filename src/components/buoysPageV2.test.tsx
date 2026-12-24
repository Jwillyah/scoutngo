import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { beachFactorAt } from '../core/beachFactor.ts'
import { buoyFaceFt } from '../core/spotSkill.ts'
import { nearestBuoys, type OkBuoyReading } from '../lib/buoy.ts'
import { travelWords } from '../lib/buoyPageWords.ts'
import type { Hourly } from '../lib/tideSheetData.ts'
import { DEFAULT_UNITS } from '../lib/units.ts'
import { BuoysBody, BuoysHow } from './BuoysPageV2.tsx'

/*
 * THE BUOYS PAGE v2 (Batch N, Section 4; board docs/mockups/Detail2B.png) at
 * the Virginia Beach pier, from NDBC's files as published on 2 Nov 2026, and
 * a marine forecast fixture (not an observation) for the comparison line.
 * tests/swellTravel.test.ts holds LATEST to the files themselves.
 */
const PIER = { lat: 36.8436, lon: -75.9713 }
const TZ = 'America/New_York'
/* The page's clock: 34 min after 44099's newest line. */
const NOW = new Date('2026-11-02T17:30:00Z')
const UNITS = { ...DEFAULT_UNITS, clock: 12 as const }

/* The newest line of each file in tests/data/ndbc-2026-11-02/<id>.txt: time, WVHT, DPD, MWD. */
const LATEST: Record<string, { at: string; waveM: number; periodS: number; fromDeg: number }> = {
  '44099': { at: '2026-11-02T16:56:00Z', waveM: 0.7, periodS: 8, fromDeg: 106 },
  '44100': { at: '2026-11-02T16:30:00Z', waveM: 0.9, periodS: 8, fromDeg: 95 },
  '44056': { at: '2026-11-02T16:00:00Z', waveM: 0.9, periodS: 9, fromDeg: 90 },
}

const readings: OkBuoyReading[] = nearestBuoys(PIER, 3, 100).map((buoy) => {
  const r = LATEST[buoy.id]
  return { status: 'ok' as const, buoy, at: new Date(r.at), waveM: r.waveM, periodS: r.periodS, fromDeg: r.fromDeg, split: null }
})

const marine = (waveM: number): Hourly => {
  const t0 = Date.parse('2026-11-02T12:00:00Z')
  const times = Array.from({ length: 12 }, (_, i) => t0 + i * 3_600_000)
  return { times, values: { wave_height: times.map(() => waveM) } }
}

const html = (props: Partial<Parameters<typeof BuoysBody>[0]> = {}) =>
  renderToStaticMarkup(<BuoysBody venue={PIER} placeName="Sandbridge" timeZone={TZ} units={UNITS} board={{ kind: 'data', readings }} now={NOW} marine={marine(0.7)} marineFailed={false} {...props} />)
const render = (props: Partial<Parameters<typeof BuoysBody>[0]> = {}) => html(props).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

const NEVER = /\b(safe|clear|all clear|no hazard)/i

describe('the Buoys page v2', () => {
  it('headline: Near <spot>, the buoy the forecast uses (Batch TRUTH: 44099, the nearest, not 44100\'s bigger 0.9 m), its period and direction', () => {
    /* SIMPLE-8, 3.4: the name says which buoy; never "44099" in the header. */
    expect(render()).toMatch(/^ ?Near Sandbridge Cape Henry 2\.3 ft The forecast(&#x27;|')s buoy · 8 s from the ESE /)
  })

  it('the list: each buoy and its time; a travel time only for Cape Henry (Duck’s waves head west, past the pier)', () => {
    const text = render()
    expect(text).toContain('Cape Henry 44099 2.3 ft · 8 s · from ESE water — · 11:56 AM, 34 min ago')
    expect(text).toContain('44100')
    expect(text).toContain('44056')
    expect(text.match(/to reach you/g)?.length).toBe(1)
    expect(text).toContain('~1 h 3 min to reach you')
    expect(text).toContain('Travel time from swell period and distance · National Data Buoy Center')
  })

  it('the map: a few Esri imagery tiles, a pin and a dotted path per buoy, "name buoy · height · period" pills', () => {
    const h = html()
    const tiles = h.match(/server\.arcgisonline\.com\/ArcGIS\/rest\/services\/World_Imagery\/MapServer\/tile\/\d+\/\d+\/\d+/g) ?? []
    expect(tiles.length).toBeGreaterThan(0)
    expect(tiles.length).toBeLessThanOrEqual(6)
    expect(h.match(/class="dbuoy__path[ "]/g)?.length).toBe(3)
    expect(h.match(/class="dbuoy__pin[ "]/g)?.length).toBe(3)
    expect(h.match(/dbuoy__path--off/g)?.length).toBe(2)
    /* SIMPLE-8, 3.4 leftovers (10 Dec): the pill says the buoy by name, as the rows do; never "44099 · 2.3 ft · 8 s". */
    expect(h).toContain('Duck FRF buoy · 3.0 ft · 9 s')
    expect(h).toContain('Cape Henry buoy · 2.3 ft · 8 s')
    expect(h).not.toMatch(/>\d{5} · /)
    expect(h.match(/class="dbuoy__pill"/g)?.length).toBe(3)
  })

  it('against the forecast: as forecast, smaller, bigger, and what it says when it cannot compare', () => {
    /* Batch Polish, Section 3: under half a foot apart, the numbers and no verdict. */
    expect(render()).toContain('Cape Henry 2.3 ft, forecast 2.3 ft')
    expect(render()).not.toMatch(/about as forecast|in line with/)
    /* Batch NOW, Section 2.3: the Surf page's words, "smaller than forecast" / "bigger than forecast". */
    expect(render({ marine: marine(1.2) })).toContain('Smaller than forecast · Cape Henry 2.3 ft, forecast 3.9 ft')
    expect(render({ marine: marine(0.3) })).toContain('Bigger than forecast')
    expect(render({ marine: 'inland' })).toContain('No sea forecast here to compare')
    expect(render({ marine: null, marineFailed: true })).toContain('The sea forecast didn’t load')
    const outside = { times: [Date.parse('2026-11-05T00:00:00Z')], values: { wave_height: [1] } }
    expect(render({ marine: outside })).toContain('The forecast did not say for 11:56 AM')
  })

  it('one buoy→beach number: the faces line is buoyFaceFt at the beach facing, the Surf page’s own function', () => {
    const b = readings[0]
    const ft = buoyFaceFt({ waveM: b.waveM, periodS: b.periodS, fromDeg: b.fromDeg }, 80, beachFactorAt(PIER))
    expect(ft).not.toBeNull()
    expect(render({ facing: 80 })).toContain(`Cape Henry 2.3 ft · ≈ ${(ft as number).toFixed(1)} ft at this beach`)
    /* No facing yet: no beach number, and the model's height is never called "beach". */
    expect(render()).not.toContain('at this beach')
    expect(render({ facing: 80 })).not.toMatch(/, beach \d/)
  })

  /*
   * Batch SIMPLE-7, S2.4 (7 Dec: the header's big number and the card under it
   * both said 4.9 ft): the header once, "Cape Henry 4.9 ft · ≈ 2.3 ft at this
   * beach", then the map and the list. The beach's number is buoyFaceFt's,
   * and it is said once on the page; the forecast line never says it again.
   */
  it('S2.4: the header says the buoy and the beach once, then the map, then the list', () => {
    const b = readings[0]
    const ft = (buoyFaceFt({ waveM: b.waveM, periodS: b.periodS, fromDeg: b.fromDeg }, 80, beachFactorAt(PIER)) as number).toFixed(1)
    const parts = marine(0.7)
    parts.values.swell_wave_height = parts.times.map(() => 0.5)
    parts.values.swell_wave_period = parts.times.map(() => 9)
    parts.values.swell_wave_direction = parts.times.map(() => 100)
    const h = html({ facing: 80, marine: parts })
    const head = /<div class="dbuoy__head"[^]*?<\/div>/.exec(h)?.[0] ?? ''
    const headText = head.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
    expect(headText).toContain(`Cape Henry 2.3 ft · ≈ ${ft} ft at this beach`)
    /* Once in the header: no second big number, no faces line after it. */
    expect(head.match(/dhead__big/g)).toBeNull()
    expect(headText.split('2.3 ft').length - 1).toBe(1)
    expect(headText.split(`${ft} ft`).length - 1).toBe(1)
    const text = render({ facing: 80, marine: parts })
    expect(text.split(`≈ ${ft} ft`).length - 1).toBe(1)
    /* SIMPLE-8d-2h, 5: the forecast line is the Surf page's one answer (src/lib/surfGlass.ts buoyVsForecastNow, held in src/components/surfGlass.test.tsx); with no Surf read passed, no line, never the raw model's hour beside it. */
    expect(text).not.toMatch(/forecast ≈/)
    expect(h).not.toContain('dbuoy__vs')
    /* Header, then the map, then the list. */
    const iHead = h.indexOf('dbuoy__headline')
    const iMap = h.indexOf('dbuoy__mapcard')
    const iList = h.indexOf('dbuoy__listcard')
    expect(iHead).toBeGreaterThan(-1)
    expect(iHead).toBeLessThan(iMap)
    expect(iMap).toBeLessThan(iList)
  })

  it('S2.4: chop blowing out to sea keeps the one header, the buoy and the beach', () => {
    const r0 = { ...readings[0], fromDeg: 270 }
    const text = render({ facing: 90, board: { kind: 'data', readings: [r0, ...readings.slice(1)] } })
    expect(text).toMatch(/Cape Henry 2\.3 ft · ≈ \d+\.\d ft at this beach Wind chop blowing out to sea · The forecast/)
  })

  it('no buoy: a dash and the reason, no number', () => {
    const text = render({ board: { kind: 'none', reason: 'No NDBC buoy within 150 km on this water.' } })
    expect(text).toContain('—')
    expect(text).toContain('No NDBC buoy within 150 km')
    expect(text).not.toMatch(/\d ft/)
  })

  it('SIMPLE-5 F2: one state at a time; loading, "Buoys didn’t answer · Retry", never with another', () => {
    const loading = render({ board: { kind: 'loading' } })
    expect(loading).toContain('Asking the nearest buoys…')
    expect(loading).not.toMatch(/No buoy|didn’t answer|—/)
    const h = html({ board: { kind: 'timeout' }, onRetry: () => {} })
    expect(h).toContain('data-buoy-state="timeout"')
    expect(h).toContain('data-buoy-retry')
    const timeout = h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
    expect(timeout).toContain('Buoys didn’t answer · Retry')
    expect(timeout).not.toContain('Asking')
    expect(render({ board: { kind: 'none', reason: 'Buoy 44099 reports no waves lately.' } })).not.toContain('Asking')
    expect(html().match(/data-buoy-state=/g)?.length).toBe(1)
  })

  it('SIMPLE-5 F2: every value named; what the buoy did not send is a dash, never a zero; the water with its own age', () => {
    const r0 = { ...readings[0], periodS: null, fromDeg: null, water: { at: new Date('2026-11-02T14:56:00Z'), c: 14.1 } }
    const text = render({ board: { kind: 'data', readings: [r0, ...readings.slice(1)] } })
    expect(text).toContain('2.3 ft · period — · from —')
    expect(text).toContain('water 57°F (3 h ago) · 11:56 AM, 34 min ago')
    expect(text).not.toMatch(/\b0 s\b|from N\b/)
  })

  it('metres when asked', () => {
    expect(render({ units: { ...UNITS, distance: 'm' } })).toContain('0.9 m')
  })

  it('no monospace class, and never says safe or clear, on the page or under How we got this', () => {
    expect(html()).not.toMatch(/class="[^"]*\bnum\b/)
    expect(render()).not.toMatch(NEVER)
    const how = renderToStaticMarkup(<BuoysHow venue={PIER} buoys={readings} units={UNITS} />)
    expect(how).not.toMatch(NEVER)
    expect(how).toContain('g·T / 4π')
    expect(how).toContain('45°')
    expect(how).toContain('44099')
  })

  it('travel words', () => {
    expect(travelWords(40.4)).toBe('~40 min')
    expect(travelWords(85)).toBe('~1 h 25 min')
    expect(travelWords(120)).toBe('~2 h')
  })
})

describe('SIMPLE-8, 3.2: opened from the Surf page\'s Buoy tile, at that buoy', () => {
  it('the tapped buoy\'s row is marked and named for the scroll; no focus, no mark', () => {
    const h = html({ focusId: '44100' })
    expect(h.match(/data-buoy-row="/g)?.length).toBe(3)
    expect(h).toMatch(/class="dbuoy__row dbuoy__row--focus" data-buoy-row="44100" data-buoy-focus=""/)
    expect(h.match(/data-buoy-focus/g)?.length).toBe(1)
    expect(html()).not.toContain('data-buoy-focus')
    /* A buoy not on the board: nothing marked. */
    expect(html({ focusId: '99999' })).not.toContain('data-buoy-focus')
  })
})
