/*
 * THE WEATHER PAGE'S ONE SKY WORD NOW (Batch SIMPLE-8, item 3, "Weather
 * page"). 8 Dec 7:59 AM near Norfolk the page's header said "Few clouds"
 * while its Cloud tile said "Clear". Two sources for one fact (docs/failure-
 * modes.md, A):
 *
 *   the header   an hour of the home's strip (10 AM) put that hour in the
 *                header, and an hour that is not now never asks a station,
 *                so its word was the forecast's layers at 10:30
 *                (src/core/skyWord.ts skyCondition with station null)
 *   the tile     KORF's report of 7:51 (CLR), fetched on its own by the page
 *                (nearestStation, stationReport) with no age limit, said
 *                through src/core/weatherTiles.ts cloudTile
 *
 * and the header at now was a third rule again: freshSky's 75 minutes, where
 * the home's sky band and the Sky page say now only from a report under 45
 * minutes or the satellite's frame (src/core/skyFace.ts nowSky).
 *
 * Now ONE word for now, from that observation chain, and every part of the
 * page that says the sky now (the header, the strip's Now, the old page's
 * Cloud tile) is this value:
 *
 *   station     a report under NOW_STATION_MS (45 min): the one sky word
 *               with that report in it (skyCondition: fog under a mile, the
 *               report's most-covering group, "Clear" only with nothing
 *               above either)
 *   satellite   else the satellite's frame under NOW_SAT_MS: its own words
 *               ("Cloud overhead", "Some cloud overhead", "No mid or high
 *               cloud"); infrared never says there is no cloud at all
 *   forecast    else the forecast's layers now, and `from` says so; the page
 *               writes "forecast" beside the word
 *
 * Nothing at all: null, and the page draws a dash.
 */
import type { SkyIcon } from './homeDay.ts'
import type { SatRead } from './goesNowcast.ts'
import type { MetarSky } from './metar.ts'
import { nowSky, type NowFrom } from './skyFace.ts'
import { skyCondition, type Layers } from './skyWord.ts'
import { cloudHeightWord } from './weatherTiles.ts'
import { skyStation, skyStationWord } from './stationNames.ts'

export interface WeatherSkyNowIn {
  /** The station's latest airport report (any age; this rule judges it), its time and visibility. */
  station: { sky: MetarSky; at: Date; visMi: number | null } | null
  /** The satellite's read kept for an event, and that event (src/lib/useBriefing.ts satFor). */
  sat: { read: SatRead; event: Date } | null
  /** The forecast's WMO code and cloud layers now. */
  code: number | null
  layers: Layers | null
  day: boolean
  now: Date
}

export interface WeatherSkyNow {
  word: string
  /** The icon for the strip's Now; null when the words name no icon honestly (the satellite's "No mid or high cloud"). */
  icon: SkyIcon | null
  from: NowFrom
  /** "KORF · 8 min", "satellite", "forecast". */
  source: string
  /** The report it came from, when a station said it. */
  report: MetarSky | null
}

/** The forecast is said beside a word only it gave. */
export const FORECAST_SAID = 'forecast'

export function weatherSkyNow(s: WeatherSkyNowIn): WeatherSkyNow | null {
  const ns = nowSky(s.station === null ? null : { sky: s.station.sky, at: s.station.at }, s.sat, s.layers, s.now)
  if (ns.from === 'station' && ns.station !== null) {
    const c = skyCondition({ code: s.code, layers: s.layers, day: s.day, station: { sky: ns.station.sky, visMi: s.station?.visMi ?? null } })
    if (c !== null) return { word: c.word, icon: c.icon, from: 'station', source: `${skyStation(ns.station.sky)} · ${ns.ageMin ?? 0} min`, report: ns.station.sky }
  }
  if (ns.from === 'satellite' && ns.word !== null) {
    const icon: SkyIcon | null = ns.word === 'Cloud overhead' ? 'cloud' : ns.word === 'Some cloud overhead' ? (s.day ? 'partly' : 'partly-night') : null
    return { word: ns.word, icon, from: 'satellite', source: 'satellite', report: null }
  }
  const c = skyCondition({ code: s.code, layers: s.layers, day: s.day, station: null })
  return c === null ? null : { word: c.word, icon: c.icon, from: 'forecast', source: FORECAST_SAID, report: null }
}

/**
 * The header's words: the one word, and "forecast" beside it when only the
 * forecast said it. SIMPLE-8b, 1.12: not beside a station's temperature
 * (`besideStation`): "Overcast · forecast" under "47° Oceana · 7:56" read as
 * a disclaimer on the number.
 */
export function skyNowLine(n: WeatherSkyNow | null, besideStation = false): string | null {
  if (n === null) return null
  return n.from === 'forecast' && !besideStation ? `${n.word} · ${FORECAST_SAID}` : n.word
}

/**
 * The old page's Cloud tile from the same value: the same word, big; under it
 * where it came from (the deck's height and the station, the satellite, or
 * the forecast). Never a second reading of the sky.
 */
export function cloudTileNow(n: WeatherSkyNow | null): { big: string; line: string } {
  if (n === null) return { big: '—', line: 'not said' }
  if (n.report !== null) {
    const sky = n.report
    /* SIMPLE-8b, 1.7: "high cloud · Oceana station", as the temperature's source says the station ("high, at KNTU" on 9 Dec; "high, at Oceana airport" after 3.4). */
    if (sky.groups.length === 0) return { big: n.word, line: `nothing below 12,000 ft · ${skyStationWord(sky)}` }
    const rank = ['FEW', 'SCT', 'BKN', 'OVC', 'VV']
    const most = sky.groups.reduce((a, b) => (rank.indexOf(b.amount) > rank.indexOf(a.amount) ? b : a))
    return { big: n.word, line: `${cloudHeightWord(most.baseFt)} cloud · ${skyStationWord(sky)}` }
  }
  return { big: n.word, line: n.source }
}
