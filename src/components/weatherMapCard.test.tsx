import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { WeatherChips, WeatherMapCard } from './WeatherMapV3.tsx'
import { LayerMarker } from './LayerMarker.tsx'
import { rangeSpan, sourceTag, type MapLayer, type MapRange } from '../core/weatherMapV3.ts'
import { WEATHER_MAP_V3 } from '../config/flags.ts'

/*
 * SIMPLE-8c, 1 and 5: THE ONE BOTTOM CARD, the same for all three layers
 * (boards docs/mockups/map3r.png, map3w.png, map3x.png): Play, the big time,
 * one tag (green LIVE for real data, blue FORECAST for the model's, never
 * both), Live · 24 h · 3 days, one slider with its labelled ticks, the
 * layer's scale; the chip row; the bubble a door to the layer's page.
 */
const NY = 'America/New_York'
const NOW = Date.parse('2026-12-10T18:34:00Z')

const card = (layer: MapLayer, range: MapRange, live: boolean) => {
  const tag = sourceTag({ layer, range, radarFrame: live ? 'radar' : 'nowcast', stationNow: live, satellite: live })
  const stops = layer === 'radar' && range === 'live' ? [NOW - 3_600_000, NOW - 600_000, NOW + 1_800_000] : null
  return renderToStaticMarkup(<WeatherMapCard layer={layer} range={range} onRange={() => {}} span={rangeSpan(range, NOW, NY)} at={NOW} now={NOW} timeZone={NY} onAt={() => {}} stops={stops} tag={tag} windUnit="kt" />)
}

describe('the flag', () => {
  it('the Weather map is the map-first screen (the old bar hidden behind WEATHER_MAP_V3, kept)', () => {
    expect(WEATHER_MAP_V3).toBe(true)
  })
})

describe('one card, every layer x every range', () => {
  for (const layer of ['wind', 'radar', 'clouds'] as const)
    for (const range of ['live', '24h', '3d', '7d'] as const)
      for (const live of [true, false])
        it(`${layer} · ${range} · ${live ? 'real data' : 'model'}: Play, the time, ONE tag, the four ranges, the slider and its ticks`, () => {
          const h = card(layer, range, live)
          expect(h).toContain('data-play')
          expect(h).toMatch(/data-map-time[^>]*>Now 1:34p</)
          const tags = [...h.matchAll(/class="wmap-tag wmap-tag--(\w+)"[^>]*>([^<]+)</g)]
          expect(tags.length).toBe(1)
          expect(/LIVE/.test(tags[0][2]) && /FORECAST/.test(tags[0][2])).toBe(false)
          expect(tags[0][1] === 'live').toBe(/LIVE/.test(tags[0][2]))
          expect([...h.matchAll(/data-range-pick="(\w+)"/g)].map((m) => m[1])).toEqual(['live', '24h', '3d', '7d'])
          expect(h).toMatch(new RegExp(`data-range-pick="${range}"[^>]*aria-checked="true"|aria-checked="true"[^>]*data-range-pick="${range}"`))
          const ticks = [...h.matchAll(/class="wmap-tick" data-align="(\w+)"/g)].map((m) => m[1])
          expect(ticks.length).toBeGreaterThanOrEqual(4)
          expect(ticks.length).toBeLessThanOrEqual(5)
          /* The end ticks hang inward: never cut at the slider's ends. */
          expect(ticks[0]).toBe('start')
          expect(ticks[ticks.length - 1]).toBe('end')
          expect(h).toContain(`data-tag="${tags[0][1]}"`)
        })
  it('Rain on Live shows the RADAR tag on a scan; on 24 h and 3 days FORECAST, never both', () => {
    expect(card('radar', 'live', true)).toContain('>RADAR · LIVE<')
    expect(card('radar', '24h', true)).toContain('>FORECAST<')
    expect(card('radar', '24h', true)).not.toContain('RADAR')
    expect(card('radar', '3d', true)).toContain('>FORECAST<')
  })
  it('the scales: wind in kt 0 to 35+, rain light to heavy (the radar\'s live, the forecast\'s blue), none on clouds', () => {
    const w = card('wind', '24h', false)
    expect([...w.matchAll(/data-align="\w+">(\d+\+?)</g)].map((m) => m[1])).toEqual(['0', '5', '10', '15', '20', '25', '30', '35+'])
    expect(card('radar', 'live', true)).toContain('data-scale="radar"')
    expect(card('radar', '24h', false)).toContain('data-scale="forecast-rain"')
    expect(card('clouds', '24h', false)).not.toContain('data-scale')
  })
  it('Live rain carries its frames for the audits, and the time on show', () => {
    const h = card('radar', 'live', true)
    expect(h).toContain('data-radar-frames="3"')
    expect(h).toContain(`data-radar-frame="${new Date(NOW).toISOString()}"`)
  })
})

