import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { eventCall, type CallRead } from '../src/core/briefing.ts'
import { fireVerdict, type FireContext, type FireVerdict } from '../src/core/fireOutlook.ts'
import { satRead, type SatRead } from '../src/core/goesNowcast.ts'
import { parseMetarSky, type MetarSky } from '../src/core/metar.ts'
import { capCall, lineCovered, lowMid, satOvercast, stationOvercast, sunBehindCloud, LINE_DECK_PCT } from '../src/core/overcastCap.ts'
import { withDoubt } from '../src/core/skyNow.ts'
import { skyStep } from '../src/core/skyStep.ts'
import { lightCell } from '../src/core/statStrip.ts'
import { parseFirePaths, pathsAt } from '../src/lib/skyFireData.ts'

/*
 * SIMPLE-8d-1, 3.2-3.4: THE OVERCAST CAP, THE LAST HOUR, THE GOLDEN WORDS.
 *
 * WHERE THE INPUTS COME FROM. The batch's replay days (9, 11, 12, 13 Dec, the
 * 14 Dec NC pin) have no stored inputs in the repo: no model paths, no
 * station report, no satellite frame was kept for any of them (fixtures/truth
 * stops at 6 Dec; tests/data has no sky data after 30 Nov). 9 Dec has only
 * the page's words, rebuilt as a verdict in tests/skyPage1209.test.ts (step 1
 * there, before and after this change). So the cap is replayed on the
 * mornings the repo does hold, each the forecast API's figures kept by
 * scripts/measure-sky-fire.mjs (tests/data/sky-fire-*-sunrise.json), KORF's
 * METARs from the Iowa Environmental Mesonet archive (tests/data/
 * korf-sunrise-metars.txt) and the GOES frame toward the sun (tests/data/
 * goes-*.json):
 *
 *   11 Oct  overcast at 900 ft in rain (KORF 0951Z +RA OVC009), every model's
 *           low deck on the line: the 14 Dec NC pin's shape. Expect 1.
 *   29 Oct  a low deck lit from under: it fired. Never capped.
 *   2 Nov   high cirrus over a clear low horizon: it fired. Never capped.
 */
const PIER = { lat: 36.8435575, lon: -75.9713104 }
const METARS = readFileSync('tests/data/korf-sunrise-metars.txt', 'utf8')
  .split('\n')
  .filter((l) => l.startsWith('ORF,'))
  .map((l) => {
    const [, t, m] = l.split(',')
    return { at: new Date(`${t.replace(' ', 'T')}:00Z`), sky: parseMetarSky(m) }
  })
  .filter((m): m is { at: Date; sky: MetarSky } => m.sky !== null)

function morning(date: string) {
  const fx = JSON.parse(readFileSync(`tests/data/sky-fire-${date}-sunrise.json`, 'utf8')) as { payload: unknown; hour: string; event: string }
  const paths = pathsAt(parseFirePaths(fx.payload)!, fx.hour)
  const event = new Date(fx.event)
  const g = JSON.parse(readFileSync(`tests/data/goes-${date}.json`, 'utf8')) as { frame: string; airC: number | null; samples: { km: number; c: number | null }[] }
  const sat = satRead(g.samples, new Date(g.frame), g.airC)
  /* The page at the satellite's frame plus ten minutes, with the last report before it. */
  const now = new Date(new Date(g.frame).getTime() + 10 * 60_000)
  const station = METARS.filter((m) => m.at.getTime() <= now.getTime()).sort((a, b) => b.at.getTime() - a.at.getTime())[0] ?? null
  const ctx: FireContext = { event, kind: 'sunrise', venue: PIER, aod: 0.1, station: station === null ? null : { sky: station.sky, at: station.at } }
  const verdict = fireVerdict(paths, ctx)
  const read = eventCall(verdict, 'sunrise', event, now, sat, { venue: PIER, sky: station })
  return { verdict, sat, station, now, event, read }
}

