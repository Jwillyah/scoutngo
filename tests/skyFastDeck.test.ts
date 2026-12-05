import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { eventCall, type CallObs, type CallRead } from '../src/core/briefing.ts'
import { FAST_CLOUD_KT, FAST_DECK_FRESH_MS, staleFastDeck, windAtHeight, windsNear, type LevelWind } from '../src/core/deckMotion.ts'
import { fireVerdict } from '../src/core/fireOutlook.ts'
import { satRead, type SatRead } from '../src/core/goesNowcast.ts'
import { deckTruth, stationDeck } from '../src/core/layerTruth.ts'
import { parseMetarSky } from '../src/core/metar.ts'
import { forgetStationReports, nearestHour, parseFirePaths, pathsAt, stationSky } from '../src/lib/skyFireData.ts'
import { parseProfile } from '../src/lib/skyObsData.ts'

/*
 * FAST-CLOUD DAYS (Batch SIMPLE-4, 3.2). 30 Nov: the sunset was called
 * Likely from KNTU's 2:56 PM report, "broken 4,900 ft", 1.5 h old; the deck
 * blew through and the sky at the sunset was scattered. 14 Nov: broken
 * cumulus at 5-6k, good toward WSW (fixtures/truth/2026-11-14-vb-sunset.json).
 * 15 Nov: a whole-sky deck lit red-pink (fixtures/truth/2026-11-15-vb-sunset.json).
 *
 * The data (tests/data/sunset-<date>-vb-inland/): the models along the
 * sunset line, GOES-East band 13 at each stage, KNTU's reports from
 * weather.gov, and Open-Meteo's archived pressure levels for the app's own
 * profile question (scripts/capture-sunset-1130.mjs). 30 Nov's satellite
 * stages are carried to the sunset by the 500 hPa wind, as the app reads
 * them; 14 and 15 Nov's were kept without drift (scripts/capture-sunset-1114-1115.mjs).
 * The sky at 30 Nov's sunset is IEM's archive of KNTU (asos-iem.csv, fetched
 * 30 Nov with the app's User-Agent): weather.gov's list has no 4:56 PM report.
 */
const KT = 0.514444

function day(date: string) {
  const dir = `tests/data/sunset-${date}-vb-inland`
  const kept = JSON.parse(readFileSync(`${dir}/paths.json`, 'utf8'))
  const event = new Date(kept.event)
  const venue = kept.venue as { lat: number; lon: number }
  const paths = pathsAt(parseFirePaths(kept.payload)!, nearestHour(event))
  const metars = readFileSync(`${dir}/metars.txt`, 'utf8').trim().split('\n').map((l) => ({ at: new Date(l.slice(0, 25)), raw: l.slice(26) })).filter((m) => m.raw !== '')
  const profile = parseProfile(JSON.parse(readFileSync(`${dir}/profile.json`, 'utf8')).payload, event)
  if (profile === null) throw new Error(`${date}: no profile`)
  const winds = (t: Date) => windsNear(profile.windsByHour, t)
  const sat = (stage: string): SatRead | null => {
    const g = JSON.parse(readFileSync(`${dir}/goes-${stage}.json`, 'utf8'))
    return satRead(g.samples, new Date(g.frame), g.airC)
  }
  const report = (hhmmZ: string) => {
    const m = metars.find((x) => x.at.toISOString().slice(11, 16) === hhmmZ)
    if (m === undefined) throw new Error(`${date}: no ${hhmmZ}Z report`)
    return { sky: parseMetarSky(m.raw)!, at: m.at }
  }
  /** The call at `minBefore` the sunset from `station`, with the wind by height (after) or without it (before). */
  const call = (minBefore: number, station: { sky: ReturnType<typeof parseMetarSky> & object; at: Date }, s: SatRead | null, withWinds: boolean): CallRead => {
    const now = new Date(event.getTime() - minBefore * 60_000)
    const v = fireVerdict(paths, { event, kind: 'sunset', venue, station })
    const deck = stationDeck(station.sky)
    const obs: CallObs = { venue, truth: deck === null ? null : deckTruth({ station: deck }), gap: null, sky: station, ...(withWinds ? { winds } : {}) }
    return eventCall(v, 'sunset', event, now, s, obs)
  }
  return { event, venue, profile, winds, sat, report, call }
}

