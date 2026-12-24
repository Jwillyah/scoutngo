/*
 * SIMPLE-8d-2i, sections 1 to 3: the 24 Dec gale day at Virginia Beach.
 *
 * The NWS at 12:44 PM (tests/data/alerts-2026-12-24-vb.json, fetched that
 * afternoon): a Small Craft Advisory for ANZ656/ANZ658, the beach's own
 * water "out 20 NM", until Sat 26 Dec 4 AM; a Gale Warning for ANZ686/ANZ688,
 * "from 20 to 60 NM", until 10 PM. At 12:49 Home showed the gale as the red
 * header and "Storm surf · blown out" while the Weather page showed the
 * advisory and the Surf page "Good · Clean".
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseMarineAlerts } from '../src/lib/coastData.ts'
import { marineAlertLines, pickMarineAlerts } from '../src/core/marineAlerts.ts'
import { alertList, offshoreBand, offshoreLines } from '../src/core/beachAlerts.ts'
import { alertLine, alertStrip, alertTimeWords } from '../src/core/alertStrip.ts'
import { stormTiles, surfTileState, warningCard } from '../src/core/stormWords.ts'
import { gustSources, nearestPeakGust, peakGustWords } from '../src/core/stormFacts.ts'
import { beachWindFrom, inlandTooLow, surfMayLean } from '../src/core/beachWind.ts'
import { causeTag } from '../src/core/record/grade.ts'
import { formatClock } from '../src/core/timezone.ts'
import { nwsGustWords } from '../src/core/weatherGlass.ts'

const TZ = 'America/New_York'
const AT = new Date('2026-12-24T17:49:00Z') /* 12:49 PM EST */
const raw = JSON.parse(readFileSync(new URL('./data/alerts-2026-12-24-vb.json', import.meta.url), 'utf8')) as { features: unknown[] }
/* The zones near the VB oceanfront, nearest first, as the near-zones question answers them. */
const ZONES = ['ANZ656', 'ANZ658', 'ANZ634', 'ANZ686', 'ANZ688']
const marine = pickMarineAlerts(parseMarineAlerts(raw as never, ZONES[0]).map((a) => ({ ...a, id: a.url ?? null, url: a.url ?? null, onset: a.onset ?? null, zones: a.zones ?? [] })), ZONES)
/* The point's own alerts at the beach cell: the advisory (the Weather page showed it). */
const sca = marine.find((a) => a.event === 'Small Craft Advisory')!
const point = [{ event: sca.event, onset: sca.onset ?? null, ends: sca.ends, url: sca.url ?? null, headline: sca.headline ?? '', description: sca.description ?? '', sender: sca.sender ?? '' }]

describe('1: which alert belongs to the beach', () => {
  it('the fixture: an advisory out 20 NM and a gale 20 to 60 NM', () => {
    expect(marine.map((a) => a.event).sort()).toEqual(['Gale Warning', 'Small Craft Advisory'])
    expect(offshoreBand(marine.find((a) => a.event === 'Gale Warning')!)).toEqual({ from: 20, to: 60 })
    expect(offshoreBand(sca)).toBeNull()
  })

  it('Home: the advisory is the beach alert, the gale one quiet line, never the red header', () => {
    const home = alertList([], marine)
    expect(home.beach.map((a) => a.event)).toEqual(['Small Craft Advisory'])
    const off = offshoreLines(home.offshore, AT, TZ)
    expect(off).toEqual(['Offshore (20–60 NM): Gale Warning until 10 PM'])
    const strip = alertStrip(home.beach.map((a) => ({ event: a.event, onset: a.onset ?? null, ends: a.ends, url: a.url ?? null })), null, AT, TZ, off)
    expect(strip.tone).toBe('amber')
    expect(strip.lines.map((l) => l.kind)).toEqual(['alert', 'offshore'])
    expect(strip.lines[1].tone).toBe('quiet')
    expect(strip.lines[0].words).toBe('Small Craft Advisory · until Sat 4 AM')
    /* No storm card: the beach's own zone has an advisory, not a warning. */
    expect(warningCard(home.beach, AT, (d) => alertTimeWords(d, AT, TZ))).toBeNull()
  })

  it('the Weather page and the sheet read the same list: the point and the marine alerts give the one beach alert', () => {
    const page = alertList(point, marine)
    const home = alertList([], marine)
    expect(page.beach.map((a) => `${a.event}|${a.ends?.toISOString()}`)).toEqual(home.beach.map((a) => `${a.event}|${a.ends?.toISOString()}`))
    expect(offshoreLines(page.offshore, AT, TZ)).toEqual(offshoreLines(home.offshore, AT, TZ))
  })

  it('the Surf and Drone pages\' marine lines say the gale is offshore', () => {
    const lines = marineAlertLines(marine, AT, TZ)
    expect(lines.find((l) => /Gale/.test(l))).toMatch(/^Offshore \(20–60 NM\): Gale Warning, until 10 PM/)
    expect(lines.find((l) => /Small Craft/.test(l))).toMatch(/^Small Craft Advisory, until Sat 4 AM/)
  })

  it('"until Sat 4 AM" when the end is not today', () => {
    expect(alertLine({ event: sca.event, onset: sca.onset ?? null, ends: sca.ends, url: null }, AT, TZ)?.words).toBe('Small Craft Advisory · until Sat 4 AM')
    const card = warningCard([{ event: 'Gale Warning', onset: null, ends: sca.ends, url: null }], AT, (d) => alertTimeWords(d, AT, TZ))
    expect(card?.until).toBe('until Sat 4 AM')
  })

  it('the gust line says what it is: the latest report\'s gust, or the peak remark', () => {
    const kt = (mps: number) => `${Math.round(mps / 0.514444)} kt`
    const clock = (d: Date) => formatClock(d, TZ)
    const latest = nearestPeakGust(gustSources({ label: 'Oceana', km: 6, at: new Date('2026-12-24T16:56:00Z'), rawGustMps: 24 * 0.514444, reports: [] }), new Date('2026-12-24T17:10:00Z'))!
    expect(latest.kind).toBe('latest')
    expect(peakGustWords(latest, kt, clock)).toBe('Gust 24 kt at Oceana, 11:56 AM')
    const pk = nearestPeakGust(gustSources({ label: 'Oceana', km: 6, at: new Date('2026-12-24T12:56:00Z'), rawGustMps: null, reports: [{ id: 'KNTU', km: 6, at: new Date('2026-12-24T12:56:00Z'), raw: 'KNTU 241256Z 19030G40KT 10SM OVC020 RMK AO2 PK WND 19044/1208' }] }), new Date('2026-12-24T13:00:00Z'))!
    expect(pk.kind).toBe('peak')
    expect(peakGustWords(pk, kt, clock)).toMatch(/^Peak 44 kt at .+, 7:08 AM$/)
    expect(peakGustWords(latest, kt, clock)).not.toMatch(/Peak/)
  })
})

