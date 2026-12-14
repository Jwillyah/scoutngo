import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { bestView, bestViewPlace } from '../src/core/bestView.ts'
import { eventDetails, type EventDetailsIn } from '../src/core/skyEventDetails.ts'
import { SKY_AGREE_BADGE } from '../src/config/flags.ts'
import { FORECAST_DETAILS_KEY, readForecastDetails } from '../src/lib/forecastDetailsSetting.ts'

/*
 * SKY: FEWER TAPS (Batch SIMPLE-4, Section 5.8; Jwilly, 30 Nov 4:02 PM).
 * Sunrise / Sunset's "More details" is one short section on the same page,
 * the Sky color page's extras sit behind Settings › Show forecast details
 * (off by default), the "N of 5" badge is gone, no blank "Asking six
 * forecast models…" while a call is in hand, and "Best view" only names a
 * place with its distance.
 */
const clock = (d: Date) => `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`
const base: EventDetailsIn = {
  colorFrom: new Date('2026-11-30T21:52:00Z'),
  colorTo: new Date('2026-11-30T22:14:00Z'),
  deepest: new Date('2026-11-30T22:03:00Z'),
  forecast: true,
  deck: { baseFt: 12_000, measured: false, by: null, coverPct: 62, reachKm: 25 },
  sunDeg: 243,
  gap: 'open',
  station: { name: 'KNTU', at: new Date('2026-11-30T21:40:00Z'), words: 'broken 3,000 ft', ageMin: 12 },
  stationAsked: true,
  miles: true,
  clock,
}

describe('Sky › Sunset / Sunrise: More details, one short section', () => {
  it('says the best window and the deepest time, then three plain why lines', () => {
    const d = eventDetails(base)
    expect(d.window).toBe('Best 21:52–22:14 · deepest 22:03')
    expect(d.why).toEqual(['Deck: mid deck about 12,000 ft, 62% over you, lit edge 16 mi WSW', 'Gap toward the sun: yes', 'Station now: KNTU 21:40 · broken 3,000 ft · 12 min ago'])
  })

  it('a station deck is over you, by its name, at its measured height', () => {
    const d = eventDetails({ ...base, deck: { baseFt: 3000, measured: true, by: 'KNTU', coverPct: null, reachKm: null }, gap: 'partial' })
    expect(d.why[0]).toBe('Deck: low deck 3,000 ft over you (KNTU)')
    expect(d.why[1]).toBe('Gap toward the sun: partly')
  })

  it('never states what it does not know: a dash and "the forecast did not say"', () => {
    const d = eventDetails({ ...base, colorFrom: null, colorTo: null, deepest: null, forecast: false, deck: null, gap: null, station: null, stationAsked: false })
    expect(d.window).toBe('Best window — the forecast did not say')
    expect(d.why[0]).toBe('Deck — the forecast did not say')
    expect(d.why[1]).toBe('Gap toward the sun — the forecast did not say')
    expect(d.why[2]).toBe('Station now: asking the nearest station…')
    expect(d.why.join(' ')).not.toMatch(/\b0 (ft|mi|min)\b/)
  })

  it('a forecast with no deck says so, and no gap is needed', () => {
    const d = eventDetails({ ...base, colorFrom: null, colorTo: null, deepest: null, deck: null, gap: null, station: null })
    expect(d.window).toBe('No color window in the forecast')
    expect(d.why[0]).toBe('Deck: none over you to light in the forecast')
    expect(d.why[1]).toBe('Gap toward the sun: no deck, so no gap needed')
    expect(d.why[2]).toBe('Station now: model · no station report')
  })

  it('never says clear or safe', () => {
    for (const i of [base, { ...base, deck: null }, { ...base, forecast: false, deck: null, gap: null }]) expect(Object.values(eventDetails(i)).flat().join(' ')).not.toMatch(/\bclear\b|\bsafe\b/i)
  })

  it('the Sunrise / Sunset tab opens it on the page; the old page is a row in it only with the setting on', () => {
    const page = readFileSync('src/components/SkyPage.tsx', 'utf8')
    const ev = page.slice(page.indexOf('function eventView('), page.indexOf('function moreSection('))
    expect(ev).toContain('onMore: () => setMoreOpen((o) => !o)')
    expect(ev).not.toContain("onDetail('fire')")
    const more = page.slice(page.indexOf('function moreSection('), page.indexOf('function nightView('))
    expect(more).toMatch(/forecastDetails && onDetail !== undefined \? \([\s\S]*?onDetail\('fire'\)/)
    expect(more).toContain('show="strip"')
  })
})

describe('Settings › Show forecast details', () => {
  it('is off by default and read from this phone', () => {
    const kept = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) })
    expect(readForecastDetails()).toBe(false)
    kept.set(FORECAST_DETAILS_KEY, '1')
    expect(readForecastDetails()).toBe(true)
    vi.unstubAllGlobals()
    expect(readFileSync('src/components/SettingsPage.tsx', 'utf8')).toContain('label="Show forecast details"')
  })

  it('the Sky color page hides, not deletes, its extras behind it; the badge is off', () => {
    const fire = readFileSync('src/components/SkyFire.tsx', 'utf8')
    expect(fire).toContain('{lead === null || !details ? null : (\n            <ul className="fire__checks fire__checks--icons"')
    const gated = fire.slice(fire.indexOf('{!details ? null : ('), fire.indexOf('{verdict === null || event === null || data === \'loading\' ? logRow : null}'))
    for (const x of ['Compare the 5 forecasts', "colourClock?.(kind, 'compare')", 'fire__whyfold', '<FireSideView read={verdict.sky}', 'vividLine', 'NWS {obs.vivid.afd.office}']) expect(gated).toContain(x)
    expect(SKY_AGREE_BADGE).toBe(false)
    expect(fire).toMatch(/SKY_AGREE_BADGE \? \(\s*<span className="fire__chip num">/)
  })

  it('no blank wait: the one call stands while the page asks the models', () => {
    const fire = readFileSync('src/components/SkyFire.tsx', 'utf8')
    const cached = fire.indexOf("data === 'loading' && same && one.call !== null ?")
    const blank = fire.indexOf('Asking six forecast models')
    expect(cached).toBeGreaterThan(0)
    expect(cached).toBeLessThan(blank)
  })
})

describe('"Best view": only a named place, with its distance', () => {
  const sea = (p: { lat: number; lon: number }) => p.lon < -76.12 || p.lon > -75.98
  const VENUE = { lat: 36.85, lon: -76.05 }
  it('names the open spot and how far, in miles', () => {
    const v = bestView(VENUE, 252, [{ name: 'Bayside, the pier', at: { lat: 36.86, lon: -76.115 }, facing: 270 }], sea)
    expect(bestViewPlace(VENUE, v)).toBe('Best view: Bayside, 4 mi W · open WSW horizon')
  })
  it('says nothing with only a nameless shore or no water near', () => {
    const shoreOnly = bestView(VENUE, 252, [{ name: 'Oceanfront', at: { lat: 36.85, lon: -75.985 }, facing: 100 }], sea)
    expect(shoreOnly.line).toMatch(/a shore \d+ mi/)
    expect(bestViewPlace(VENUE, shoreOnly)).toBeNull()
    const inland = bestView(VENUE, 252, [], () => false)
    expect(bestViewPlace(VENUE, inland)).toBeNull()
  })
})
