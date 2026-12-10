/*
 * A REPORTED DECK ON A WINDY DAY (Batch SIMPLE-4, 3.2; 30 Nov sunset).
 *
 * The sunset was called Likely from KNTU's 2:56 PM report, "broken 4,900
 * ft", an hour and a half old. The wind at that height was about 24 kt
 * (Open-Meteo's archived 850 hPa wind, 20Z): the deck moved on, and the sky at the sunset
 * was scattered (KNTU 4:56 PM: FEW030 SCT250). A point report is where the
 * deck WAS. Carried at the wind at its own height, by the event it is that
 * far downwind; what is over you then is what was upwind, which only the
 * satellite read carried to the event (src/lib/goesNowcast.ts, advected)
 * can say.
 *
 * The rule, in code, never asked of a model:
 *
 *   a report older than FAST_DECK_FRESH_MS, under cloud moving faster than
 *   FAST_CLOUD_KT at the deck's height, does not hold the deck over you at
 *   the event by itself. It holds only when the satellite, carried to the
 *   event, sees cold cloud over a DECK_STILL_OVER share of 0-50 km.
 *
 * With no wind at that height known, nothing changes: the age rule the call
 * already had stands, and no speed is made up.
 */
import type { SatRead } from './goesNowcast.ts'
import { airportName } from './stationNames.ts'

export const FAST_CLOUD_KT = 20
export const FAST_DECK_FRESH_MS = 45 * 60_000
export const DECK_STILL_OVER = 0.5
/** With no deck in the report (a clear one), the wind this high is the cloud's that could arrive unseen: about 850 hPa. */
export const NO_DECK_HEIGHT_M = 1500

const KT = 3600 / 1852
const DEG = Math.PI / 180

export interface LevelWind {
  /** The level's geopotential height, m. */
  heightM: number
  mps: number
  /** Where it blows FROM, degrees. */
  fromDeg: number
}

/** The levels of the hour nearest `at` in an hourly series; null outside it (more than an hour off). */
export function windsNear(series: readonly { at: number; winds: readonly LevelWind[] }[], at: Date): readonly LevelWind[] | null {
  let best: { at: number; winds: readonly LevelWind[] } | null = null
  for (const h of series) if (best === null || Math.abs(h.at - at.getTime()) < Math.abs(best.at - at.getTime())) best = h
  return best === null || Math.abs(best.at - at.getTime()) > 3_600_000 || best.winds.length === 0 ? null : best.winds
}

/**
 * The wind at a height, m: interpolated in east/north components between the
 * two levels round it. Below the lowest level, the lowest's (down to 1,000 m
 * under it); above the highest, null; null with no levels.
 */
export function windAtHeight(levels: readonly LevelWind[], heightM: number): { mps: number; fromDeg: number } | null {
  const ls = [...levels].filter((l) => Number.isFinite(l.heightM) && Number.isFinite(l.mps) && Number.isFinite(l.fromDeg)).sort((a, b) => a.heightM - b.heightM)
  if (ls.length === 0) return null
  if (heightM < ls[0].heightM) return heightM >= ls[0].heightM - 1000 ? { mps: ls[0].mps, fromDeg: ls[0].fromDeg } : null
  for (let i = 0; i < ls.length - 1; i += 1) {
    const a = ls[i]
    const b = ls[i + 1]
    if (heightM > b.heightM) continue
    const f = (heightM - a.heightM) / (b.heightM - a.heightM)
    /* Components of the way it blows FROM; the speed and bearing of their mix. */
    const u = (1 - f) * a.mps * Math.sin(a.fromDeg * DEG) + f * b.mps * Math.sin(b.fromDeg * DEG)
    const v = (1 - f) * a.mps * Math.cos(a.fromDeg * DEG) + f * b.mps * Math.cos(b.fromDeg * DEG)
    return { mps: Math.hypot(u, v), fromDeg: ((Math.atan2(u, v) / DEG) % 360 + 360) % 360 }
  }
  return heightM === ls[ls.length - 1].heightM ? { mps: ls[ls.length - 1].mps, fromDeg: ls[ls.length - 1].fromDeg } : null
}

export interface StaleFastDeck {
  /** The report's age at `now`, minutes. */
  ageMin: number
  /** The cloud's speed at the deck's height, kt. */
  kt: number
  /** How far the reported deck has gone by the event, km. */
  km: number
  /** The satellite's cold share over you, carried to the event, 0-1; null without a read. */
  satOver: number | null
  /** True when nothing says the deck is still over you at the event. */
  gone: boolean
  /** "KNTU's report is 90 min old and the cloud moves at 24 kt: by the sunset that deck is about 160 km on, and the satellite sees 10% cloud over you then". */
  line: string
}

/**
 * Null when the report is fresh enough, the cloud slow, or the wind at its
 * height unknown: the report stands as it is. Otherwise how far the deck has
 * gone, and whether the satellite, carried to the event, still has it.
 */
export function staleFastDeck(
  report: { station: string; at: Date; baseFt: number | null },
  windsAt: ((at: Date) => readonly LevelWind[] | null) | null,
  sat: SatRead | null,
  kind: 'sunrise' | 'sunset',
  event: Date,
  now: Date,
): StaleFastDeck | null {
  const age = now.getTime() - report.at.getTime()
  if (age <= FAST_DECK_FRESH_MS || windsAt === null) return null
  /* The deck's speed: the faster of the wind at its height when it was reported and at the event (30 Nov: 24 kt at 3 PM, 14 kt at 5 PM). */
  const h = report.baseFt === null ? NO_DECK_HEIGHT_M : report.baseFt * 0.3048
  const speeds = [report.at, event].map((t) => windsAt(t)).map((ls) => (ls === null ? null : windAtHeight(ls, h))).filter((w) => w !== null)
  if (speeds.length === 0) return null
  const w = speeds.reduce((a, b) => (b.mps > a.mps ? b : a))
  const kt = w.mps * KT
  if (kt <= FAST_CLOUD_KT) return null
  const km = (w.mps * Math.max(0, event.getTime() - report.at.getTime())) / 1_000_000
  const satOver = sat === null ? null : sat.overCold
  const gone = satOver === null || satOver < DECK_STILL_OVER
  const ageMin = Math.round(age / 60_000)
  const sees = satOver === null ? 'no satellite read shows it still there' : `the satellite sees ${Math.round(satOver * 100)}% cloud over you then`
  return { ageMin, kt, km, satOver, gone, line: `${airportName(report.station)}'s report is ${ageMin} min old and the cloud moves at ${Math.round(kt)} kt: by the ${kind} that deck is about ${Math.round(km / 10) * 10} km on, and ${sees}` }
}
