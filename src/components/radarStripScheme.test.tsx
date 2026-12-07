import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { RadarStrip } from './RadarStrip.tsx'
import { radarImageTemplate, radarTemplate } from '../lib/radarLayer.ts'

/*
 * SIMPLE-6, F5 strike 1 (the abroad audit): the one Weather page's radar
 * strip printed "Failed to load resource: net::ERR_UNKNOWN_URL_SCHEME" once
 * per tile. Its radar <img> took the map's tile template, whose `rainw://`
 * scheme only MapLibre knows (addProtocol), so the browser could not load it
 * and the strip never drew the radar. Every picture in the strip is a plain
 * https address.
 */
describe('the radar strip asks the browser only for https pictures', () => {
  const radar = { scanAt: new Date('2026-12-06T17:30:00Z'), tracks: [], nearRain: null, flowToDeg: null, scans: 4 }
  for (const [name, venue] of [
    ['Bali', { lat: -8.72, lon: 115.17 }],
    ['Lisbon', { lat: 38.68, lon: -9.33 }],
    ['Sydney', { lat: -33.89, lon: 151.27 }],
    ['Virginia Beach', { lat: 36.85, lon: -75.98 }],
  ] as const) {
    it(`${name}: every <img src> is https, and the radar is drawn`, () => {
      const html = renderToStaticMarkup(<RadarStrip venue={venue} radar={radar} timeZone="UTC" dist="km" onOpen={() => {}} short />)
      const srcs = [...html.matchAll(/<img[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1])
      expect(srcs.length).toBeGreaterThan(0)
      for (const s of srcs) expect(s, s).toMatch(/^https:\/\//)
      expect(html).toContain('class="rstrip__radar"')
      expect(srcs.some((s) => s.includes('ridge::USCOMP-N0Q-202612061730/6/'))).toBe(true)
    })
  }
  it("the picture template is the map's composite at the same time, minus the painter's scheme", () => {
    const at = new Date('2026-12-06T17:30:00Z')
    expect(radarImageTemplate(at)).toBe('https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/ridge::USCOMP-N0Q-202612061730/{z}/{x}/{y}.png')
    expect(radarTemplate(at).replace(/^rainw:\/\//, 'https://')).toBe(radarImageTemplate(at))
  })
})
