import { useEffect, useMemo, useState } from 'react'
import type { LatLon } from '../core/geo.ts'
import type { BarSpan, WindHour, WindStrip } from '../core/layerTimeline.ts'
import { chartSpan, modelHours, oneWindHours, stripHours } from '../core/windCharts.ts'
import { hourIndexOf, modelsAgreeing } from '../core/windDial.ts'
import type { FacingState, WindData } from '../components/WindPageV2.tsx'
import { MAX_AGE_MS } from './nearWind.ts'
import { retrying } from './retrying.ts'
import { useBriefWind } from './useBriefWind.ts'
import { useStationObs, type StationNow } from './useStationObs.ts'
import { spotWater, type SpotWater } from './waterNear.ts'
import { calmDirection, droneWindAt, windAt, windHours, type WindNow } from './windNow.ts'
import { fetchMeasuredWind, fetchWindModels, WIND_MODELS, type Measured, type WindModels } from './windModelsData.ts'

/*
 * THE ONE WIND PAGE'S NUMBERS (SIMPLE-8, 4.12): what Wind › Charts and Surf ›
 * Wind (src/components/WindChartsBody.tsx) draw. The asks (the five models,
 * the stations, the water, src/lib/waterNear.ts) and the one wind by the hour
 * (src/lib/windNow.ts windHours / windAt / droneWindAt, the home's), leaned
 * to the one station (src/lib/useStationObs.ts).
 */
function useMinute(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  return now
}

export interface WindPageData {
  now: Date
  span: BarSpan
  /** The one wind now (the home's), else the models' median this hour; null when nothing said. */
  shared: WindNow | null
  hours: WindHour[]
  source: string
  /** 400 ft by the hour on `span`, m/s. */
  aloft: (number | null)[]
  station: { id: string; label: string; mps: number; fromDeg: number | null; at: Date; heightM: number | null } | null
  agree: { agree: number; of: number } | null
  water: SpotWater | null
  /** For How we got this (src/components/WindPageV2.tsx WindHow). */
  loaded: WindData | null
  facing: FacingState
  stationObs: StationNow | null
  asking: boolean
}

const facingOf = (w: SpotWater | null): FacingState => (w === null ? null : w.kind === 'ocean' || w.kind === 'bay' ? w.facing : w.kind === 'unknown' ? 'unavailable' : 'inland')

/** The one wind page's numbers for `venue`: the asks (the five models, the stations, the water) and the one wind. */
export function useWindPage(venue: LatLon, strip: WindStrip | null = null): WindPageData {
  const now = useMinute()
  const key = `${venue.lat},${venue.lon}`
  const [data, setData] = useState<{ key: string; value: WindData } | null>(null)
  const [water, setWater] = useState<{ key: string; value: SpotWater } | null>(null)
  useEffect(() => {
    let live = true
    const at = { lat: venue.lat, lon: venue.lon }
    const stop = retrying(async () => {
      const [models, measured] = await Promise.all([fetchWindModels(at).catch(() => null), fetchMeasuredWind(at).catch((): Measured[] => [])])
      if (live) setData({ key, value: { models, measured } })
      return models !== null
    })
    void spotWater(at)
      .then((w) => live && setWater({ key, value: w }))
      .catch(() => live && setWater({ key, value: { kind: 'unknown' } }))
    return () => {
      live = false
      stop()
    }
  }, [key, venue.lat, venue.lon])
  const brief = useBriefWind(venue)
  const wx = brief ?? null
  const loaded = data !== null && data.key === key ? data.value : null
  const models: WindModels | null = loaded?.models ?? null
  const w = water !== null && water.key === key ? water.value : null
  const stationObs = useStationObs(venue)
  const told = windAt(wx, now, stationObs)
  const i0 = models === null ? -1 : hourIndexOf(models.hours, now)
  const m0 = i0 < 0 || models === null ? null : (models.byLevel.ground[i0] ?? null)
  const shared = told ?? (m0 === null || m0.median === null ? null : { mps: m0.median, fromDeg: calmDirection(m0.median, m0.from), gustMps: m0.gust })
  const span = useMemo(() => chartSpan(now), [now])
  const fromStrip = useMemo(() => (strip === null ? null : stripHours(strip, span)), [strip, span])
  const picked = useMemo(
    () => oneWindHours([['forecast', windHours(wx, span, stationObs, now)], ['map', fromStrip], ['models', models === null ? null : modelHours(models.hours, models.byLevel.ground, span)]] as const),
    [wx, span, stationObs, now, fromStrip, models],
  )
  /* 400 ft: the one wind aloft by the hour (droneWindAt, the home Drone tile's); the models' 120 m median while the forecast has said nothing. */
  const aloft = useMemo(() => {
    if (picked.from === 'forecast') return Array.from({ length: span.hours }, (_, i) => droneWindAt(wx, new Date(span.from.getTime() + i * 3_600_000), stationObs, now)?.mps ?? null)
    if (models === null) return Array.from({ length: span.hours }, () => null)
    return modelHours(models.hours, models.byLevel['120m'], span).map((h) => h.mps)
  }, [picked.from, wx, span, stationObs, now, models])
  const nearNow = stationObs !== null && now.getTime() - stationObs.at.getTime() <= MAX_AGE_MS ? stationObs : null
  const listed = loaded?.measured.find((m) => !m.source.startsWith('buoy')) ?? null
  const measured = listed !== null && now.getTime() - listed.at.getTime() <= MAX_AGE_MS ? listed : null
  const station =
    nearNow !== null
      ? { id: nearNow.id, label: nearNow.label, mps: nearNow.rawMps, fromDeg: nearNow.fromDeg, at: nearNow.at, heightM: nearNow.norm !== undefined && nearNow.norm.heightKnown ? nearNow.norm.sensorM : null }
      : measured !== null
        ? { id: measured.source, label: measured.source, mps: measured.mps, fromDeg: measured.fromDeg, at: measured.at, heightM: null }
        : null
  const agree = models === null || i0 < 0 ? null : modelsAgreeing(WIND_MODELS.map((m) => models.perModel[m]?.[i0] ?? null), models.byLevel.ground[i0]?.median ?? null)
  return { now, span, shared, hours: picked.hours, source: picked.from ?? 'models', aloft, station, agree, water: w, loaded, facing: facingOf(w), stationObs, asking: brief === undefined && loaded === null }
}

