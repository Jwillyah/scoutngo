import { afterEach, describe, expect, it } from 'vitest'
import { alertLine, alertStrip, alertTimeWords, alertWindow, STRIP_MAX_LINES, type StripAlertIn } from '../src/core/alertStrip.ts'
import { setClockHours } from '../src/core/timezone.ts'
import { parseAlerts } from '../src/lib/stormData.ts'
import { parseMarineAlerts } from '../src/lib/coastData.ts'

/*
 * ADDENDUM 6, G5: THE HOME'S ONE ALERT STRIP. 6 Dec 2026 at 9:17 AM the home
 * showed "Small Craft Advisory" as a big red bar with no time. The NWS
 * (ANZ656, read at 9:38) had it: onset 2026-12-07T00:00-05:00, effective
 * 06:33 that morning, ends 2026-12-08T07:00-05:00, expires 18:00. Upcoming,
 * an advisory: amber, with its window, never red.
 */

const TZ = 'America/New_York'
/** Sun 6 Dec 2026, 9:17 AM at Virginia Beach. */
const NOW = new Date('2026-12-06T14:17:00Z')
const SCA: StripAlertIn = { event: 'Small Craft Advisory', onset: new Date('2026-12-07T00:00:00-05:00'), ends: new Date('2026-12-08T07:00:00-05:00'), url: 'https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.f7033f', headline: 'Small Craft Advisory issued December 6 at 6:33AM EST', description: '* WHAT...North winds 15 to 20 kt.' }
const a = (o: Partial<StripAlertIn>): StripAlertIn => ({ event: 'Small Craft Advisory', onset: null, ends: null, url: null, ...o })

afterEach(() => setClockHours(12))

describe('the time words, on the spot\'s clock', () => {
  it('today the clock alone, the midnight after it, a day of the week, a date further off', () => {
    expect(alertTimeWords(new Date('2026-12-06T22:00:00-05:00'), NOW, TZ)).toBe('10 PM')
    expect(alertTimeWords(new Date('2026-12-07T00:00:00-05:00'), NOW, TZ)).toBe('midnight')
    expect(alertTimeWords(new Date('2026-12-07T01:00:00-05:00'), NOW, TZ)).toBe('Mon 1 AM')
    expect(alertTimeWords(new Date('2026-12-08T00:00:00-05:00'), NOW, TZ)).toBe('Tue 12 AM')
    expect(alertTimeWords(new Date('2026-12-06T15:00:00-05:00'), NOW, TZ)).toBe('3 PM')
    expect(alertTimeWords(new Date('2026-12-06T15:30:00-05:00'), NOW, TZ)).toBe('3:30 PM')
    expect(alertTimeWords(new Date('2026-12-08T07:00:00-05:00'), NOW, TZ)).toBe('Tue 7 AM')
    expect(alertTimeWords(new Date('2026-12-07T09:00:00-05:00'), NOW, TZ)).toBe('Mon 9 AM')
    expect(alertTimeWords(new Date('2026-12-14T07:00:00-05:00'), NOW, TZ)).toBe('Dec 14 7 AM')
  })
  it('reads the spot\'s zone, not the phone\'s: the same instant in Los Angeles', () => {
    expect(alertTimeWords(new Date('2026-12-08T07:00:00-05:00'), NOW, 'America/Los_Angeles')).toBe('Tue 4 AM')
  })
  it('the strip\'s narrow clock: "8:30p", "7a"; the sheet keeps the long one', () => {
    const l = alertLine({ ...SCA, onset: new Date('2026-12-06T20:30:00-05:00') }, NOW, TZ)
    expect(l?.when).toBe('starts 8:30p → Tue 7a')
    expect(l?.words).toBe('Small Craft Advisory · starts 8:30 PM → Tue 7 AM')
  })
  it('a 24 hour clock writes the same instants its way', () => {
    setClockHours(24)
    expect(alertLine(SCA, NOW, TZ)?.words).toBe('Small Craft Advisory · starts Mon 00:00 → Tue 07:00')
    expect(alertLine(SCA, NOW, TZ)?.when).toBe('starts Mon 00:00 → Tue 07:00')
  })
})

