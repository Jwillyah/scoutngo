import { stationNow } from './useStationNow.ts'
import { stationWord } from '../core/skyWord.ts'
/*
 * WHERE'S THE COLOR: THE PAGE'S DATA (Batch BEST SKY, Sections 1-2). The next
 * sunrise or sunset, the grid's cloud at its hour (src/lib/bestSkyData.ts,
 * one question per tile), every point scored and the spots ranked on the
 * phone (src/core/bestSky.ts). Spots: the starter list in reach and your
 * saved spots. Distances and bearings from the spot you are on.
 */
import { useEffect, useMemo, useState } from 'react'
import { getPosition, getTimes } from 'suncalc'
import { RADII_MI, rankSpots, roundedCentre, scoreAt, scoreGrid, type RadiusMi, type RankedSpot, type ScoredPoint, type SpotIn } from '../core/bestSky.ts'
import { distanceMeters, type LatLon } from '../core/geo.ts'
import { STARTER_SPOTS } from '../data/bestSkySpots.ts'
import { fetchGrid } from './bestSkyData.ts'
import { fetchOsmSpots } from './bestSkyOsm.ts'
import { dedupeSpots } from '../core/osmSpots.ts'
import type { Drift } from '../core/satDrift.ts'
import { BEST_SKY_KEEP_MS, keepBestSky, keptGot, placeKey, type BestSkyGot } from './bestSkyKept.ts'
import { skyStation } from '../core/stationNames.ts'

export interface BestSkyEvent {
  kind: 'sunrise' | 'sunset'
  at: Date
  azimuth: number
  /** The colour's window round it, and its deepest moment, by the clock of the sun (about 6 min one side, 16 the other). */
  colorFrom: Date
  colorTo: Date
  peak: Date
  /** Set up this long before. */
  setUp: Date
  dark: Date | null
}

export interface BestSky {
  status: 'loading' | 'ok' | 'failed'
  event: BestSkyEvent | null
  grid: ScoredPoint[]
  ranked: RankedSpot[]
  /** Where you are: the grid's score at the spot. */
  here: ScoredPoint | null
  asked: number
  satAt: Date | null
  /** The satellite was asked (within 3 h of the colour), whether or not it answered. */
  satAsked: boolean
  /** Batch NOW, Section 0.3: how the satellite's patch was carried to the color's time; null without one. */
  drift: Drift | null
  /** Batch LIVE, Section 10.5: the station's sky when fresh (cover %, "KNTU mostly cloudy"); the grid's summary never says "no patch" under it. */
  station?: { cover: number | null; line: string | null } | null
}

const MIN = 60_000