describe('2: the surf chip comes from the beach', () => {
  it('12:49: the offshore gale never makes the chip; chip and headline say the same rating word', () => {
    const home = alertList([], marine)
    /* The beach at 12:49: about 12 kt S, gusts 23 (Surfline, the cams). */
    const tiles = stormTiles({ why: 'wind' }, AT, null, () => '', home.beach, 12)
    expect(tiles.surf).toBeNull()
    for (const rating of ['Poor', 'Fair', 'Good']) expect(surfTileState(tiles, rating, null).tag).toBe(rating)
  })

  it('"storm surf" only as an extra word: a gale on the beach\'s own zone in that hour AND the beach wind 25 kt or more', () => {
    const gale = { event: 'Gale Warning', onset: new Date('2026-12-24T17:44:00Z'), ends: new Date('2026-12-25T03:00:00Z'), url: null }
    expect(stormTiles(null, AT, null, () => '', [gale], 24).surf).toBeNull()
    const t = stormTiles(null, AT, null, () => '', [gale], 26)
    expect(surfTileState(t, 'Poor', null).tag).toBe('Poor · storm surf')
    /* The gale offshore, not on the beach's zone: no storm word at any wind. */
    const off = alertList([], [{ ...gale, areaDesc: 'Waters from Cape Charles Light to Virginia - North Carolina Border from 20 to 60 NM' }])
    expect(stormTiles(null, AT, null, () => '', off.beach, 40).surf).toBeNull()
  })
})

describe('3: the wind at the beach', () => {
  it('coastal first, then the model at the beach cell, the inland airport only as the fallback', () => {
    expect(beachWindFrom({ coastalKt: 12, modelKt: 11, inlandKt: 8 })).toBe('coastal')
    expect(beachWindFrom({ coastalKt: null, modelKt: 11, inlandKt: 8 })).toBe('model')
    expect(beachWindFrom({ coastalKt: null, modelKt: null, inlandKt: 8 })).toBe('inland')
    expect(beachWindFrom({ coastalKt: null, modelKt: null, inlandKt: null })).toBeNull()
  })

  it('11:56: Oceana 8 kt is not the surf\'s wind with the beach model at 12 kt; Cape Henry is', () => {
    expect(surfMayLean({ kind: 'airport', kt: 8 }, null, 12)).toBe(false)
    expect(surfMayLean({ kind: 'coastal', kt: 12 }, null, 12)).toBe(true)
    expect(surfMayLean({ kind: 'airport', kt: 8 }, null, null)).toBe(true)
  })

  it('under 60% of the coastal station or the beach model: not used for the surf', () => {
    expect(inlandTooLow(7, 12)).toBe(true)
    expect(inlandTooLow(7.2, 12)).toBe(false)
    expect(inlandTooLow(5, null)).toBe(false)
    expect(surfMayLean({ kind: 'airport', kt: 5 }, 12, null)).toBe(false)
  })

  it('an open-water number says "at sea": the advisory\'s gust on the Weather page', () => {
    expect(nwsGustWords([{ event: 'Small Craft Advisory', headline: '', description: '* WHAT...South winds 15 to 20 kt with gusts up to 25 kt.' }])).toBe('gusts up to 25 kt at sea')
    expect(nwsGustWords([{ event: 'Wind Advisory', headline: '', description: 'gusts up to 45 mph' }])).toBe('gusts up to 45 mph')
  })

  it('the record tags a surf or wind miss read at the inland station "inland station"', () => {
    expect(causeTag({ category: 'surf', hit: false, signed: 2, callWindInland: true })).toBe('inland station')
    expect(causeTag({ category: 'wind', hit: false, signed: -4, callWindInland: true })).toBe('inland station')
    expect(causeTag({ category: 'surf', hit: true, signed: 0, callWindInland: true })).toBeNull()
    expect(causeTag({ category: 'surf', hit: false, signed: 2 })).toBeNull()
  })
})
