import { describe, expect, it } from 'vitest'
import { fogAt, fogPhrase, LOW_VIS_RAIN, LOW_VIS_WIND, stationFog, type FogSpot } from '../src/core/fogRisk.ts'
import { STORM_AHEAD_MS, STORM_FISH_WORDS, STORM_SURF_WORDS, skyStormGate, stormNow, stormSurfAt, stormTiles, stormWarnings, surfTileState, warningCard, type StormHourIn } from '../src/core/stormWords.ts'
import { readFileSync } from 'node:fs'
import { formatClock } from '../src/core/timezone.ts'

/*
 * STORM MODE, THE WORDS (Batch SIMPLE-4, Section 4.1). The storm case at the
 * calibration beach (Atlantic Park Surf, facing 100°): a station 3.6 mi off in
 * heavy rain with mist, then a gale.
 */
const TZ = 'America/New_York'
const clock = (d: Date) => formatClock(d, TZ)
const T = new Date('2026-11-23T21:00:00Z')
const hour = (o: Partial<FogSpot['hours'][number]> = {}) => ({ at: T, tempC: 18, dewC: 16, windMps: 2, windFromDeg: 100, visibilityM: 16000, lowCloudPct: 10, midCloudPct: 10, precipMm: 0, ...o })
const spot = (o: Partial<FogSpot> = {}): FogSpot => ({ lat: 36.851, lon: -75.98, facingDeg: 100, waterC: 15, hours: [hour()], stations: [], ...o })
const KNTU = { id: 'KNTU', km: 5.8, onWater: false }

describe('fog only in still, dry-ish air', () => {
  /* Before (0e4a1cb), these two read "Fog on the beach" (the sea fog rule held in a downpour) and "Fog now" (a fog report in a 25 kt gale). */
  it('heavy rain: "1SM +RA BR" with the sea fog rule holding is not fog', () => {
    const st = stationFog('KNTU 232056Z 09008KT 1SM +RA BR OVC008 17/16 A2990', KNTU, T)!
    expect(st.wx).toBe('+RA BR')
    const f = fogAt(spot({ stations: [st] }), T)
    expect(f.level).toBe('low')
    expect(f.kind).toBeNull()
    expect(f.lowVis).toBe(LOW_VIS_RAIN)
    expect(fogPhrase(f, [], TZ)).toBe('Low visibility · heavy rain')
  })
  it('the model\'s moderate rain counts too: 2.5 mm in the hour', () => {
    const f = fogAt(spot({ hours: [hour({ precipMm: 3, visibilityM: 1500 })] }), T)
    expect(f.level).toBe('low')
    expect(f.lowVis).toBe(LOW_VIS_RAIN)
  })
  it('over 12 kt, a fog report is not fog: "Low visibility"', () => {
    const st = stationFog('KNTU 232056Z 09025G35KT 1/2SM FG OVC002 16/16 A2990', KNTU, T)!
    const f = fogAt(spot({ stations: [st] }), T)
    expect(f.kind).toBeNull()
    expect(f.lowVis).toBe(LOW_VIS_WIND)
    expect(fogPhrase(f, [], TZ)).not.toMatch(/Fog/)
  })
  it('light rain and a light wind keep the fog rules: a fog report there is still fog', () => {
    const st = stationFog('KNTU 232056Z 09006KT 1/2SM -RA FG OVC002 16/16 A2990', KNTU, T)!
    const f = fogAt(spot({ stations: [st] }), T)
    expect(f.level).toBe('high')
    expect(f.lowVis ?? null).toBeNull()
  })
  it('in a storm with a good visibility, nothing is said of visibility', () => {
    const f = fogAt(spot({ hours: [hour({ windMps: 12, visibilityM: 16000 })] }), T)
    expect(f.lowVis).toBeNull()
    expect(fogPhrase(f, [], TZ)).toBeNull()
  })
})