describe('the chip row (1.2): Wind · Rain · Clouds, one on', () => {
  it('three radios, the layer on', () => {
    const h = renderToStaticMarkup(<WeatherChips layer="radar" onPick={() => {}} />)
    expect([...h.matchAll(/data-layer-pick="(\w+)">(\w+)</g)].map((m) => `${m[1]}:${m[2]}`)).toEqual(['wind:Wind', 'radar:Rain', 'clouds:Clouds'])
    expect(h).toMatch(/aria-checked="true"[^>]*data-layer-pick="radar"/)
  })
  it('with its Off (gate 11 Dec: the plain map\'s only door from the Weather map), a fourth chip, never on', () => {
    const h = renderToStaticMarkup(<WeatherChips layer="wind" onPick={() => {}} onOff={() => {}} />)
    expect([...h.matchAll(/data-layer-pick="(\w+)"/g)].map((m) => m[1])).toEqual(['wind', 'radar', 'clouds', 'off'])
    expect(h).toMatch(/aria-checked="false"[^>]*data-layer-pick="off"/)
  })
})

describe('the bubble (1.4): two plain lines, the dot-and-ring marker, a tap the layer\'s page', () => {
  it('a button with the answer first, never percentages for clouds', () => {
    const h = renderToStaticMarkup(<LayerMarker map={null} at={{ lat: 36.85, lon: -75.98 }} lines={['Overcast', 'high + mid cloud · sun hidden']} layer="clouds" atSpot onOpen={() => {}} />)
    expect(h).toContain('lmark--dot')
    expect(h).toContain('data-bubble="clouds"')
    expect(h).toMatch(/<button[^>]*class="lmark__open"/)
    expect(h).toContain('Open the Sky page')
    expect(h).not.toMatch(/%/)
  })
  it('without a door, the readout card as before', () => {
    const h = renderToStaticMarkup(<LayerMarker map={null} at={{ lat: 36.85, lon: -75.98 }} lines={['62% cloud']} layer="clouds" atSpot />)
    expect(h).not.toContain('lmark__open')
    expect(h).toContain('data-marker-readout="clouds"')
  })
})

/* SIMPLE-8d-2, 2: 7 days, its last four days hatched and written "less sure"; 1 (two maps rule): Off is a chip that can be the one checked. */
describe('7 days on the card, and Off checked in place', () => {
  it('7 days: the hatch starts at day 4 (72 of 168 h) and "less sure" is written under it; no other range has it', () => {
    const h = card('wind', '7d', false)
    expect(h).toMatch(/data-less-sure-x="0\.429"/)
    expect(h).toMatch(/data-less-sure[^>]*>less sure</)
    for (const r of ['live', '24h', '3d'] as const) expect(card('wind', r, false)).not.toContain('less sure')
  })
  it('the chip row with Off picked: Off is the one checked chip, the layers none', () => {
    const h = renderToStaticMarkup(<WeatherChips layer="off" onPick={() => {}} onOff={() => {}} />)
    expect([...h.matchAll(/aria-checked="true"[^>]*data-layer-pick="(\w+)"/g)].map((m) => m[1])).toEqual(['off'])
    const on = renderToStaticMarkup(<WeatherChips layer="radar" onPick={() => {}} onOff={() => {}} />)
    expect([...on.matchAll(/aria-checked="true"[^>]*data-layer-pick="(\w+)"/g)].map((m) => m[1])).toEqual(['radar'])
  })
})