describe('each alert, one line with its window', () => {
  it('6 Dec 9:17 AM: the Small Craft Advisory is upcoming and amber, with the NWS\'s own window', () => {
    const l = alertLine(SCA, NOW, TZ)
    expect(l).toMatchObject({ tone: 'amber', state: 'upcoming', words: 'Small Craft Advisory · starts midnight → Tue 7 AM', head: 'Small Craft Advisory', when: 'starts midnight → Tue 7a' })
  })
  it('the batch\'s example: an onset at 10 PM today', () => {
    expect(alertLine({ ...SCA, onset: new Date('2026-12-06T22:00:00-05:00') }, NOW, TZ)?.words).toBe('Small Craft Advisory · starts 10 PM → Tue 7 AM')
  })
  it('active: "until" its end; it runs over several days', () => {
    expect(alertLine({ ...SCA, onset: new Date('2026-12-05T22:00:00-05:00') }, NOW, TZ)).toMatchObject({ state: 'active', tone: 'amber', words: 'Small Craft Advisory · until Tue 7 AM' })
    expect(alertWindow({ onset: new Date('2026-12-05T00:00:00-05:00'), ends: new Date('2026-12-10T19:00:00-05:00') }, NOW, TZ)?.words).toBe('until Thu 7 PM')
  })
  it('a missing end is said as missing: "until further notice" in force, the start alone ahead; neither time: "in force"; never an invented time', () => {
    expect(alertLine(a({ onset: new Date('2026-12-06T06:00:00-05:00') }), NOW, TZ)?.words).toBe('Small Craft Advisory · until further notice')
    expect(alertLine(a({ onset: new Date('2026-12-06T22:00:00-05:00') }), NOW, TZ)?.words).toBe('Small Craft Advisory · starts 10 PM')
    expect(alertLine(a({}), NOW, TZ)?.words).toBe('Small Craft Advisory · in force')
    for (const l of [alertLine(a({}), NOW, TZ), alertLine(a({ onset: new Date('2026-12-06T06:00:00-05:00') }), NOW, TZ)]) expect(l?.words).not.toMatch(/\d/)
  })
  it('an alert that has ended is not said', () => {
    expect(alertLine(a({ onset: new Date('2026-12-05T06:00:00-05:00'), ends: new Date('2026-12-06T09:00:00-05:00') }), NOW, TZ)).toBeNull()
  })
  it('red only for a Warning in force; an upcoming warning, an advisory, a watch, a statement are amber', () => {
    const inForce = { onset: new Date('2026-12-06T08:00:00-05:00'), ends: new Date('2026-12-06T18:00:00-05:00') }
    expect(alertLine(a({ event: 'Gale Warning', ...inForce }), NOW, TZ)?.tone).toBe('warn')
    expect(alertLine(a({ event: 'Gale Warning', onset: new Date('2026-12-06T22:00:00-05:00'), ends: inForce.ends }), NOW, TZ)?.tone).toBe('amber')
    for (const event of ['Small Craft Advisory', 'Gale Watch', 'Special Weather Statement', 'Dense Fog Advisory']) expect(alertLine(a({ event, ...inForce }), NOW, TZ)?.tone, event).toBe('amber')
  })
})