describe('the wind a reported deck moves with', () => {
  it('interpolates between levels by height, in components', () => {
    const ls: LevelWind[] = [
      { heightM: 1500, mps: 10, fromDeg: 270 },
      { heightM: 3000, mps: 20, fromDeg: 270 },
    ]
    expect(windAtHeight(ls, 2250)?.mps).toBeCloseTo(15, 9)
    expect(windAtHeight(ls, 2250)?.fromDeg).toBeCloseTo(270, 9)
    expect(windAtHeight(ls, 1000)?.mps).toBe(10)
    expect(windAtHeight(ls, 400)).toBeNull()
    expect(windAtHeight(ls, 3500)).toBeNull()
    expect(windAtHeight([], 2000)).toBeNull()
    /* North and south of west at the same speed: west, a little slower. */
    const w = windAtHeight([{ heightM: 0, mps: 10, fromDeg: 250 }, { heightM: 100, mps: 10, fromDeg: 290 }], 50)
    expect(w?.fromDeg).toBeCloseTo(270, 6)
    expect(w?.mps).toBeLessThan(10)
  })

  it('30 Nov at KNTU’s 4,900 ft: 24 kt when the 2:56 PM report was made, 14 kt by the sunset (the archive)', () => {
    const d = day('2026-11-30')
    const atReport = windAtHeight(d.winds(new Date('2026-11-30T19:56:00Z'))!, 4900 * 0.3048)!
    const atEvent = windAtHeight(d.winds(d.event)!, 4900 * 0.3048)!
    expect(atReport.mps / KT).toBeGreaterThan(FAST_CLOUD_KT)
    expect(Math.round(atReport.mps / KT)).toBe(24)
    expect(Math.round(atEvent.mps / KT)).toBe(14)
  })
})

describe('30 Nov: an old report under fast cloud does not hold up Likely', () => {
  const d = day('2026-11-30')
  const held = d.report('19:56')

  it('the sky at the sunset was scattered: KNTU 4:56 PM (IEM), and the 2:56 PM report the call read was broken 4,900 ft', () => {
    const iem = readFileSync('tests/data/sunset-2026-11-30-vb-inland/asos-iem.csv', 'utf8').split('\n').find((l) => l.startsWith('NTU,2026-11-30 21:56'))
    expect(iem).toBeDefined()
    expect(iem).toMatch(/KNTU 302156Z .* FEW030 SCT250 /)
    expect(held.sky.groups).toEqual([{ amount: 'BKN', baseFt: 4900 }])
    /* The satellite carried to the sunset sees no cold cloud over you at any stage. */
    for (const s of ['T-90', 'T-60', 'T-30']) expect(d.sat(s)?.overCold, s).toBe(0)
  })

  it('before: Likely from the 2:56 PM report until it was 75 min old (T-38), while the satellite saw the way to the sun open', () => {
    for (const [min, stage] of [[80, 'T-90'], [60, 'T-60'], [45, 'T-60']] as const) {
      expect(d.call(min, held, d.sat(stage), false).call, `T-${min}`).toBe('Go')
    }
    /* Batch SIMPLE-5, A1.1: the 4:10 PM frame has cloud to the end of the line toward the sun, so no Likely from T-40 by any rule. */
    expect(d.call(40, held, d.sat('T-30'), false).call).toBe('Maybe')
    expect(d.call(40, held, d.sat('T-30'), false).why).toMatch(/^Not Likely: Gap to the \w+: shut · satellite cloud to the end\./)
  })

  it('after: Possible once the report is over 45 min old, and the why says how far the deck has gone', () => {
    for (const [min, stage] of [[60, 'T-60'], [45, 'T-60'], [40, 'T-30']] as const) {
      const r = d.call(min, held, d.sat(stage), true)
      expect(r.call, `T-${min}`).toBe('Maybe')
      expect(r.call).not.toBe('Go')
    }
    const moved = staleFastDeck({ station: 'KNTU', at: held.at, baseFt: 4900 }, d.winds, d.sat('T-60'), 'sunset', d.event, new Date(d.event.getTime() - 60 * 60_000))
    expect(moved).toMatchObject({ gone: true, satOver: 0, ageMin: 52 })
    expect(Math.round(moved!.kt)).toBe(24)
    expect(moved!.line).toBe('KNTU\'s report is 52 min old and the cloud moves at 24 kt: by the sunset that deck is about 80 km on, and the satellite sees 0% cloud over you then')
  })

  it('while the report is fresh (45 min or less) it stands: Likely at T-80', () => {
    expect(d.call(80, held, d.sat('T-90'), true).call).toBe('Go')
    expect(new Date(d.event.getTime() - 80 * 60_000).getTime() - held.at.getTime()).toBeLessThanOrEqual(FAST_DECK_FRESH_MS)
  })

  it('at 4:18 PM neither report makes Likely now: the satellite\'s line toward the sun is cloud to the end (Batch SIMPLE-5, A1.1; before it, the 4:12 PM report made Likely and the 3:56 PM one Possible)', () => {
    expect(d.call(30, d.report('21:12'), d.sat('T-30'), true).call).toBe('Maybe')
    expect(d.call(30, d.report('20:56'), d.sat('T-30'), true).call).toBe('Maybe')
  })
})

