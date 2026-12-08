import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { getPosition } from 'suncalc'
import { CEILING_FT, DRAMA_DECK_KT, dramaticSky, NEAR_KM, SUN_OVER_DEG, SUN_UNDER_DEG } from '../src/core/dramaticSky.ts'
import { FAST_CLOUD_KT, type LevelWind } from '../src/core/deckMotion.ts'
import { satRead, type SatRead } from '../src/core/goesNowcast.ts'
import { parseMetarSky } from '../src/core/metar.ts'
import { dramaNow, loadStationPlaces } from '../src/lib/dramaNow.ts'

/* Batch SIMPLE-7, H7: the stations' places load off the boot code; the briefing awaits them before keeping a report. */
beforeAll(() => loadStationPlaces())

/*
 * "DRAMATIC SKY NOW" (Batch SIMPLE-6, H9) on the two evenings the batch names:
 * 6 Dec, 4:15 to 4:45 PM near Norfolk (a dark deck, a bright yellow slot WSW
 * under it, moving fast: it must fire) and 4 Dec, the flat grey evening (it
 * must not). The station reports and the winds by height are the fetched ones
 * in the fixtures; the satellite lines are built from what was seen (no frame
 * was recorded): on 6 Dec cold cloud over you for 60 km toward the sun, then
 * clear; on 4 Dec the fixture's own cold kilometres, cloud to the end.
 */
const six = JSON.parse(readFileSync('fixtures/truth/2026-12-06-norfolk-sunset.json', 'utf8'))
const four = JSON.parse(readFileSync('fixtures/truth/2026-12-04-norfolk-sunset.json', 'utf8'))
const NORFOLK = { lat: 36.85, lon: -76.29 }
const KT = 3600 / 1852
const at = (day: string, hhmm: string) => new Date(`2026-12-${day}T${hhmm}:00-05:00`)

const reports = (list: { at: string; metar: string }[]) =>
  list.map((r) => {
    const sky = parseMetarSky(r.metar)
    if (sky === null) throw new Error(`no sky in ${r.metar}`)
    return { sky, at: r.at }
  })
/* The latest report of each station at `now`, as the briefing holds them. */
const latest = (list: { sky: ReturnType<typeof parseMetarSky> & object; at: string }[], now: Date) => {
  const by = new Map<string, { sky: (typeof list)[number]['sky']; at: string }>()
  for (const r of list) if (Date.parse(r.at) <= now.getTime() && (by.get(r.sky.station) === undefined || Date.parse(r.at) > Date.parse(by.get(r.sky.station)!.at))) by.set(r.sky.station, r)
  return [...by.values()]
}
const line = (atIso: string, coldKm: (km: number) => boolean, coldC: number, airC: number): SatRead => {
  const r = satRead(Array.from({ length: 41 }, (_, i) => ({ km: i * 10, c: coldKm(i * 10) ? coldC : airC })), new Date(atIso), airC)
  if (r === null) throw new Error('no read')
  return r
}

const sixSun = at('06', '16:48')
const sixReports = reports(six.inputs.nearby.metars)
const sixWinds = (six.inputs.nearby.windsAloft as { at: string; winds: LevelWind[] }[]).map((h) => ({ at: Date.parse(h.at), winds: h.winds }))
const sixLine = (now: Date) => line(new Date(now.getTime() - 10 * 60_000).toISOString(), (km) => km <= 60, -25, six.inputs.airC)
const sixAt = (hhmm: string) => {
  const now = at('06', hhmm)
  return dramaNow(NORFOLK, now, latest(sixReports, now), { read: sixLine(now), event: sixSun }, sixWinds)
}