describe('the warning card and the storm tiles', () => {
  const now = new Date('2026-11-29T21:00:00Z')
  const gale = { event: 'Gale Warning', ends: new Date('2026-11-30T03:00:00Z'), url: 'https://alerts.weather.gov/x' }
  const advisory = { event: 'Small Craft Advisory', ends: null, url: null }
  it('first, in plain words: what, until when, NWS, and the text a tap away', () => {
    const c = warningCard([advisory, gale], now, clock)!
    expect(c.words).toBe('Gale Warning · until 10:00 PM · NWS')
    expect(c.url).toBe(gale.url)
  })
  it('the most severe warning leads', () => {
    const tor = { event: 'Tornado Warning', ends: new Date('2026-11-29T21:30:00Z'), url: null }
    expect(warningCard([gale, tor], now, clock)!.what).toBe('Tornado Warning')
  })
  it('no end given: said so, never a guessed time', () => {
    expect(warningCard([{ ...gale, ends: null }], now, clock)!.until).toBe('no end time given')
  })
  it('an advisory, or a warning that has ended, is no storm: null, and nothing is said to be clear', () => {
    expect(warningCard([advisory], now, clock)).toBeNull()
    expect(warningCard([{ ...gale, ends: new Date('2026-11-29T20:00:00Z') }], now, clock)).toBeNull()
  })
  it('storm-safe tiles, each by its own gate; the sky only with a computed clearing (SIMPLE-8d-2h, 2)', () => {
    const rain = { why: 'heavy rain' as const }
    expect(stormTiles(null, now, null, clock)).toEqual({ surf: null, fish: null, sky: null })
    /* Storm surf inside the gale's hours; the sky gated by the heavy rain, the fish by storm mode. */
    expect(stormTiles(rain, now, null, clock, [gale], 30)).toEqual({ surf: STORM_SURF_WORDS, fish: STORM_FISH_WORDS, sky: { clearing: null } })
    /* SIMPLE-8d-2i, 2: the beach's wind under 25 kt, or not known, adds no storm word. */
    expect(stormTiles(rain, now, null, clock, [gale], 24).surf).toBeNull()
    expect(stormTiles(rain, now, null, clock, [gale]).surf).toBeNull()
    expect(stormTiles(rain, now, new Date('2026-11-29T22:30:00Z'), clock)!.sky).toEqual({ clearing: 'Clearing ~5:30 PM' })
    expect(stormTiles(rain, now, now, clock)!.sky).toEqual({ clearing: null })
    /* Wind alone never gates the sky, and is no storm surf without a warning's hours. */
    expect(stormTiles({ why: 'wind' }, now, null, clock)).toEqual({ surf: null, fish: STORM_FISH_WORDS, sky: null })
  })
})

/*
 * SIMPLE-8d-0, 5 (8d-1, 6): 13 Dec 9:37 AM, Sandbridge, "Storm surf · blown
 * out" and "— storm · no color call" on a 5 kt calm morning. The NWS's own
 * record for the marine zone (tests/data/alerts-2026-12-13-anz656.json):
 * in force at 9:37 AM were a Gale Warning (onset Mon 14 Dec 10 AM) and a
 * Small Craft Advisory (onset Mon 4 AM). The old rule read only the end.
 */