describe('the strip: one, at most two lines, fog in it', () => {
  const warn = a({ event: 'Gale Warning', onset: new Date('2026-12-06T08:00:00-05:00'), ends: new Date('2026-12-06T18:00:00-05:00') })
  it('the advisory and the fog share it: two lines, the advisory first, amber', () => {
    const s = alertStrip([SCA], { words: 'Fog possible until 11 AM', now: false }, NOW, TZ)
    expect(s.lines.map((l) => l.words)).toEqual(['Small Craft Advisory · starts midnight → Tue 7 AM', 'Fog possible until 11 AM'])
    expect(s.tone).toBe('amber')
    expect(s.more).toBe(0)
  })
  it(`never more than ${STRIP_MAX_LINES} lines: a warning in force first, then fog seen now, then the rest; what did not fit is counted`, () => {
    const s = alertStrip([SCA, warn], { words: 'Fog now', now: true }, NOW, TZ)
    expect(s.lines).toHaveLength(STRIP_MAX_LINES)
    expect(s.lines.map((l) => l.words)).toEqual(['Gale Warning · until 6 PM', 'Fog now'])
    expect(s.tone).toBe('warn')
    expect(s.more).toBe(1)
    expect(s.all.map((l) => l.kind)).toEqual(['alert', 'fog', 'alert'])
  })
  it('the point\'s and the marine zone\'s same alert are said once', () => {
    expect(alertStrip([SCA, { ...SCA, url: null }], null, NOW, TZ).lines).toHaveLength(1)
  })
  it('fog alone: its own tone, never red; nothing at all: no strip', () => {
    expect(alertStrip([], { words: 'Fog now', now: true }, NOW, TZ).tone).toBe('fog')
    expect(alertStrip([], null, NOW, TZ)).toMatchObject({ lines: [], tone: null })
  })
})

describe('the NWS answers keep the onset (else the effective time) and the text', () => {
  const props = { event: 'Small Craft Advisory', onset: '2026-12-07T00:00:00-05:00', effective: '2026-12-06T06:33:00-05:00', ends: '2026-12-08T07:00:00-05:00', expires: '2026-12-06T18:00:00-05:00', headline: 'Small Craft Advisory issued', description: ' * WHAT...North winds. ', senderName: 'NWS Wakefield VA', severity: 'Minor' }
  const id = 'https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.f7033f'
  it('a point\'s alerts', () => {
    const [p] = parseAlerts({ features: [{ id, properties: props }] })
    expect(p.onset?.toISOString()).toBe('2026-12-07T05:00:00.000Z')
    expect(p.ends?.toISOString()).toBe('2026-12-08T12:00:00.000Z')
    const [q] = parseAlerts({ features: [{ id, properties: { ...props, onset: null } }] })
    expect(q.onset?.toISOString()).toBe('2026-12-06T11:33:00.000Z')
    const [r] = parseAlerts({ features: [{ id, properties: { event: 'Small Craft Advisory' } }] })
    expect(r.onset).toBeNull()
    expect(r.ends).toBeNull()
  })
  it('a marine zone\'s alerts, with their page and text for the sheet', () => {
    const [m] = parseMarineAlerts({ features: [{ id, properties: props }] }, 'ANZ656')
    expect(m).toMatchObject({ event: 'Small Craft Advisory', zone: 'ANZ656', url: id, headline: 'Small Craft Advisory issued', description: '* WHAT...North winds.', sender: 'NWS Wakefield VA' })
    expect(m.onset?.toISOString()).toBe('2026-12-07T05:00:00.000Z')
    expect(m.ends?.toISOString()).toBe('2026-12-08T12:00:00.000Z')
    const [n] = parseMarineAlerts({ features: [{ id: 'https://elsewhere.example/x', properties: { event: 'Gale Warning', ends: null, expires: null } }] }, 'ANZ656')
    expect(n).toMatchObject({ onset: null, ends: null, url: null })
  })
})

describe('the gate\'s alert fixture (scripts/gate/fixtures.mjs nwsAlertFixture) reads as an upcoming advisory', () => {
  it('a future onset: amber, "starts … → …", for the home fit audit\'s alert looks', async () => {
    const { nwsAlertFixture } = await import('../scripts/gate/fixtures.mjs')
    const at = new Date('2026-11-02T15:30:00Z')
    const [p] = parseAlerts(nwsAlertFixture(at))
    expect(p.onset?.getTime()).toBe(at.getTime() + 10 * 3_600_000)
    expect(alertLine({ event: p.event, onset: p.onset ?? null, ends: p.ends, url: p.url }, at, TZ)).toMatchObject({ state: 'upcoming', tone: 'amber', words: 'Small Craft Advisory · starts 8:30 PM → Wed 7:30 AM' })
  })
})
