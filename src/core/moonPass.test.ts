import { describe, expect, it } from 'vitest'
import { fishModel, moonLine } from '../lib/fishPage.ts'
import { DEFAULT_UNITS } from '../lib/units.ts'
import { moonRiseSet2 } from './ephemeris2.ts'
import { getMoonArc } from './moonArc.ts'
import { moonHomeMoment } from './moonMoment.ts'
import { moonMoments, tonightMoon } from './moonNights.ts'
import { cardDay, dayWord, moonPass } from './moonPass.ts'
import { moonTonight } from './sunMoonNight.ts'

/*
 * ONE MOON (Batch SIMPLE-4, 3.1). Three moonsets were on the phone at once:
 * at 5 PM on Tue 24 Nov the Sky card, the map and the Fish page said 7:00 AM
 * (that morning's set, already past), the Night page 8:15 AM Wed. Each
 * screen's own function is asserted here, not a copy (failure-modes.md, C).
 */
const VB = { lat: 36.851, lon: -75.98 }
const NY = 'America/New_York'
const HOUR = 3_600_000
const MIN = 60_000

const nows = (): Date[] => {
  const out: Date[] = []
  for (let t = Date.parse('2026-11-18T05:00:00Z'); t <= Date.parse('2026-12-08T05:00:00Z'); t += 2 * HOUR + 17 * MIN) out.push(new Date(t))
  return out
}

describe('every screen reads the same rise and set', () => {
  it('the map/time bar, the Night page, the Night tab and the Fish page agree with moonPass at every instant', () => {
    let n = 0
    for (const now of nows()) {
      const p = moonPass(now, VB.lat, VB.lon, NY)
      const arc = getMoonArc(now, VB.lat, VB.lon)
      const night = moonTonight(now, VB.lat, VB.lon, NY)
      const tab = tonightMoon(now, VB.lat, VB.lon, NY)
      const fish = moonLine(now, VB, NY)
      const tag = now.toISOString()
      for (const [name, rise, set] of [
        ['moonArc', arc.rise?.at ?? null, arc.set?.at ?? null],
        ['moonTonight', night.rise?.at ?? null, night.set?.at ?? null],
        ['tonightMoon', tab.rise?.at ?? null, tab.set?.at ?? null],
        ['fishPage', fish.rise, fish.set],
      ] as const) {
        expect(rise?.getTime(), `${name} rise ${tag}`).toBe(p.rise?.getTime())
        expect(set?.getTime(), `${name} set ${tag}`).toBe(p.set?.getTime())
      }
      expect(night.up).toBe(p.up)
      n += 1
    }
    expect(n).toBeGreaterThan(150)
  })

  it('24 Nov, 5 PM: the moon is up and sets 8:15 AM Wed, not 7:00 AM that morning', () => {
    const now = new Date('2026-11-24T22:00:00Z')
    const p = moonPass(now, VB.lat, VB.lon, NY)
    expect(p.up).toBe(true)
    expect(p.set?.toISOString()).toBe('2026-11-25T13:15:00.000Z')
    expect(getMoonArc(now, VB.lat, VB.lon).set?.at.toISOString()).toBe('2026-11-25T13:15:00.000Z')
    expect(moonLine(now, VB, NY).next).toBe('sets 8:15a tomorrow')
  })

  it('the set is never in the past and the rise never after the set', () => {
    for (const now of nows()) {
      const p = moonPass(now, VB.lat, VB.lon, NY)
      if (p.set !== null) expect(p.set.getTime()).toBeGreaterThan(now.getTime())
      if (p.rise !== null && p.set !== null) expect(p.rise.getTime()).toBeLessThan(p.set.getTime())
      if (!p.up && p.rise !== null) expect(p.rise.getTime()).toBeGreaterThan(now.getTime())
    }
  })

  it('the Fish page names the set’s day when it is not today', () => {
    const m = fishModel({ now: new Date('2026-11-24T22:00:00Z'), venue: VB, timeZone: NY, units: DEFAULT_UNITS, extremes: [], month: null, extra: null, wind: null, facing: null, water: null })
    expect(m.sub).toBe('Moonrise 4:38p · moonset 8:15a tomorrow')
  })
})

