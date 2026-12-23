import { getMoonIllumination, getTimes } from 'suncalc'
import { describe, expect, it } from 'vitest'
import { FULL_MOON_MIN_LIT, FULL_MOON_SUNSET_MIN, fullMoonHeadline, fullMoonMoment, sunsetLeadWords } from './fullMoonHeadline.ts'
import { homeMoments, MOON_YIELDS_FROM, moonRowLine, pickMoment, skyMoment, type Moment } from './homeTiles.ts'
import { moonHomeMoment } from './moonMoment.ts'
import { moonTimesOnLocalDay } from './moonTimes.ts'
import { zonedTimeToUtc } from './timezone.ts'

/* Virginia Beach, the batch's own place (36.85, -75.98). */
const VB = { lat: 36.85, lon: -75.98 }
const TZ = 'America/New_York'
const at = (date: string, time: string) => zonedTimeToUtc(date, time, TZ) as Date
const head = (date: string, time = '12:00') => fullMoonHeadline(at(date, time), VB.lat, VB.lon, TZ)

/* The day's facts worked out here, apart from the headline, so a "no" is for the reason the test names. */
function day(date: string) {
  const noon = at(date, '12:00')
  const rise = moonTimesOnLocalDay(noon, VB.lat, VB.lon, TZ).rise as Date
  const sunset = getTimes(noon, VB.lat, VB.lon).sunset as Date
  return { lit: getMoonIllumination(rise).fraction, lead: Math.round((sunset.getTime() - rise.getTime()) / 60_000) }
}