describe('14 and 15 Nov stay as the field saw them', () => {
  it('14 Nov (good toward WSW): Possible or better at T-60 and T-30 with the wind by height, toward WSW', () => {
    const d = day('2026-11-14')
    for (const [min, stage] of [[60, 'T-60'], [30, 'T-30']] as const) {
      const now = new Date(d.event.getTime() - min * 60_000)
      const r = d.call(min, latest(d, now), d.sat(stage), true)
      expect(['Go', 'Maybe'], `T-${min}`).toContain(r.call)
      expect(r.why).not.toMatch(/look E|behind you/)
    }
  })

  it('15 Nov (FIRE): still Likely at T-60 and T-30: the satellite carried to the sunset has the deck over you', () => {
    const d = day('2026-11-15')
    for (const [min, stage] of [[60, 'T-60'], [30, 'T-30']] as const) {
      const now = new Date(d.event.getTime() - min * 60_000)
      const r = d.call(min, latest(d, now), d.sat(stage), true)
      expect(r.call, `T-${min}`).toBe('Go')
      expect(d.sat(stage)?.overCold).toBe(1)
    }
  })
})

/** The newest of the day's reports at `now`. */
function latest(d: ReturnType<typeof day>, now: Date) {
  const order = ['17:56', '18:56', '19:56', '20:56', '21:56', '22:56']
  let best = d.report('17:56')
  for (const t of order) {
    try {
      const r = d.report(t)
      if (r.at <= now) best = r
    } catch {
      /* not every day has every hour */
    }
  }
  return best
}

describe('a station report never steps back in time', () => {
  beforeEach(() => forgetStationReports())
  const nws = (raw: string, at: string) => Response.json({ properties: { rawMessage: raw, timestamp: at } })
  it('2:56 PM from weather.gov, then 4:12 PM from the METAR source, then weather.gov’s 3:56 PM: 4:12 PM stays', async () => {
    /* At each ask: what weather.gov had, and what the METAR source had (null: down). */
    const asks = [
      { now: '2026-11-30T21:10:00Z', nws: ['KNTU 301956Z 30015G22KT 10SM BKN049 19/08 A2986', '2026-11-30T19:56:00+00:00'], metar: null },
      { now: '2026-11-30T21:20:00Z', nws: ['KNTU 301956Z 30015G22KT 10SM BKN049 19/08 A2986', '2026-11-30T19:56:00+00:00'], metar: 'METAR KNTU 302112Z 36010G23KT 10SM BKN050 17/09 A2991' },
      { now: '2026-11-30T21:30:00Z', nws: ['KNTU 302056Z 34014G23KT 10SM SCT060 BKN220 18/08 A2989', '2026-11-30T20:56:00+00:00'], metar: null },
    ]
    const seen: string[] = []
    for (const a of asks) {
      const f = (async (input: RequestInfo | URL) => (String(input).includes('weather.gov') ? nws(a.nws[0], a.nws[1]) : a.metar === null ? new Response('', { status: 502 }) : Response.json({ metar: a.metar }))) as typeof fetch
      const st = await stationSky('KNTU', f, new Date(a.now))
      seen.push(new Date(st!.at).toISOString().slice(11, 16))
    }
    expect(seen).toEqual(['19:56', '21:12', '21:12'])
  })
  it('a newer report replaces the kept one', async () => {
    const f1 = (async () => nws('KNTU 302112Z 36010G23KT 10SM BKN050 17/09 A2991', '2026-11-30T21:12:00+00:00')) as typeof fetch
    const f2 = (async () => nws('KNTU 302156Z 36010KT 10SM FEW030 SCT250 14/09 A2994', '2026-11-30T21:56:00+00:00')) as typeof fetch
    expect((await stationSky('KNTU', f1, new Date('2026-11-30T21:20:00Z')))?.at).toBe('2026-11-30T21:12:00+00:00')
    expect((await stationSky('KNTU', f2, new Date('2026-11-30T22:00:00Z')))?.at).toBe('2026-11-30T21:56:00+00:00')
  })
})

describe('the briefing gives the call the wind by height', () => {
  it('from the sky observations’ profile, at any instant', () => {
    const src = readFileSync('src/lib/useBriefing.ts', 'utf8')
    expect(src).toMatch(/winds: obsHere\?\.profile == null \? null : \(t: Date\) => windsNear\(/)
  })
})