describe('the one moon, against a second ephemeris (src/core/ephemeris2.ts, Meeus, no suncalc)', () => {
  /*
   * The same approach as src/core/sunMoonNight.ephemeris.test.ts and
   * measurements/2026-11-24-day-sheet-fixture.md: the second source works the
   * pass out on its own (the last limb crossing before now decides up or down,
   * then the rise and the set after it) and every time must be within 5 min.
   */
  const PLACES = [
    { name: 'Virginia Beach', lat: 36.851, lon: -75.98, tz: NY },
    { name: 'Denver', lat: 39.74, lon: -104.99, tz: 'America/Denver' },
    { name: 'Miami', lat: 25.76, lon: -80.19, tz: NY },
  ]
  for (const place of PLACES) {
    it(`${place.name}: up or down, rise and set within 5 min at every instant`, () => {
      let compared = 0
      let worst = 0
      for (const now of nows()) {
        const p = moonPass(now, place.lat, place.lon, place.tz)
        const ev = moonRiseSet2(new Date(now.getTime() - 30 * HOUR), new Date(now.getTime() + 54 * HOUR), place.lat, place.lon)
        const last = [...ev].reverse().find((e) => e.at.getTime() <= now.getTime())
        const up2 = last?.rising ?? false
        const rise2 = up2 ? last!.at : ev.find((e) => e.rising && e.at.getTime() > now.getTime())?.at
        const set2 = ev.find((e) => !e.rising && e.at.getTime() > (rise2 ?? now).getTime())?.at
        /* Within 5 minutes of a crossing the two sources may honestly disagree on up or down. */
        const nearCrossing = ev.some((e) => Math.abs(e.at.getTime() - now.getTime()) <= 5 * MIN)
        if (nearCrossing) continue
        expect(p.up, `${place.name} up ${now.toISOString()}`).toBe(up2)
        for (const [ours, second, what] of [[p.rise, rise2, 'rise'], [p.set, set2, 'set']] as const) {
          if (ours === null || second === undefined) {
            expect(ours === null, `${place.name} ${what} ${now.toISOString()} ours ${ours?.toISOString()} second ${second?.toISOString()}`).toBe(second === undefined)
            continue
          }
          const gap = Math.abs(ours.getTime() - second.getTime())
          worst = Math.max(worst, gap)
          expect(gap, `${place.name} ${what} ${now.toISOString()}`).toBeLessThanOrEqual(5 * MIN)
          compared += 1
        }
      }
      expect(compared).toBeGreaterThan(250)
      console.log(`one moon vs ephemeris2, ${place.name}: ${compared} times, worst ${Math.round(worst / 1000)} s`)
    })
  }
})

describe('a card a month out names its month', () => {
  it('cardDay: this week "Tue 24", beyond it "Wed 23 Dec"', () => {
    expect(cardDay('2026-11-24', '2026-11-24')).toBe('Tue 24')
    expect(cardDay('2026-11-30', '2026-11-24')).toBe('Mon 30')
    expect(cardDay('2026-12-01', '2026-11-24')).toBe('Tue 1 Dec')
    expect(cardDay('2026-12-23', '2026-11-24')).toBe('Wed 23 Dec')
  })

  it('24 Nov evening: the Night tab’s next Moonset at sunrise card is 23 Dec and says so', () => {
    const ms = moonMoments(new Date('2026-11-24T22:00:00Z'), VB.lat, VB.lon, NY)
    const set = ms.find((m) => m.kind === 'moonset-at-sunrise')
    expect(set?.date).toBe('2026-12-23')
    expect(set?.day).toBe('Wed 23 Dec')
  })

  it('the home’s moon card on the supermoon evening still says "Tue 24"', () => {
    const m = moonHomeMoment(new Date('2026-11-24T20:00:00Z'), VB.lat, VB.lon, NY)
    expect(m?.eyebrow).toMatch(/· Tue 24$/)
  })

  it('dayWord', () => {
    const ref = new Date('2026-11-24T22:00:00Z')
    expect(dayWord(new Date('2026-11-24T23:00:00Z'), ref, NY)).toBe('')
    expect(dayWord(new Date('2026-11-25T13:15:00Z'), ref, NY)).toBe(' tomorrow')
    expect(dayWord(new Date('2026-11-23T13:15:00Z'), ref, NY)).toBe(' yesterday')
  })
})