/** The next sunrise or sunset after now (one still colouring, up to 20 min past, counts); with `only`, the next of that kind. */
export function nextColorEvent(at: LatLon, now: Date, only?: 'sunrise' | 'sunset'): BestSkyEvent | null {
  const out: BestSkyEvent[] = []
  for (const d of [0, 1]) {
    const t = getTimes(new Date(now.getTime() + d * 86_400_000), at.lat, at.lon)
    for (const kind of only === undefined ? (['sunrise', 'sunset'] as const) : ([only] as const)) {
      const e = t[kind]
      if (!(e instanceof Date) || Number.isNaN(e.getTime()) || e.getTime() < now.getTime() - 20 * MIN) continue
      const sunset = kind === 'sunset'
      const colorFrom = new Date(e.getTime() + (sunset ? -6 : -16) * MIN)
      const colorTo = new Date(e.getTime() + (sunset ? 16 : 6) * MIN)
      const dark = (sunset ? t.dusk : t.dawn) as Date | undefined
      out.push({ kind, at: e, azimuth: getPosition(e, at.lat, at.lon).azimuth, colorFrom, colorTo, peak: new Date(e.getTime() + (sunset ? 5 : -5) * MIN), setUp: new Date(colorFrom.getTime() - 10 * MIN), dark: dark instanceof Date && !Number.isNaN(dark.getTime()) ? dark : null })
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime())[0] ?? null
}

/*
 * ONE ASKING PER AREA AND EVENT (SIMPLE-8, 1.4; the 9 Dec "best sky" audit: "14 questions for 7 tiles").
 * The Sky page's Color card and the Best Sky page both read the grid. Each tile's question was already one per
 * URL an hour (src/lib/weatherStore.ts), but the two asked for different events (the card its tab's, the page
 * the next colour) and each read the satellite on its own. Now the card's door opens the page on the card's own
 * event (src/App.tsx bestSkyKind), and the answer itself, in flight or got, is held here per spot (two decimals),
 * radius and event for BEST_SKY_KEEP_MS: whichever asks second reads the first one's answer and asks nothing.
 * A failed asking is dropped at once, so the next opening asks again. Memory only, this tab; nothing leaves it.
 */
const asking = new Map<string, { at: number; got: Promise<BestSkyGot> }>()

/** Forget every held asking (tests). */
export function forgetBestSkyAsking(): void {
  asking.clear()
}

export function askBestSky(spot: LatLon, radius: RadiusMi, event: BestSkyEvent, now: number = Date.now()): Promise<BestSkyGot> {
  const key = `${spot.lat.toFixed(2)},${spot.lon.toFixed(2)}|${radius}|${event.at.getTime()}`
  const held = asking.get(key)
  if (held !== undefined && now - held.at >= 0 && now - held.at < BEST_SKY_KEEP_MS) return held.got
  const got = Promise.all([fetchGrid(spot, radius, event.at), stationNow(spot, Date.now()).catch(() => null)])
    .then(([g, st]): BestSkyGot => {
      /* Batch LIVE, Section 8: the pink only on cloud seen (the satellite, or the station within 75 minutes); the station's word for a model's "clear sky". */
      const at = st === null ? NaN : Date.parse(st.at)
      const fresh = st !== null && Number.isFinite(at) && Date.now() - at <= 75 * MIN ? st : null
      const cover = fresh === null ? null : fresh.sky.groups.reduce((m, gr) => Math.max(m, { FEW: 25, SCT: 50, BKN: 75, OVC: 100, VV: 100 }[gr.amount]), fresh.sky.clear ? 0 : 0)
      const word = fresh === null ? null : stationWord(fresh.sky)
      const seen = { stationCover: cover, satAsked: g.satAsked, stationLine: fresh === null || word === null ? null : `${skyStation(fresh.sky)} ${word.toLowerCase()}` }
      return { grid: scoreGrid(g.points, event.azimuth, null, seen), asked: g.asked, satAt: g.satAt, satAsked: g.satAsked, failed: g.points.length === 0, drift: g.drift ?? null, station: fresh === null ? null : { cover, line: seen.stationLine } }
    })
    .catch((): BestSkyGot => ({ grid: [], asked: 0, satAt: null, satAsked: false, failed: true, drift: null, station: null }))
    .then((g) => {
      if (g.failed && asking.get(key)?.got === got) asking.delete(key)
      return g
    })
  asking.set(key, { at: now, got })
  return got
}

/**
 * `only` (SIMPLE-8, 1.4 and 4.4): the Sky page's Sunrise or Sunset card asks for its own event, which need not be
 * the next one. Only the next colour's answer is kept (src/lib/bestSkyKept.ts holds one, the home's), so the
 * other tab's never takes its place.
 */
export function useBestSky(spot: LatLon | null, radius: RadiusMi, now: Date, saved: readonly { id: string; name: string; at: LatLon }[] = [], only?: 'sunrise' | 'sunset'): BestSky {
  const tenMin = Math.floor(now.getTime() / (10 * MIN))
  const event = useMemo(() => (spot === null ? null : nextColorEvent(spot, new Date(tenMin * 10 * MIN), only)), [spot?.lat, spot?.lon, tenMin, only]) // eslint-disable-line react-hooks/exhaustive-deps
  const isNext = useMemo(() => {
    if (spot === null || event === null) return false
    const next = nextColorEvent(spot, new Date(tenMin * 10 * MIN))
    return next !== null && next.at.getTime() === event.at.getTime()
  }, [spot?.lat, spot?.lon, tenMin, event]) // eslint-disable-line react-hooks/exhaustive-deps
  const key = spot === null || event === null ? null : `${spot.lat.toFixed(2)},${spot.lon.toFixed(2)}|${radius}|${event.at.getTime()}`
  const [got, setGot] = useState<{ key: string; grid: ScoredPoint[]; asked: number; satAt: Date | null; satAsked: boolean; failed: boolean; drift: Drift | null; station: BestSky['station'] } | null>(null)
  /* Batch NOW, Section 0.4: the map's viewpoints, piers, boat ramps and parks on the water, beside the starter list. */
  const [osm, setOsm] = useState<{ key: string; spots: SpotIn[] } | null>(null)
  useEffect(() => {
    if (key === null || spot === null) return
    let live = true
    void fetchOsmSpots(roundedCentre(spot), radius * 1.609344)
      .then((r) => live && setOsm({ key, spots: r.spots }))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (key === null || spot === null || event === null) return
    /* Kept 30 minutes (src/lib/bestSkyKept.ts): a second opening inside it asks nothing. */
    const kept = keptGot(placeKey(spot, event.at), radius, Date.now())
    if (kept !== null) {
      setGot({ key, ...kept }) // oxlint-disable-line react/set-state-in-effect -- the kept answer, read once per key
      return
    }
    let live = true
    /* SIMPLE-8, 1.4: one asking per area and event, shared by the Sky page's Color card and this page (askBestSky). */
    void askBestSky(spot, radius, event).then((g) => live && setGot({ key, ...g }))
    return () => {
      live = false
    }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const result = useMemo((): BestSky => {
    if (got === null || got.key !== key || spot === null || event === null) return { status: 'loading', event, grid: [], ranked: [], here: null, asked: 0, satAt: null, satAsked: false, drift: null }
    const rKm = radius * 1.609344
    const starter = STARTER_SPOTS.filter((s) => distanceMeters(spot, s.at) / 1000 <= rKm)
    const mapSpots = osm === null || osm.key !== key ? [] : dedupeSpots(starter, osm.spots.filter((s) => distanceMeters(spot, s.at) / 1000 <= rKm), 300, distanceMeters)
    const spots: SpotIn[] = [
      ...starter,
      ...mapSpots,
      ...saved.filter((s) => distanceMeters(spot, s.at) / 1000 <= rKm).map((s) => ({ id: `saved-${s.id}`, name: s.name, at: s.at, facing: null, openDeg: 0, water: false, silhouette: null })),
    ]
    return { status: got.failed ? 'failed' : 'ok', event, grid: got.grid, ranked: rankSpots(got.grid, spots, event.azimuth, spot), here: scoreAt(got.grid, spot), asked: got.asked, satAt: got.satAt, satAsked: got.satAsked, drift: got.drift, station: got.station }
  }, [got, key, spot, event, radius, saved, osm])
  useEffect(() => {
    if (got === null || got.key !== key || spot === null || event === null || result.status !== 'ok' || !isNext) return
    keepBestSky(placeKey(spot, event.at), radius, got, result.ranked, result.here, Date.now())
  }, [result]) // eslint-disable-line react-hooks/exhaustive-deps
  return result
}

export const DEFAULT_RADIUS: RadiusMi = RADII_MI[1]