describe('the replays the repo holds', () => {
  it('11 Oct, overcast at 900 ft in rain and every model\'s deck on the line: capped, 1', () => {
    const { verdict, sat, station, now, read } = morning('2026-10-11')
    /* The evidence, printed in the failure message when it fails. */
    expect(lineCovered(verdict?.lineCover), JSON.stringify(verdict?.lineCover)).toBe(true)
    /* The report before the page: KORF 0951Z +RA BR OVC009. */
    expect(stationOvercast(station, now)?.baseFt).toBe(900)
    expect(sat).not.toBeNull()
    expect(read.call).toBe('Skip')
    expect(read.capped).toMatch(/^Overcast/)
    expect(skyStep(read)).toBe(1)
  })
  for (const date of ['2026-10-29', '2026-11-02']) {
    it(`${date}, it fired: never capped`, () => {
      const { read, verdict } = morning(date)
      expect(read.capped ?? null, `${JSON.stringify(verdict?.lineCover)} ${read.why}`).toBeNull()
      expect(lineCovered(verdict?.lineCover)).toBe(false)
    })
  }
})

/* The rule on built inputs: not a replay, the cap's edges. */
const EVENT = new Date('2026-12-14T21:48:00Z')
const at = (minBefore: number) => new Date(EVENT.getTime() - minBefore * 60_000)
const ovc = (base: string, now: Date) => ({ sky: parseMetarSky(`KHSE 142051Z 18015KT 3SM RA OVC${base} 14/13 A2980`) as MetarSky, at: new Date(now.getTime() - 20 * 60_000) })
const bkn = (now: Date) => ({ sky: parseMetarSky('KHSE 142051Z 18015KT 10SM BKN040 14/13 A2980') as MetarSky, at: new Date(now.getTime() - 20 * 60_000) })
const maybe: CallRead = { kind: 'sunset', event: EVENT, call: 'Maybe', why: 'Possible: 2 of 5 models see lit high cloud.', confirmed: false, colorFrom: null, colorTo: null, setUp: null, agree: 2, of: 5, glowAgree: 2, meanLit: true }
const go: CallRead = { ...maybe, call: 'Go', agree: 4, why: 'Likely.' }
const covered = Array.from({ length: 8 }, () => 95)
const sat = (o: Partial<SatRead>): SatRead => ({ at: at(60), groundC: 14, canvas: true, blocked: false, farCold: 0.9, overCold: 0.95, farDeep: 0.1, line: '', samples: [], ...o })

describe('the overcast cap', () => {
  it('the deck on the line and the station overcast: 1, at any lead (the 14 Dec NC pin at 9:24 AM)', () => {
    const now = at(7 * 60)
    const r = capCall(maybe, { lineCover: covered, sat: null, station: ovc('012', now), lineOpen: false, event: EVENT, now })
    expect(r.call).toBe('Skip')
    expect(skyStep(r)).toBe(1)
    expect(r.why).toContain('reports overcast at 1,200 ft')
  })
  it('the deck on the line and the satellite overcast, no station: 1', () => {
    const now = at(90)
    expect(skyStep(capCall(maybe, { lineCover: covered, sat: sat({}), station: null, lineOpen: false, event: EVENT, now }))).toBe(1)
  })
  it('the deck on the line but nothing seen says overcast (a broken report, no satellite): not capped', () => {
    const now = at(90)
    expect(capCall(maybe, { lineCover: covered, sat: null, station: bkn(now), lineOpen: false, event: EVENT, now })).toBe(maybe)
  })
  it('the station overcast but a break on the line (the light gets under): not capped', () => {
    const now = at(90)
    const broken = [95, 95, 95, 90, 60, 40, 30, 30]
    expect(capCall(maybe, { lineCover: broken, sat: null, station: ovc('030', now), lineOpen: false, event: EVENT, now })).toBe(maybe)
  })
  it('a line the forecast did not fill, or a verdict kept before the line was: no cap', () => {
    const now = at(90)
    expect(lineCovered([95, 95, null, 95])).toBe(false)
    expect(lineCovered(undefined)).toBe(false)
    expect(capCall(maybe, { lineCover: undefined, sat: null, station: ovc('012', now), lineOpen: false, event: EVENT, now })).toBe(maybe)
  })
  it('a stale report says nothing', () => {
    const now = at(90)
    expect(stationOvercast({ ...ovc('012', now), at: new Date(now.getTime() - 2 * 3_600_000) }, now)).toBeNull()
  })
  it('the station doubt does not lift a capped Skip back to a Maybe', () => {
    const now = at(90)
    const r = capCall(maybe, { lineCover: covered, sat: null, station: ovc('012', now), lineOpen: false, event: EVENT, now })
    expect(withDoubt(r, { line: 'KHSE sees overcast mid cloud now · models clear it by 4:48 PM', layers: ['mid'] })).toBe(r)
  })
  it('low and mid together: the share of the sky either covers', () => {
    expect(lowMid(50, 50)).toBe(75)
    expect(lowMid(100, 0)).toBe(100)
    expect(lowMid(null, 50)).toBeNull()
  })
})