describe('the full moon headline (SIMPLE-8d-2c, 6.2)', () => {
  it('fires on 23 Dec 2026 at VB: rises 4:22 PM NE (55°), 30 min before the 4:52 PM sunset (USNO: rise 16:22, set 16:52)', () => {
    const h = head('2026-12-23')
    expect(h).not.toBeNull()
    /* measurements/2026-12-22-moonrise-usno.md: the USNO's one answer, held within 5 min here. */
    const usnoRise = at('2026-12-23', '16:22')
    const usnoSet = at('2026-12-23', '16:52')
    expect(Math.abs(h!.rise.getTime() - usnoRise.getTime())).toBeLessThanOrEqual(5 * 60_000)
    expect(Math.abs(h!.sunset.getTime() - usnoSet.getTime())).toBeLessThanOrEqual(5 * 60_000)
    /* 55.0° at the rise (measurements/2026-12-22-moonrise-usno.md): NE on the 16 points, not the batch's example ENE. */
    expect(h!.compass).toBe('NE')
    expect(h!.lit).toBeGreaterThanOrEqual(FULL_MOON_MIN_LIT)
    expect(h!.leadMinutes).toBeGreaterThan(0)
    expect(h!.text).toBe('Full moon rises 4:22 PM NE, 30 min before sunset.')
  })

  it('stays until 30 min after the rise, says "rose" once it is up, and is gone after', () => {
    const h = head('2026-12-23')!
    const up = fullMoonHeadline(new Date(h.rise.getTime() + 10 * 60_000), VB.lat, VB.lon, TZ)
    expect(up?.text).toBe('Full moon rose 4:22 PM NE, 30 min before sunset.')
    expect(fullMoonHeadline(new Date(h.rise.getTime() + 31 * 60_000), VB.lat, VB.lon, TZ)).toBeNull()
  })

  it('a day the moon is not full says nothing (15 Dec, a thin moon)', () => {
    expect(day('2026-12-15').lit).toBeLessThan(FULL_MOON_MIN_LIT)
    expect(head('2026-12-15')).toBeNull()
  })

  it('a full moon rising more than 90 min from sunset says nothing (the days round 23 Dec that are 95% lit and over 90 min out)', () => {
    const dates = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-24', '2026-12-25', '2026-12-26']
    const far = dates.filter((date) => {
      const d = day(date)
      return d.lit >= FULL_MOON_MIN_LIT && Math.abs(d.lead) > FULL_MOON_SUNSET_MIN
    })
    /* A check that cannot fail is not a check: at least one such day is in the list. */
    expect(far.length).toBeGreaterThan(0)
    for (const date of far) expect(head(date)).toBeNull()
  })

  it('"after sunset" when the moon rises after the sun sets (24 Dec)', () => {
    const h = head('2026-12-24')
    expect(h).not.toBeNull()
    expect(h!.leadMinutes).toBeLessThan(0)
    expect(h!.text).toMatch(/^Full moon rises 5:\d\d PM [NESW]{1,3}, \d+ min after sunset\.$/)
  })

  it('the words for the gap', () => {
    expect(sunsetLeadWords(30)).toBe('30 min before sunset')
    expect(sunsetLeadWords(-49)).toBe('49 min after sunset')
    expect(sunsetLeadWords(0)).toBe('at sunset')
  })

  it('the home card: the headline is the moon card\'s line, its eyebrow the same rise\'s moment, and it beats the persona\'s rank', () => {
    const now = at('2026-11-24', '15:30')
    const h = fullMoonHeadline(now, VB.lat, VB.lon, TZ)
    const moon = moonHomeMoment(now, VB.lat, VB.lon, TZ)
    expect(moon?.which).toBe('supermoon')
    const card = fullMoonMoment(h, moon, now)!
    expect(card.line).toBe(h!.text)
    expect(card.line).toMatch(/^Full moon rises 4:\d\d PM ENE, \d+ min before sunset\.$/)
    expect(card.eyebrow).toBe(moon!.eyebrow)
    expect(card.target).toBe('sky-night')
    /* Drawn as its line alone: the batch's one line, and what fits the small phone's home screen. */
    expect(card.oneLine).toBe(true)
    const sky: Moment = { kind: 'sky', at: new Date(now.getTime() + 3_600_000), eyebrow: 'Sunset', line: 'Good color', target: 'sky' }
    expect(pickMoment([sky, card], 'surf', now)).toBe(card)
    /* 23 Dec is a Supermoon too (src/core/moonMoment.ts SUPERMOON_MAX_KM): its eyebrow, the headline's line. */
    const d23 = at('2026-12-23', '12:00')
    const c23 = fullMoonMoment(fullMoonHeadline(d23, VB.lat, VB.lon, TZ), moonHomeMoment(d23, VB.lat, VB.lon, TZ), d23)!
    expect(c23.line).toBe('Full moon rises 4:22 PM NE, 30 min before sunset.')
    expect(c23.eyebrow).toBe('Supermoon tonight · Wed 23')
  })

  it('no headline: the moon card stands as it was (or nothing)', () => {
    const now = at('2026-12-15', '12:00')
    const moon = moonHomeMoment(now, VB.lat, VB.lon, TZ)
    expect(fullMoonMoment(null, moon, now)).toBe(moon)
    expect(fullMoonMoment(null, null, now)).toBeNull()
  })

  /* SIMPLE-8d-2f 4c (Jwilly, 8d-2e section 0): the moon outranks the sunset only at a sunset call of 2 or lower. */
  it('the moon card yields to the sunset card at a call of 3 or more, and beats it at 2 or lower', () => {
    const now = at('2026-12-23', '15:00')
    const card = fullMoonMoment(fullMoonHeadline(now, VB.lat, VB.lon, TZ), moonHomeMoment(now, VB.lat, VB.lon, TZ), now)!
    expect(MOON_YIELDS_FROM).toBe(3)
    const sunset = getTimes(at('2026-12-23', '12:00'), VB.lat, VB.lon).sunset as Date
    /* A Go, Good (4), from the home's own builder: the sunset first (on cd05f16 the moon's always won). */
    const go = skyMoment({ kind: 'sunset', event: sunset, call: 'Go', from: null, sunDeg: 241, step: 4 }, now, TZ)!
    expect(go.step).toBe(4)
    expect(pickMoment([go, card], 'surf', now)).toBe(go)
    expect(pickMoment([card, go], 'shoot', now)).toBe(go)
    const base: Moment = { kind: 'sky', at: sunset, eyebrow: 'Sunset', line: 'x', target: 'sky' }
    expect(pickMoment([{ ...base, step: 3 }, card], 'surf', now)?.kind).toBe('sky')
    expect(pickMoment([{ ...base, step: 2 }, card], 'surf', now)).toBe(card)
    expect(pickMoment([{ ...base, step: 1 }, card], 'shoot', now)).toBe(card)
    /* SIMPLE-8d-2h step 1: the home builds a sunset card at 3 (Some color), not only for a Go; the moon is its row. */
    const three = skyMoment({ kind: 'sunset', event: sunset, call: 'Maybe', from: null, sunDeg: 241, step: 3 }, now, TZ)
    expect(three?.step).toBe(3)
    expect(three?.line).toMatch(/Some color/)
    expect(pickMoment([three, card], 'surf', now)).toBe(three)
    expect(moonRowLine([three, card], three)).toBe(card.line)
    expect(skyMoment({ kind: 'sunset', event: sunset, call: 'Maybe', from: null, sunDeg: 241, step: 2 }, now, TZ)).toBeNull()
    expect(moonRowLine([card], card)).toBeNull()
    expect(moonRowLine([go], go)).toBeNull()
    /* A short home (under 700 px) gives a 3's card back to the moon; a Go keeps it. */
    expect(pickMoment(homeMoments([three, card], true), 'surf', now)).toBe(card)
    expect(pickMoment(homeMoments([go, card], true), 'surf', now)).toBe(go)
    expect(pickMoment(homeMoments([three, card], false), 'surf', now)).toBe(three)
    /* A warning still beats them both. */
    const warn: Moment = { kind: 'warning', at: now, eyebrow: 'NWS · Gale Warning', line: 'In force now', target: 'weather' }
    expect(pickMoment([go, card, warn], 'surf', now)).toBe(warn)
  })
})
