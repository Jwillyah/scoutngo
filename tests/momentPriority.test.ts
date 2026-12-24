import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MOMENT_RANK, pickMoment, skyMoment, warningMoment, type Moment, type MomentKind } from '../src/core/homeTiles.ts'
import { moonHomeMoment } from '../src/core/moonMoment.ts'

/*
 * THE MOMENT CARD'S ORDER (Batch SIMPLE-4, 3.6): an NWS warning beats
 * everything, the Supermoon included; then the persona's order. 24 Nov at
 * sunset a Shoot home showed the fish moment: pickMoment ranked sky first
 * for Shoot, but the sky moment only exists for a Likely (Go) call, so a
 * Possible evening left fish as the only card (the fish moment was then
 * removed by a548072, S7.1). The ranks are asserted for every persona.
 */
const TZ = 'America/New_York'
const VB = { lat: 36.851, lon: -75.98 }
const NOW = new Date('2026-11-24T20:30:00Z') /* 3:30 PM, the supermoon's evening */
const card = (kind: MomentKind, extra: Partial<Moment> = {}): Moment => ({ kind, at: new Date(NOW.getTime() + 3_600_000), eyebrow: kind, line: kind, target: 'weather', ...extra })

describe('an NWS warning beats everything', () => {
  const warn = warningMoment([{ event: 'Gale Warning', ends: new Date('2026-11-25T03:00:00Z') }], NOW, TZ)
  const supermoon = moonHomeMoment(NOW, VB.lat, VB.lon, TZ)

  it('the warning card, as the NWS names it, with its end', () => {
    expect(warn).toMatchObject({ kind: 'warning', eyebrow: 'NWS · Gale Warning', line: 'In force until 10 PM', target: 'weather' })
  })

  it('beats the Supermoon (always) and every persona’s first kind', () => {
    expect(supermoon?.always).toBe(true)
    for (const p of ['surf', 'shoot', 'weather', 'fish', 'drone', null] as const) {
      const all = [supermoon, card('sky'), card('glassy'), card('fish'), card('rain'), card('fog'), card('swell'), warn]
      expect(pickMoment(all, p, NOW)?.kind, String(p)).toBe('warning')
    }
  })

  it('only a Warning: an Advisory, a Watch or a Statement is not a card; an ended one is gone', () => {
    expect(warningMoment([{ event: 'Small Craft Advisory', ends: null }], NOW, TZ)).toBeNull()
    expect(warningMoment([{ event: 'Winter Storm Watch', ends: null }], NOW, TZ)).toBeNull()
    expect(warningMoment([{ event: 'Special Weather Statement', ends: null }], NOW, TZ)).toBeNull()
    expect(warningMoment([{ event: 'Gale Warning', ends: new Date(NOW.getTime() - 1) }], NOW, TZ)).toBeNull()
    expect(warningMoment([], NOW, TZ)).toBeNull()
  })

  it('no end given: "In force now", and it never ends on its own', () => {
    const w = warningMoment([{ event: 'Tornado Warning', ends: null }, { event: 'Flood Warning', ends: new Date('2026-11-25T03:00:00Z') }], NOW, TZ)
    expect(w).toMatchObject({ eyebrow: 'NWS · Tornado Warning', line: 'In force now · +1 more' })
    expect(w?.until).toBeUndefined()
  })

  it('the home builds it from the point’s and the marine zone’s alerts and hands it to pickMoment', () => {
    const src = readFileSync('src/components/TileHome.tsx', 'utf8')
    /* SIMPLE-8d-2i, 1: through the one alert list, the beach's own (src/core/beachAlerts.ts alertList). */
    expect(src).toMatch(/const listed = alertList\(play\.now\?\.alerts \?\? \[\], \(marine \?\? \[\]\)/)
    expect(src).toMatch(/warningMoment\(listed\.beach, now, timeZone\)/)
    expect(src).toMatch(/const found = homeMoments\(\[warnM, [^\n]*\n\s*const picked = pickMoment\(found,/)
  })
})

describe('then the persona’s order', () => {
  it('Shoot: a Likely sky beats fish, the moon’s non-Supermoon cards, surf, rain and fog', () => {
    const sky = skyMoment({ kind: 'sunset', event: new Date('2026-11-24T21:52:00Z'), call: 'Go', from: null, sunDeg: 245 }, NOW, TZ)
    expect(sky).not.toBeNull()
    expect(pickMoment([card('fish'), card('moonrise'), card('glassy'), card('rain'), card('fog'), card('swell'), sky], 'shoot', NOW)?.kind).toBe('sky')
  })

  it('every persona: the first kind of its rank that is on wins', () => {
    for (const [p, rank] of Object.entries(MOMENT_RANK) as [keyof typeof MOMENT_RANK, readonly MomentKind[]][]) {
      for (let i = 0; i < rank.length; i += 1) {
        const on = rank.slice(i).map((k) => card(k))
        expect(pickMoment(on.reverse(), p, NOW)?.kind, `${p} from ${rank[i]}`).toBe(rank[i])
      }
    }
  })

  it('Shoot ranks sky ahead of fish, and fish last', () => {
    expect(MOMENT_RANK.shoot[0]).toBe('sky')
    expect(MOMENT_RANK.shoot.indexOf('sky')).toBeLessThan(MOMENT_RANK.shoot.indexOf('fish'))
  })
})
