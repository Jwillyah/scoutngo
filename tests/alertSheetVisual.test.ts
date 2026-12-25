/*
 * POLISH-3 4: the alerts sheet, visual first, on the real 22 Dec Gale Watch
 * (tests/data/alerts-2026-12-22-gale-watch.json): the time bar with now, the
 * chips parsed from its own text, the warned waters, what it means, and the
 * NWS text cleaned behind "Full NWS text ›".
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { alertBar, alertChips, alertMeans, cleanNwsText, seasFt, zoneMapModel } from '../src/core/alertSheet.ts'
import { zoneRings, type MarineZonesFile } from '../src/core/marineReach.ts'

const GALE = JSON.parse(readFileSync('tests/data/alerts-2026-12-22-gale-watch.json', 'utf8')) as { features: { properties: { event: string; description: string; onset: string; ends: string; geocode: { UGC: string[] } } }[] }
const p = GALE.features[0].properties
const kt = (lo: number, hi: number) => (lo === hi ? `${hi} kt` : `${lo}–${hi} kt`)

describe('the alert sheet, from the NWS text, in code', () => {
  it('the chips: wind, gusts and seas, each only as parsed', () => {
    expect(alertChips(p.description, kt)).toEqual([
      { key: 'wind', label: 'Wind south', value: '30–35 kt' },
      { key: 'gusts', label: 'Gusts', value: '45 kt' },
      { key: 'seas', label: 'Seas', value: '11–16 ft' },
    ])
    expect(alertChips('* WHAT...Dense fog with visibility one quarter mile or less.', kt)).toEqual([])
    expect(seasFt('seas 3 to 5 ft')).toEqual({ lo: 3, hi: 5 })
  })
  it('the bar: start to end with now, and the states either side', () => {
    const on = new Date(p.onset)
    const off = new Date(p.ends)
    const mid = new Date((on.getTime() + off.getTime()) / 2)
    expect(alertBar(on, off, mid)?.nowShare).toBeCloseTo(0.5, 6)
    expect(alertBar(on, off, new Date(on.getTime() - 1))?.state).toBe('before')
    expect(alertBar(on, off, new Date(off.getTime() + 1))?.state).toBe('after')
    expect(alertBar(null, off, mid)).toBeNull()
  })
  it('what it means: one line each, from the parsed numbers, the drone against the user\'s limit when set', () => {
    const m = alertMeans(p.description, null)
    expect(m.surf).toBe('Surf: seas to 16 ft out there, so expect big, rough, messy surf.')
    expect(m.drone).toBe('Drone: gusts to 45 kt over the water.')
    expect(m.shots).toBe('Beach shots: 35 kt wind means spray and blowing sand, so cover the lens.')
    expect(alertMeans(p.description, 23).drone).toBe("Drone: gusts to 45 kt, over your drone's 23 kt.")
    expect(alertMeans('* WHAT...Dense fog.', null)).toEqual({ surf: null, drone: null, shots: null })
    for (const line of Object.values(m)) expect(line ?? '').not.toMatch(/\b(safe|clear)\b/i)
  })
  it('the NWS text cleaned: no asterisks, no capital WHAT/WHERE/WHEN, the line breaks joined', () => {
    const c = cleanNwsText(p.description)
    expect(c.map((x) => x.label)).toEqual(['What', 'Where', 'When', 'Impacts'])
    expect(c[0].text).toBe('South winds 30 to 35 kt with gusts up to 45 kt and seas 11 to 16 ft possible.')
    for (const x of c) {
      expect(x.text).not.toContain('*')
      expect(x.text).not.toContain('\n')
    }
  })
  it('the small map: the alert\'s own zones and the spot, inside the box', () => {
    const zones = zoneRings(JSON.parse(readFileSync('src/data/marineZones.json', 'utf8')) as MarineZonesFile)
    const m = zoneMapModel(zones, p.geocode.UGC, { lat: 36.84, lon: -75.97 })
    expect(m).not.toBeNull()
    expect(m?.paths.length).toBe(p.geocode.UGC.filter((id) => zones.some((z) => z.id === id)).length)
    expect(m?.dot?.x).toBeGreaterThanOrEqual(0)
    expect(m?.dot?.x).toBeLessThanOrEqual(320)
    expect(zoneMapModel(zones, ['XXX000'], null)).toBeNull()
  })
  it('the sheet draws them over the text, the text behind "Full NWS text ›"', () => {
    expect(src()).toContain('<AlertVisual alert={l.alert}')
    expect(src()).toContain('Full NWS text ›')
    expect(src().indexOf('<AlertVisual alert={l.alert}')).toBeLessThan(src().indexOf('Full NWS text ›'))
  })
})
const src = () => readFileSync('src/components/AlertStrip.tsx', 'utf8')
