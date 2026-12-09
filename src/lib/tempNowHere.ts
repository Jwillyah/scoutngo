/*
 * THE ONE TEMPERATURE NOW, AND TODAY'S HIGH AND LOW, FED ONE WAY (SIMPLE-8,
 * 4.1). Every screen that says the temperature now or today's high and low
 * (the home's Weather tile and its strip's Now, the Weather page and the
 * Just weather home, the menu's row, the old home and its hours) reads it
 * here, from the same inputs: the forecast's hours and the station store's
 * airport reports (src/lib/useStationObs.ts). The rule is src/core/tempNow.ts.
 * src/components/tempNowOne.test.tsx holds the screens to it.
 */
import { metarTemps, tempNow, tempSourceLine, tempStation, todayHiLo, type TempNow, type TempStation } from '../core/tempNow.ts'
import { formatClock } from '../core/timezone.ts'
import type { StationReport } from './useStationObs.ts'
import { hourlyAt, type Hourly } from './tideSheetData.ts'

export interface TempNowHere {
  now: TempNow
  /** "Oceana station · 7:35 AM", "forecast", or null. */
  source: string | null
  /** The same for the home's tile, where the column is narrow: "Oceana · 7:35 AM", "forecast". */
  sourceShort: string | null
  hiC: number | null
  loC: number | null
  observed: boolean
}

/** The airports the station store brought back, as the rule's stations. */
export function tempStations(reports: readonly StationReport[] | undefined, now: Date): TempStation[] {
  return (reports ?? []).map((r) => ({ id: r.id, name: r.name ?? r.id, km: r.km, latest: metarTemps([r.raw], now)[0] ?? null, past: metarTemps(r.past ?? [], now) }))
}

/** Now's temperature at a spot, its quiet source line, and today's high and low. */
export function tempNowHere(wx: Hourly | null, obs: { reports?: readonly StationReport[] } | null, now: Date, timeZone: string): TempNowHere {
  const stations = tempStations(obs?.reports, now)
  const n = tempNow(stations, wx === null ? null : hourlyAt(wx, 'temperature_2m', now), now)
  const hours = wx === null ? [] : wx.times.map((t, i) => ({ at: new Date(t), tempC: wx.values.temperature_2m?.[i] ?? null }))
  const hl = todayHiLo(tempStation(stations, now), hours, n, now, timeZone)
  const clock = (d: Date) => formatClock(d, timeZone)
  return { now: n, source: tempSourceLine(n, clock), sourceShort: tempSourceLine(n, clock, true), hiC: hl.hiC, loC: hl.loC, observed: hl.observed }
}