describe('storm mode only for a storm now or within 3 h', () => {
  const at937 = new Date('2026-12-13T14:37:00Z')
  type P = { event: string; sent: string; onset: string | null; effective: string; ends: string | null; expires: string; messageType: string }
  const ANZ656 = JSON.parse(readFileSync('tests/data/alerts-2026-12-13-anz656.json', 'utf8')) as { features: unknown[] }
  const inForce = (ANZ656.features as { properties: P }[])
    .map((f) => f.properties)
    .filter((p) => p.messageType !== 'Cancel' && Date.parse(p.sent) <= at937.getTime() && Date.parse(p.expires) > at937.getTime())
    .map((p) => ({ event: p.event, onset: new Date(p.onset ?? p.effective), ends: p.ends === null ? null : new Date(p.ends), url: null }))
  const calm: StormHourIn[] = [0, 1, 2, 3].map((k) => ({ at: new Date(at937.getTime() + k * 3_600_000), mps: 2.6, gustMps: 4, code: 3, rainMm: 0 }))
  it('the record: at 9:37 AM a Gale Warning and a Small Craft Advisory were in force, both starting Mon', () => {
    expect(inForce.map((a) => `${a.event} ${a.onset.toISOString()}`).sort()).toEqual(['Gale Warning 2026-12-14T15:00:00.000Z', 'Small Craft Advisory 2026-12-14T09:00:00.000Z'])
    /* The old rule (the end alone) called the Gale Warning in force: the cause. */
    expect(inForce.filter((a) => a.event === 'Gale Warning' && a.ends!.getTime() > at937.getTime())).toHaveLength(1)
  })
  it('a warning that starts tomorrow is not in force today: no card, no storm', () => {
    expect(stormWarnings(inForce, at937)).toEqual([])
    expect(warningCard(inForce, at937, clock)).toBeNull()
    expect(stormNow({ now: at937, hours: calm, strike: null, rain: null })).toBeNull()
    expect(stormTiles(stormNow({ now: at937, hours: calm, strike: null, rain: null }), at937, null, clock, inForce)).toEqual({ surf: null, fish: null, sky: null })
  })
  it('the same warning within 3 h of its onset is in force', () => {
    const before = new Date(Date.parse('2026-12-14T15:00:00Z') - STORM_AHEAD_MS + 60_000)
    expect(warningCard(inForce, before, clock)?.what).toBe('Gale Warning')
  })
  it('thunder, heavy rain or wind over the blown-out line, now or within 3 h, is a storm', () => {
    const at = (k: number, o: Partial<StormHourIn>) => calm.map((h, i) => (i === k ? { ...h, ...o } : h))
    expect(stormNow({ now: at937, hours: at(2, { code: 95 }), strike: null, rain: null })).toEqual({ why: 'thunder' })
    expect(stormNow({ now: at937, hours: calm, strike: { km: 8, frame: new Date(at937.getTime() - 10 * 60_000) }, rain: null })).toEqual({ why: 'thunder' })
    expect(stormNow({ now: at937, hours: at(1, { rainMm: 9 }), strike: null, rain: null })).toEqual({ why: 'heavy rain' })
    expect(stormNow({ now: at937, hours: calm, strike: null, rain: { state: 'raining', intensity: 'heavy', startsAt: null } })).toEqual({ why: 'heavy rain' })
    expect(stormNow({ now: at937, hours: at(3, { mps: 11 }), strike: null, rain: null })).toEqual({ why: 'wind' })
    expect(stormNow({ now: at937, hours: at(0, { gustMps: 18 }), strike: null, rain: null })).toEqual({ why: 'wind' })
  })
  it('the same, past 3 h or long ago, or moderate, is not', () => {
    const late = [...calm, { at: new Date(at937.getTime() + 4 * 3_600_000), mps: 15, gustMps: 25, code: 95, rainMm: 20 }]
    expect(stormNow({ now: at937, hours: late, strike: null, rain: null })).toBeNull()
    expect(stormNow({ now: at937, hours: calm, strike: { km: 8, frame: new Date(at937.getTime() - 90 * 60_000) }, rain: null })).toBeNull()
    expect(stormNow({ now: at937, hours: calm, strike: { km: 40, frame: at937 }, rain: null })).toBeNull()
    expect(stormNow({ now: at937, hours: calm, strike: null, rain: { state: 'raining', intensity: 'moderate', startsAt: null } })).toBeNull()
    /* 15 kt gusting 25: a breezy day, not a storm. */
    expect(stormNow({ now: at937, hours: calm.map((h) => ({ ...h, mps: 7.7, gustMps: 12.9 })), strike: null, rain: null })).toBeNull()
  })
  it('not known is no storm, never a guess', () => {
    expect(stormNow({ now: at937, hours: calm.map((h) => ({ ...h, mps: null, gustMps: null, code: null, rainMm: null })), strike: null, rain: null })).toBeNull()
  })
  it('one surf state: in storm mode the badge is the storm\'s and there is no clean window; else the call and its window', () => {
    const w = { to: 1 }
    expect(surfTileState({ surf: STORM_SURF_WORDS }, 'Fair', w)).toEqual({ tag: 'Fair · storm surf', window: null })
    expect(surfTileState({ surf: STORM_SURF_WORDS }, null, w)).toEqual({ tag: 'Storm surf', window: null })
    expect(surfTileState(null, 'Fair', w)).toEqual({ tag: 'Fair', window: w })
  })
})