describe('the last hour: what is seen overrides the forecast, up or down', () => {
  it('down: the station overcast and the satellite shut in the last hour make a Likely a Skip, the models\' line or not', () => {
    const now = at(40)
    const r = capCall(go, { lineCover: [40, 40, 40, 40, 40, 40, 40, 40], sat: sat({ blocked: true }), station: ovc('025', now), lineOpen: false, event: EVENT, now })
    expect(r.call).toBe('Skip')
    expect(skyStep(r)).toBe(1)
    expect(r.why).toContain('last hour')
  })
  it('down needs the last hour: at T-2h the models\' clear line keeps the call', () => {
    const now = at(120)
    expect(capCall(go, { lineCover: [40, 40, 40, 40, 40, 40, 40, 40], sat: sat({ blocked: true }), station: ovc('025', now), lineOpen: false, event: EVENT, now })).toBe(go)
  })
  it('up: the satellite sees the way to the sun open, so a reported deck is lit from under, and no cap takes it', () => {
    const now = at(40)
    const open = sat({ farCold: 0.1, overCold: 0.9 })
    expect(satOvercast(open)).toBe(false)
    expect(capCall(go, { lineCover: covered, sat: open, station: ovc('065', now), lineOpen: false, event: EVENT, now })).toBe(go)
  })
  it('up: the stations along the sun\'s line read open', () => {
    const now = at(40)
    expect(capCall(go, { lineCover: covered, sat: sat({}), station: ovc('065', now), lineOpen: true, event: EVENT, now })).toBe(go)
  })
})

describe('"Golden light · N min left" only when the sun is expected to be seen', () => {
  const next = { kind: 'now' as const, minutesLeft: 21 }
  it('the sun expected: the minutes', () => {
    expect(lightCell(next as never, EVENT, 3, 'America/New_York', undefined, false)).toBe('Golden light · 21 min left')
  })
  it('behind cloud: no minutes', () => {
    expect(lightCell(next as never, EVENT, 3, 'America/New_York', undefined, true)).toBe('Golden hour · sun behind cloud')
  })
  it('behind cloud is the capped call, or the models\' low and mid over the spot at the overcast line', () => {
    expect(sunBehindCloud({ capped: 'Overcast to the horizon' }, null, null)).toBe(true)
    expect(sunBehindCloud(null, LINE_DECK_PCT, 0)).toBe(true)
    expect(sunBehindCloud(null, 30, 20)).toBe(false)
    expect(sunBehindCloud(null, null, null)).toBe(false)
  })
})

/* The verdict carries the line the cap reads, from the models' mean path. */
describe('the verdict\'s line', () => {
  it('one figure per point of the sun\'s line, PATH_KM', () => {
    const { verdict } = morning('2026-10-11')
    expect((verdict as FireVerdict).lineCover).toHaveLength(8)
  })
})