describe('H9: 6 Dec, 4:15 to 4:45 PM near Norfolk', () => {
  it('the thresholds: a deck at or under 8,000 ft, 15 kt (SIMPLE-7: 20 kt was arbitrary), the sun under 15°', () => {
    expect([CEILING_FT, DRAMA_DECK_KT, SUN_UNDER_DEG, NEAR_KM]).toEqual([8000, 15, 15, 25])
    /* The stale-report rule's own speed (deckMotion.ts) is a different question and stays. */
    expect(FAST_CLOUD_KT).toBe(20)
  })
  it.each(['16:15', '16:23', '16:31', '16:37', '16:45'])('%s: "Dramatic sky now · dark deck, bright gap" toward the sun', (hhmm) => {
    const d = sixAt(hhmm)
    expect(d?.head).toBe('Dramatic sky now')
    expect(d?.line).toMatch(/^dark deck, bright gap (WSW|SW)$/)
    /* The cloud's name is in the why, never on the face. */
    expect(d?.why).toMatch(/KCPK, 21 km S, \d+ min old/)
    expect(d?.why).toMatch(/stratocumulus/)
    expect(`${d?.head} ${d?.line}`).not.toMatch(/stratocumulus|altocumulus|rare/i)
  })
  it('it never says "shelf-like edge": the app has no gust-front signal', () => {
    expect(sixAt('16:37')?.line).not.toMatch(/shelf/i)
  })
  /*
   * By 4:15 (SIMPLE-7, Section 0.2): the models' wind at the deck's layers for the 4 PM hour was
   * 18.7 kt at 850 hPa from 193° and 18.8 kt at 7,000 ft: under the old 20 kt (it fired only from
   * 4:31), over 15 kt. The first report of the deck (KCPK 4:15 PM) is the first minute it can say it.
   */
  it('the first minute it fires is 4:15 PM, the KCPK report of the deck; 4:14 has no deck yet', () => {
    expect(sixAt('16:15')).not.toBeNull()
    expect(sixAt('16:14')).toBeNull()
  })
  it('a deck moving under 15 kt still says nothing', () => {
    const now = at('06', '16:23')
    const slow = sixWinds.map((h) => ({ ...h, winds: h.winds.map((w) => ({ ...w, mps: 14.9 / KT })) }))
    expect(dramaNow(NORFOLK, now, latest(sixReports, now), { read: sixLine(now), event: sixSun }, slow)).toBeNull()
    const fast = sixWinds.map((h) => ({ ...h, winds: h.winds.map((w) => ({ ...w, mps: 15.1 / KT })) }))
    expect(dramaNow(NORFOLK, now, latest(sixReports, now), { read: sixLine(now), event: sixSun }, fast)?.head).toBe('Dramatic sky now')
  })
  it('each piece of evidence is needed: no satellite, a shut line, stale reports, slow winds or a high sun: nothing', () => {
    const now = at('06', '16:23')
    const st = latest(sixReports, now)
    expect(dramaNow(NORFOLK, now, st, null, sixWinds)).toBeNull()
    expect(dramaNow(NORFOLK, now, st, { read: line(now.toISOString(), () => true, -25, six.inputs.airC), event: sixSun }, sixWinds)).toBeNull()
    expect(dramaNow(NORFOLK, now, st, { read: sixLine(now), event: sixSun }, null)).toBeNull()
    expect(dramaNow(NORFOLK, now, st, { read: sixLine(now), event: sixSun }, sixWinds.map((h) => ({ ...h, winds: h.winds.map((w) => ({ ...w, mps: 5 })) })))).toBeNull()
    const later = at('06', '17:40')
    expect(dramaNow(NORFOLK, later, st, { read: sixLine(later), event: sixSun }, sixWinds)).toBeNull()
    const noon = at('06', '12:30')
    expect(dramaNow(NORFOLK, noon, latest(sixReports, at('06', '16:23')), { read: sixLine(noon), event: sixSun }, sixWinds)).toBeNull()
  })
  it('never after civil dusk: no sunlight is left for a bright gap (the sun under −6°)', () => {
    expect(SUN_OVER_DEG).toBe(-6)
    let fired = 0
    for (let m = 16 * 60; m <= 18 * 60; m += 1) {
      const hhmm = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
      if (sixAt(hhmm) === null) continue
      fired += 1
      /* suncalc 2.0 answers in degrees, as src/lib/dramaNow.ts reads it. */
      expect(getPosition(at('06', hhmm), NORFOLK.lat, NORFOLK.lon).altitude, hhmm).toBeGreaterThanOrEqual(-6)
    }
    expect(fired).toBeGreaterThan(0)
    expect(sixAt('17:44')).toBeNull()
  })
  it('the deck moves with its fastest layer, not its base alone: the 7,000 ft layer is the fast one', () => {
    const now = at('06', '16:23')
    const st = latest(sixReports, now)
    const kcpk = st.find((r) => r.sky.station === 'KCPK')
    expect(kcpk?.sky.groups.map((g) => `${g.amount}${g.baseFt}`)).toEqual(['BKN4000', 'BKN4600', 'BKN7000'])
    const baseOnly = { ...kcpk!, sky: { ...kcpk!.sky, groups: kcpk!.sky.groups.slice(0, 1) } }
    /* Winds that shear with height, one bearing: 10 kt at 1,500 m (the base's), 25 kt at 3,000 m; 7,000 ft reads about 16 kt. */
    const sheared = sixWinds.map((h) => ({ ...h, winds: [{ heightM: 1500, mps: 10 / KT, fromDeg: 240 }, { heightM: 3000, mps: 25 / KT, fromDeg: 240 }] }))
    expect(dramaNow(NORFOLK, now, [baseOnly], { read: sixLine(now), event: sixSun }, sheared)).toBeNull()
    expect(dramaNow(NORFOLK, now, st, { read: sixLine(now), event: sixSun }, sheared)?.why).toMatch(/the deck moving 16 kt \(the forecast wind at 7,000 ft\)/)
  })
})

describe('H9: 4 Dec, the flat grey evening near Norfolk, never', () => {
  const inp = four.inputs
  const sun = at('04', '16:48')
  const korf = reports([inp.korf.early, inp.korf.late])
  const winds = [{ at: Date.parse('2026-12-04T21:00:00Z'), winds: [{ heightM: 1500, mps: inp.windAloft.kt / 1.943844, fromDeg: inp.windAloft.fromDeg }, { heightM: 3000, mps: inp.windAloft.kt / 1.943844, fromDeg: inp.windAloft.fromDeg }] }]
  const cold = new Set<number>(inp.lineTowardSun.satColdKm)
  it.each(['16:15', '16:30', '16:45'])('%s: a low deck and fast wind, but the line toward the sun is cloud to the end: nothing', (hhmm) => {
    const now = at('04', hhmm)
    const read = line(new Date(now.getTime() - 10 * 60_000).toISOString(), (km) => cold.has(km) || km > 300, inp.lineTowardSun.satColdC, inp.airC)
    expect(dramaticSky({ now, stations: [], sat: null, winds: null, sunAltDeg: 5, sunAzDeg: 240 })).toBeNull()
    expect(dramaNow(NORFOLK, now, latest(korf, now), { read, event: sun }, winds)).toBeNull()
  })
})