/*
 * SIMPLE-8d-2h, 2: a marine alert is not a storm sky. 23 Dec, VB, the NWS's
 * own record for ANZ656 (tests/data/alerts-2026-12-23-anz656.json): a Small
 * Craft Advisory 10 AM to 7 PM, a Gale Warning 7 PM to Thu 1 PM. Sunset
 * 4:52 PM. The forecast's gusts (Open-Meteo best match, VB oceanfront,
 * fetched 23 Dec about 12:50 PM, kt): noon 34.6, 1 PM 36.5, 2 PM 36.0,
 * 3 PM 36.2, 4 PM 34.0, 5 PM 28.2; no thunder code, no rain before 10 PM.
 * On 2dff3bf that tripped stormNow's wind clause (gusts over 34 kt within
 * 3 h) and the home said "Storm surf · blown out" and "storm · no color
 * call" at 12:23 PM (State A).
 */
describe('23 Dec: the gale starts at 7 PM; the sunset and the afternoon surf are not a storm (SIMPLE-8d-2h, 2)', () => {
  type P = { event: string; onset: string | null; effective: string; ends: string | null }
  const rec = JSON.parse(readFileSync('tests/data/alerts-2026-12-23-anz656.json', 'utf8')) as { features: { properties: P }[] }
  const alerts = rec.features.map((f) => f.properties).map((p) => ({ event: p.event, onset: new Date(p.onset ?? p.effective), ends: p.ends === null ? null : new Date(p.ends), url: null }))
  const KT = 1.943844
  const GUST_KT: Record<number, number> = { 12: 34.6, 13: 36.5, 14: 36.0, 15: 36.2, 16: 34.0, 17: 28.2, 18: 29.7, 19: 29.5, 20: 28.0 }
  const hours = (from: Date): StormHourIn[] =>
    [0, 1, 2, 3].map((k) => {
      const at = new Date(from.getTime() + k * 3_600_000)
      /* EST, UTC-5 in December. */
      const h = (at.getUTCHours() + 19) % 24
      return { at, mps: 15 / KT, gustMps: (GUST_KT[h] ?? 30) / KT, code: 3, rainMm: 0 }
    })
  const at1p = new Date('2026-12-23T18:00:00Z')
  const sunset = new Date('2026-12-23T21:52:00Z')
  it('the record: the Gale Warning from 7 PM, a Small Craft Advisory before it', () => {
    expect(alerts.map((a) => `${a.event} ${a.onset.toISOString()}`).sort()).toEqual(['Gale Warning 2026-12-24T00:00:00.000Z', 'Small Craft Advisory 2026-12-23T15:00:00.000Z'])
  })
  it('the surf chip at 1 PM is not "Storm surf"; at 8 PM, inside the gale, it is', () => {
    const on = stormNow({ now: at1p, hours: hours(at1p), strike: null, rain: null })
    /* The forecast's gale-force gusts still make it storm mode (the fish), by wind: */
    expect(on).toEqual({ why: 'wind' })
    expect(stormTiles(on, at1p, null, clock, alerts).surf).toBeNull()
    expect(surfTileState(stormTiles(on, at1p, null, clock, alerts), 'Poor', null).tag).toBe('Poor')
    expect(stormSurfAt(alerts, new Date('2026-12-24T01:00:00Z'))).toBe(true)
    expect(stormSurfAt(alerts, new Date('2026-12-23T23:59:00Z'))).toBe(false)
  })
  it('the sky call at 4:52 PM is not gated: no thunder, no heavy rain; the gale and the gusts never gate it', () => {
    const before = new Date(sunset.getTime() - 30 * 60_000)
    const on = stormNow({ now: before, hours: hours(before), strike: null, rain: null })
    expect(skyStormGate(on)).toBe(false)
    expect(stormTiles(on, before, null, clock, alerts).sky).toBeNull()
    expect(stormTiles(on, sunset, null, clock, alerts).sky).toBeNull()
    /* Thunder would. */
    expect(skyStormGate({ why: 'thunder' })).toBe(true)
  })
})
