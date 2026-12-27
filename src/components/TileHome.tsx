import '../styles/home-tiles.css'
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type HTMLAttributes, type ReactNode, type TouchEvent as ReactTouchEvent } from 'react'
import { getPosition, getTimes } from 'suncalc'
import { droneTag, kt } from '../core/briefing.ts'
import { skyStripLit, windCalmSide, windSideAt, windTileLine } from '../core/homeDay.ts'
import { oneSkyCall } from '../core/oneSkyCall.ts'
import { HOME_FISH_TILE, HOME_FOG_MOMENT, HOME_PERSONA_PILL, HOME_PULL_IN_TAB, HOME_PULL_REFRESHING_PILL, HOME_PULL_WORDS, HOME_WARNING_MOMENT, WEATHER_GLASS, HOME_SKY_GLASS } from '../config/flags.ts'
import { rainLine, rainLineOnTile, type RainHour } from '../core/homeRainLine.ts'
import { firstFun, tideAt, tideTileNext, tideTileTurns, TILE_TURNS_BACK_MS } from '../core/homeCards.ts'
import { cleanLine, cleanMoment, fogMoment, homeMoments, moonRowLine, SHORT_HOME_PX, pickMoment, rainGoneMoment, rainMoment, skyMoment, skyTileShows, swellMoment, tileOrder, warningMoment, type Moment, type TileKind } from '../core/homeTiles.ts'
import { bandHeadSeen, bandNow, cloudBand, rainBarsDrawn, rainCellWords, rainStripShown, slotLabel, stripFrom, stripState, STRIP_WAIT_SLOTS, weatherStrip, type StripSlot } from '../core/homeWeather.ts'
import { moonPass } from '../core/moonPass.ts'
import { localDate } from '../core/moonTimes.ts'
import { spanDayNote, surfScale, surfTileMarks, surfTileSpan, surfTileTicks, surfTileWindowWords } from '../core/surfTileSpan.ts'
import { CHART_MIN_TOP_FT } from '../core/surfRange.ts'
import { surfQualityTone, type QualityTone } from '../core/surfWeekRows.ts'
import { advisoryDays, surfTileLine, weekStrip, type WeekStrip } from '../core/surfWeekStrip.ts'
import { askSurfDay } from '../lib/surfDayAsk.ts'
import { SurfWeekStrip } from './SurfWeekStrip.tsx'
import { HomeBuoyTile, HomeCamsTile } from './HomeSurfTiles.tsx'
import { SunSlotIcon } from './SunSlotIcon.tsx'
import { moonHomeMoment } from '../core/moonMoment.ts'
import { fullMoonHeadline, fullMoonMoment } from '../core/fullMoonHeadline.ts'
import { stepDots, stepWord, type SkyStep } from '../core/skyStep.ts'
import { peakOf, skyTrend } from '../core/skyTrend.ts'
import { EVENT_LINGER_MS } from '../core/skyCall.ts'
import { skyCondition } from '../core/skyWord.ts'
import { skyNowHere } from '../lib/skyNowHere.ts'
import { tempNowHere } from '../lib/tempNowHere.ts'
import { useRainHold, useRainPutAway } from '../lib/rainRecord.ts'
import { FADE_MS as RAIN_FADE_MS, rainCallKey, SWIPE_AWAY_PX, swipeAxis } from '../core/rainHold.ts'
import { formatClock, formatShortClock, formatShortHour } from '../core/timezone.ts'
import { compassPoint } from '../core/field.ts'
import { distanceMeters } from '../core/geo.ts'
import { nearestStrike } from '../core/lightning.ts'
import { wetsuitWords } from '../core/waterTemp.ts'
import type { Intensity } from '../core/rainNow.ts'
import { useGoAlert, useRainMoonAlerts } from '../lib/goAlert.ts'
import { cachedPaintAt, HOME_PARTS, useHomeParts, type HomePart, type Shown } from '../lib/homeSnapshot.ts'
import { markHomeNumber, markHomeTiles } from '../lib/homeSpeed.ts'
import { freshnessOf, requestRefresh, tapNudges, tileSays, useEngineView, useFreshnessClock, type Freshness, type TileSays } from '../lib/freshness.ts'
import { forecastAge, nowcastValid, oldForecastWords, sunMoonWords } from '../core/offlineForecast.ts'
import { homeOneColumn } from '../core/homeColumns.ts'
import { RefreshLine } from './RefreshLine.tsx'
import { PullIndicator } from './PullIndicator.tsx'
import { usePullRefresh } from '../lib/usePullRefresh.ts'
import { isInstalled } from '../lib/displayMode.ts'
import { TILE_HINT_WORDS, tileHintTap, tipClock } from '../lib/tileHint.ts'
import { AlertStrip } from './AlertStrip.tsx'
import { alertStrip, alertTimeWords, fogStripLine, type StripAlertIn } from '../core/alertStrip.ts'
import { fogSay, type FogSay } from '../core/fogRisk.ts'
import { stationObsAnswered, stationObsFresh } from '../lib/useStationObs.ts'
import { daylightAt, stretchWords, surfWindow, windowHour } from '../lib/surfTapIn.ts'
import { useHomeOnline } from '../lib/useOnline.ts'
import { sunHiddenAt, useSkyCalls } from '../lib/useSkyCalls.ts'
import { stationNowAnswered } from '../lib/useStationNow.ts'
import { useMarineAlerts } from '../lib/coastData.ts'
import { alertList, offshoreLines } from '../core/beachAlerts.ts'
import { earlierOffshoreLine, marineAlertLine } from '../core/marineAlerts.ts'
import { PERSONA_PILL, surfHomeOf, type Persona } from '../lib/persona.ts'
import { surfSizeWords } from '../core/surfSizeWords.ts'
import { justWeather, wideTiles, type HomeShow } from '../core/homePicks.ts'
/* Batch SIMPLE-6, H1.1: the Weather page as the home for Just weather; loaded only then. */
const WeatherPage = lazy(() => import('./WeatherPage.tsx').then((m) => ({ default: m.WeatherPage })))
import { shareSkyWordNow } from '../lib/skyWordNow.ts'
import { hourlyAt } from '../lib/tideSheetData.ts'
import { rainChanceAt, rainMmIn } from '../lib/rainChanceHere.ts'
import { formatTemperature, windIn, windSayFor, windUnitLabel, type Units } from '../lib/units.ts'
import { gapClosingAt, satFor, useBriefing, type BriefingDrone } from '../lib/useBriefing.ts'
import { nowSky } from '../core/skyFace.ts'
import { betterAt, pinkOverOcean } from '../core/colorTonightLines.ts'
import { useKeptBestSky } from '../lib/bestSkyKept.ts'
import { useAirspaceRead } from '../lib/useAirspaceRead.ts'
import { airspaceBlocker } from '../core/droneAirRead.ts'
import { droneLimitWords, droneScale, droneTileWords } from '../core/droneTile.ts'
import { isUsOnlySourceAvailableAt } from '../core/usOnly.ts'
import { useFogRain } from '../lib/useFogRain.ts'
import { useLiveSky } from '../lib/useLiveSky.ts'
import { useStationObs } from '../lib/useStationObs.ts'
import { useScoreboard } from '../lib/scoreboardStore.ts'
import { useStormPlay } from '../lib/useStormPlay.ts'
import { callOf, funOf, sideWord, surfDayHours, surfLine, todayRating, useSurfNow } from '../lib/useSurfNow.ts'
import { useWaterTemp } from '../lib/waterTemp.ts'
import { droneWindAt, gustWords, modelWindAt, windAt, windWords } from '../lib/windNow.ts'
import { keepHomeLine } from '../lib/homeLine.ts'
import { surfBarsKey } from '../core/surfBarsKey.ts'
import { fitWords, hasShortForm, lineFitsRow, skyLookPiece } from '../core/tileLineFit.ts'
import { BarsPic, FishPic, MomentIcon, SkyPic, TidePic, WindPic, type Tick } from './HomePics.tsx'
import { groundOf } from '../core/homeDay.ts'
import { LiveSkyDraw } from './LiveSky.tsx'
import { SkyGlass } from './SkyGlass.tsx'
import { useSkyGlassNow } from '../lib/useSkyGlassNow.ts'
import { SkyIconSvg } from './SkyIconSvg.tsx'
import { stormNow, stormTiles, stormWarnings, surfTileState, warningCard } from '../core/stormWords.ts'
import { alertSheetFacts, alertWaveWords, gustSources, nearestPeakGust, stormFactLine, waterAnomalyFt, waterWords } from '../core/stormFacts.ts'
import type { TideExtreme } from '../core/tide.ts'
import { NO_TIDE_STATION, OPEN_COAST_RETRYING, savedTideNear, tideNoneWords, tideOutsideUs, tideWaited, useTide } from '../lib/useTide.ts'
import { useWaterLevel } from '../lib/waterLevel.ts'
import { borrowedTideWords, homeTideStation, noTideLine, stationLabel } from '../core/tideWater.ts'
import { MODEL_TIDE_SHORT } from '../core/modelTide.ts'
import { headerPlace } from '../core/placeWords.ts'

/*
 * THE HOME (Batch SIMPLE-2, Section 2; boards Home_P_Surf, Home_P_Shoot,
 * Home_P_Fish; Batch SIMPLE-3, Section 2, mockup Home_Visual). What, when,
 * where, for someone who has never opened the app:
 *
 *   header   the spot ⌄ (opens the spot search) · the persona pill
 *   moment   one gold card with its small picture, ONLY when something is
 *            worth it (src/core/homeTiles.ts pickMoment); otherwise nothing
 *   weather  the temperature, one short phrase (or the fog, or the rain's
 *            two hours in 15-minute bars), high and low; the next 48 hours
 *            as a strip that scrolls sideways, 6 on show; a tap on the tile
 *            or an hour opens the Weather page at that hour
 *   tiles    2 × 3 in the persona's order: label, value, one line, a live
 *            mini picture (src/components/HomePics.tsx), ›. Each opens one
 *            page.
 *   dock     Map and ☰, nothing else
 *
 * Every value is an existing computation (the briefing, the one surf call,
 * the one wind now and at 400 ft, the one sky call, the station's tide
 * table, the moon's moments, the fog and rain nowcasts); a dash where the
 * forecast did not say. It never scrolls up and down: the tiles share what
 * height is left (src/styles/home-tiles.css), and the home-fit audit holds
 * it at 390 × 844, 390 × 664 and 412 × 915, tab and standalone.
 */
/** 'radar-map' and 'clouds-map': the Weather map on that layer (Batch SIMPLE-5, B3/B5; the Wind tile is the Wind page, POLISH-3 1). 'weather-fog': the Weather page at its fog window (Addendum 5, F5). 'kit': Kit's drawer (SIMPLE-6, H6). */
export type TileTarget = 'weather' | 'weather-fog' | 'sky-night' | 'radar-map' | 'clouds-map' | 'kit' | 'bestsky' | TileKind

interface TileHomeProps {
  venue: { lat: number; lon: number }
  placeName: string
  timeZone: string
  units: Units
  drone: BriefingDrone | null
  now: Date
  persona: Persona | null
  /** Batch SIMPLE-6, H4/H1.3: what was picked and the tiles shown, in order (src/lib/persona.ts); null when never asked (every tile). */
  show?: HomeShow | null
  /** H4.5: the one line after the picker ("Home: Weather · Drone · change in Settings"); null, none. */
  toast?: string | null
  /** Batch SIMPLE-5, addendum 4, E6: "Tap any tile for the full picture" and one pulse on the Weather tile, the first open only (src/lib/tileHint.ts); the first tap on a tile calls onHintDone. */
  hint?: boolean
  onHintDone?: () => void
  /** Batch SIMPLE-5, Section 5.2: the spot is in Your spots (★), and the tap that keeps it or takes it out; absent, no ☆. */
  starred?: boolean
  onStar?: () => void
  onClose: () => void
  onOpenMap: () => void
  onMenu: () => void
  onSwitchSpot?: () => void
  onPersona: () => void
  /** `at`: the hour the Weather page opens on (a tap on an hour of the strip); absent, now. */
  onOpen: (target: TileTarget, at?: number) => void
  /**
   * SIMPLE-8b 1.3, Shoot mode: "Plan a shoot" under the tiles opens the
   * existing planner (Menu › Plan a shoot's own door); absent, no button.
   */
  onPlanShoot?: () => void
  /** SIMPLE-8b 1.3: "Your plans", the planner's saved plans on this phone, newest first; a tap opens the plan on the map. */
  plans?: readonly { id: string; name: string; meta: string }[]
  onOpenPlan?: (id: string) => void
}

/** SIMPLE-8b 1.3: how many of Your plans the home lists; the rest are in ☰ › Saved. */
export const HOME_PLANS_MAX = 3

const HOUR = 3_600_000
/** S2.6: the longest a saved part is shown in place of a failed one; its day ends it sooner. */
const SAVED_TODAY_MS = 24 * HOUR

/* ------------------------------------------------------------- the parts */

/*
 * Batch SIMPLE-3, Section 0.1: each part of the home is plain data, built from
 * the live inputs, then shown through the one snapshot per spot
 * (src/lib/homeSnapshot.ts useHomeParts): a part is drawn once its own inputs
 * have all answered, else what was last shown for the spot, else a skeleton.
 * The moment card is worked out from the SHOWN parts, so it can never say
 * something the tiles under it do not. Times are ms, so a part keeps on the
 * phone as it was.
 */
interface Seg {
  text: string
  shared?: { key: string; value?: string }
  /** SIMPLE-6: a piece that goes whole when its line is too narrow (the Wind tile's gusts, src/core/homeDay.ts windTileLine). */
  give?: true
  /** SIMPLE-8d-2b, 5: the piece's shorter words, said where the whole line does not fit the tile's one row (src/core/tileLineFit.ts). */
  short?: string
  /** Batch SIMPLE-6, H10: the Sky tile's trend phrase, marked with its phase (data-sky-trend) for the audits. */
  trend?: string
}
interface TileData {
  value: Seg | null
  tag: string | null
  line: Seg[] | null
}
interface SkyPart {
  kind: 'sunrise' | 'sunset'
  event: number
  call: 'Go' | 'Maybe' | 'Skip' | null
  from: number | null
  to: number | null
  /** The sun's azimuth at the event: where to look (Batch SIMPLE-5, A2). Kept under its old name so a saved snapshot still reads. */
  lookDeg: number
  /** When the gap toward the sun was last seen open (src/core/briefing.ts gapConfirmed); null or absent: not seen. */
  gapAt?: number | null
  dayIndex: number
  /** "overcast now · clears 4p" (src/core/homeWeather.ts cloudBandWords). */
  band?: string | null
  /** When the band's turn ("clears 4p") is, ms; null: no turn. Absent on a band kept by an older build (src/core/homeWeather.ts bandNow). */
  bandTurnAt?: number | null
  /** Batch SIMPLE-6, H12: the call's step, 1-5 (src/core/skyStep.ts skyStep); null with no call. Absent on a snapshot kept by an older build: no word until the live call. */
  step?: SkyStep | null
  /**
   * Batch SIMPLE-6, H10: the call's peak minute, ms (src/core/skyTrend.ts peakOf); null: none known. The trend phrase
   * ("peak now · next 10 min") is worked out from it at the minute shown, never kept as words.
   */
  peak?: number | null
}
interface SurfPart extends TileData {
  /** D1: `tone`, the hour's quality as the Surf page colours it (src/core/surfWeekRows.ts surfQualityTone); absent on a snapshot from an older build. */
  bars: { v: number | null; on: boolean; at?: number; tone?: QualityTone }[]
  /** The one surf window (src/lib/surfTapIn.ts surfWindow), and the call's words for its first hour. */
  window: { from: number; to: number; words: string; size: string | null; dark: boolean } | null
  fun: number | 'now' | null
  coast: boolean
  /** The beach read when the spot is not on one: its distance goes in the pill, so the line never wraps (Section 2.3). */
  far?: string | null
  /** SIMPLE-8d-2, 3: the week, as the Surf page draws it (src/core/surfWeekStrip.ts); absent on a snapshot from an older build. */
  week?: WeekStrip | null
}
interface TidePart {
  turns: { at: number; feet: number; kind: 'high' | 'low' }[]
}
interface WindPart extends TileData {
  steps: { fromDeg: number | null; calm: boolean; at: number; mps?: number | null }[] | null
}
interface DronePart extends TileData {
  bars: { v: number | null; on: boolean; at?: number }[]
  limit: number | null
}
interface FishPart {
  /** Batch SIMPLE-3, Section 7.1: no computed fishing window exists yet; never an all-day one. */
  run: { from: number; to: number } | null
  /** Every hour left today at 10 kt or more, by the Wind tile's own wind (windAt, station-leaned); null when not said. */
  windy?: boolean | null
  noWind: boolean
  /** The moon's next rise or set within the day bar. */
  moon?: { kind: 'rise' | 'set'; at: number } | null
}
interface WeatherPart {
  tempC: number | null
  cond: string | null
  hiC: number | null
  loC: number | null
  /** SIMPLE-8, 4.1: where now's temperature came from, said quietly under it: "Oceana · 7:35 AM", "forecast" (src/lib/tempNowHere.ts). */
  tempSrc?: string | null
  /** Batch SIMPLE-3, Section 2.5: the next 48 hours (src/core/homeWeather.ts weatherStrip). */
  strip?: StripSlot[] | null
  /** Batch SIMPLE-3, Section 1.2: the fog's one line, and what the moment card needs of it. */
  fog?: { line: string; high: boolean; windows: { from: number; to: number; level: string }[]; say?: FogSay; strip?: string | null } | null
  /** Batch SIMPLE-3, Section 1b: the rain now (src/lib/useFogRain.ts), its line and its two hours of bars when it is now or due. */
  rain?: { state: string; startsAt: number | null; intensity: Intensity | null; line: string | null; strip: boolean; bars: { from: number; mm: number | null }[]; endsAt?: number | null; endsBy?: boolean; heavierAt?: number | null } | null
  /** Batch SIMPLE-5, B5: the forecast's hourly rain for the next 7 h (each hour's end, mm), for the one rain line's dry reach past the nowcast's 2 h. */
  rainHours?: RainHour[] | null
}

/** A sky call still worth showing: its colour is not over (src/core/skyCall.ts colourOver). */
const skyLive = (p: SkyPart | null, now: number) => p === null || Math.max(p.event + EVENT_LINGER_MS, p.to ?? 0) > now
/** A tide table with a turn still to come. */
const tideLive = (p: TidePart, now: number) => p.turns.some((x) => x.at > now)

export function TileHome({ venue, placeName, timeZone, units, drone, now, persona, show = null, toast = null, hint = false, onHintDone, starred = false, onStar, onClose, onOpenMap, onMenu, onSwitchSpot, onPersona, onOpen, onPlanShoot, plans = [], onOpenPlan }: TileHomeProps) {
  const brief = useBriefing(venue, timeZone, now, true)
  /* Batch SIMPLE-3, Section 0.2: the one sky call object (src/lib/useSkyCalls.ts), Sky Tonight's and the color page's too; the Go alert reads it. */
  const calls = useSkyCalls(brief, venue, now, timeZone)
  const call = calls.now
  useGoAlert(call, now, timeZone)
  const obs = useStationObs(venue)
  const surf = useSurfNow(venue, now, timeZone, units.distance === 'ft', placeName, obs, 'daily')
  /* SIMPLE-8d-1d, 5.4: an address-named pin reads "near [town]"; the street only on a tap (the next tap finds a spot). */
  const headName = headerPlace(placeName)
  const [streetFor, setStreetFor] = useState<string | null>(null)
  const streetShown = streetFor === placeName
  /* Addendum 5, F1: offline only when the phone says so AND the app's own check failed (src/lib/useOnline.ts useHomeOnline). */
  const online = useHomeOnline()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  /* The NWS alerts at the spot, and the marine zone's at a beach: said as the NWS names them, one line, only when there is one. */
  const play = useStormPlay(venue, timeZone, units, true)
  const marine = useMarineAlerts(brief.facing !== null ? venue : null)
  /* Addendum 6, G5: the point's and the marine zone's alerts, each with the NWS's own window and text, for the one strip (src/core/alertStrip.ts). */
  /* SIMPLE-8d-2i, 1: the one alert list (src/core/beachAlerts.ts alertList): the beach's own (the point's and the nearshore zone's), and the water further out apart, one quiet line each. */
  const listed = alertList(play.now?.alerts ?? [], (marine ?? []).map((a) => ({ ...a, onset: a.onset ?? null, url: a.url ?? null })))
  const offshore = offshoreLines(listed.offshore, now, timeZone)
  const stripAlerts: StripAlertIn[] = listed.beach.map((a) => ({ event: a.event, onset: a.onset ?? null, ends: a.ends, url: a.url, headline: a.headline, description: a.description, sender: a.sender, zones: 'zones' in a ? (a as { zones?: string[] }).zones : undefined }))
  /* Batch SIMPLE-4, Section 4.1: a storm warning in force is the card, in plain words, with its text a tap away; the tiles speak for the storm (src/core/stormWords.ts). */
  /* SIMPLE-8d-0, 5: with its onset, so a warning that starts tomorrow is not in force today. */
  const stormAlerts = listed.beach.map((a) => ({ event: a.event, onset: a.onset ?? null, ends: a.ends, url: a.url, headline: a.headline, description: a.description }))
  /* SIMPLE-8d-2i, 1: "until Sat 4 AM" when the end is not today (src/core/alertStrip.ts alertTimeWords). */
  const warn = warningCard(stormAlerts, now, (d) => alertTimeWords(d, now, timeZone))
  /* SIMPLE-8d-2b, 0: a High Surf warning says the waves its own text gives (src/core/stormFacts.ts alertWaveWords), the card's own alert. */
  const warnWaves = warn === null ? null : alertWaveWords(stormWarnings(stormAlerts, now)[0] ?? null)
  /* Batch SIMPLE-4, Section 4.1: in a storm, the water measured against NOAA's prediction at the tide station, and the nearest peak gust, each with its station and time; nothing when not known (src/core/stormFacts.ts). */
  const stormTide = useTide(warn !== null ? venue : null, now)
  const tideOk = stormTide.status === 'ok' && stormTide.predictions.curveSource === 'published' ? stormTide : null
  const level = useWaterLevel(tideOk?.station.id ?? null)
  const surge = tideOk === null ? null : waterAnomalyFt(level, tideOk.predictions.curve, now)
  const peak = warn === null ? null : nearestPeakGust(gustSources(obs), now)
  /* SIMPLE-8d-1d, 6: one fact, two parts at most; before the warning starts the gust is "Now: gusts 9 kt" or nothing (src/core/stormFacts.ts stormFactLine). */
  /* SIMPLE-8d-2, 0.1: the fact that fits the warning's name leads (src/core/stormFacts.ts alertFactKind); the sheet says every fact known over each alert's text. */
  const waterFact = surge === null || level === null || tideOk === null ? null : `Water ${waterWords(surge, units.distance)} · ${stationLabel(tideOk.station)} ${formatClock(level.at, timeZone)}`
  const factWind = (mps: number) => `${Math.round(windIn(mps, units.wind) ?? 0)} ${windUnitLabel(units.wind)}`
  const factClock = (d: Date) => formatClock(d, timeZone)
  const stormLine = stormFactLine({
    event: warn?.what ?? null,
    waves: warnWaves,
    water: waterFact,
    gust: peak,
    started: warn === null || warn.onset === null || warn.onset.getTime() <= now.getTime(),
    now,
    wind: factWind,
    clock: factClock,
  })
  /* SIMPLE-8d-2c, 6.1: a marine alert's sheet leads with its own words, window and the wind its text gives (src/core/marineAlerts.ts marineAlertLine). */
  const marineSay = (a: StripAlertIn) => {
    const m = (marine ?? []).find((x) => x.url !== null && x.url !== undefined && x.url === a.url)
    const line = m === undefined ? null : marineAlertLine({ event: m.event, onset: m.onset ?? null, ends: m.ends, description: m.description }, now, timeZone, windSayFor(units.wind))
    /* SIMPLE-8d-2f 4b: the nearest zone's window is the headline; a farther zone's earlier start, under it. */
    const earlier = m === undefined || line === null ? null : earlierOffshoreLine(m, now, timeZone)
    return line === null ? [] : earlier === null ? [line] : [line, earlier]
  }
  const sheetFacts = (a: StripAlertIn) => [...marineSay(a), ...(warn === null ? [] : alertSheetFacts({ event: a.event, headline: a.headline, description: a.description, water: waterFact, gust: peak, wind: factWind, clock: factClock }))]
  /* Batch SIMPLE-3, Sections 1 and 1b: the fog and the rain here, from the one hook (the storm play's radar scan, the briefing's facing: nothing asked twice). */
  const fr = useFogRain(venue, now, timeZone, { radar: play.now?.radar ?? null, ...(brief.settled.facing ? { facing: brief.facing } : {}) })
  /* Batch SIMPLE-3, Sections 1b.3 and 2b.2: the rain and Supermoon alerts, under the Go alert's switch (src/lib/goAlert.ts). */
  /* SIMPLE-8, 4.9: the rain card holds until the nowcast's next two updates agree it is dry, then says so (src/core/rainHold.ts); every call is kept on the phone (src/lib/rainRecord.ts). */
  const rainHold = useRainHold(venue, fr.rain === null ? null : { state: fr.rain.state, startsAt: fr.rain.startsAt, intensity: fr.rain.intensity }, now)
  useRainMoonAlerts(fr.rain, moonHomeMoment(now, venue.lat, venue.lon, timeZone), now, timeZone)
  /* SIMPLE-8c, 9: the rain card swiped away or ×: away until the call changes (src/core/rainHold.ts rainCallKey). */
  const rainAway = useRainPutAway(rainCallKey(rainHold))

  const wx = brief.wx
  const at = (n: string, t: Date) => (wx === null ? null : hourlyAt(wx, n, t))
  const sunUp = (t: Date) => getPosition(t, venue.lat, venue.lon).altitude > -0.8
  const cover = { low: at('cloud_cover_low', now), mid: at('cloud_cover_mid', now), high: at('cloud_cover_high', now) }
  /*
   * SIMPLE-8: now's ONE sky word, the Weather page's (src/lib/skyNowHere.ts: a report under 45 min, else the
   * satellite's frame, else the forecast, said as such). The tile's line, the strip's Now, the map strip's word
   * (shareSkyWordNow) and the drawn skies are all this. The fast-cloud phrase (skyPhrase) is no longer put in its
   * place: it was a second word for now, from the forecast's +-2 h range.
   */
  const cond = skyNowHere(venue, wx, obs, now)
  /* Batch CORE, Section 4.1: the word for now, the one the map's strip says too. */
  useEffect(() => {
    shareSkyWordNow(venue, cond?.word ?? null)
  }, [venue, cond?.word]) // eslint-disable-line react-hooks/exhaustive-deps
  const live = useLiveSky('home', venue, now, at('weather_code', now), cover, cond?.word ?? null)
  /* SIMPLE-7, S2.9/S2.10: the home's drawn sky is W1's engine, fed as the Weather and Sky pages feed it (sun altitude first, clouds second), so the three always match. */
  const glassSky = useSkyGlassNow(venue, now, at('weather_code', now), cover, cond?.word ?? null)
  const ground = play.inPlay || live === null ? groundOf(getPosition(now, venue.lat, venue.lon).altitude, at('weather_code', now), play.inPlay) : live.ground

  const wind = windAt(wx, now, obs)
  /*
   * SIMPLE-8d-0, 5: storm mode only for a storm at the spot now or within 3 h (src/core/stormWords.ts stormNow):
   * the one wind (windAt, station-leaned) and the forecast's code and rain by the hour, the strikes, the rain nowcast.
   */
  const stormHours = Array.from({ length: 4 }, (_, k) => {
    const t = new Date(now.getTime() + k * HOUR)
    const w = k === 0 ? wind : windAt(wx, t, obs)
    return { at: t, mps: w?.mps ?? null, gustMps: w?.gustMps ?? null, code: at('weather_code', t), rainMm: at('precipitation', new Date(Math.ceil(t.getTime() / HOUR) * HOUR)) }
  })
  const strikeNear = play.now?.strikes == null ? null : nearestStrike(venue, play.now.strikes)
  const stormOn = stormNow({ now, hours: stormHours, strike: strikeNear, rain: fr.rain === null ? null : { state: fr.rain.state, intensity: fr.rain.intensity, startsAt: fr.rain.startsAt } })
  /* SIMPLE-8d-2h, 2: each tile its own gate: the sky only thunder or heavy rain, the surf only inside a gale or storm warning's hours. */
  /* SIMPLE-8d-2i, 2: "storm surf" only with the beach's own zone under a gale or storm warning AND the beach's wind (the surf's, coastal station first, src/core/beachWind.ts) 25 kt or more. */
  const beachWindMps = modelWindAt(surf.sea.wind, now)?.mps ?? null
  const storm = stormTiles(stormOn, now, call?.clearsAt ?? null, (d) => formatClock(d, timeZone), stormAlerts, beachWindMps === null ? null : beachWindMps / 0.514444)
  /* SIMPLE-8, 4.2: this hour's calls and the station's readings go on the phone's scoreboard (src/lib/scoreboardStore.ts); nothing is sent. */
  useScoreboard(venue, wx, obs, now)
  const short = (d: Date) => formatShortClock(d, timeZone)

  /* ----------------------------------------------------- the live parts */
  const daylight = daylightAt(surf.spot ?? venue)
  const surfWin = surfWindow(surf.series, now, daylight)
  const winHour = surfWin === null ? null : windowHour(surf.series, surfWin, now)
  const surfCall = surf.week[0]?.call ?? null
  /* SIMPLE-8d-0, 5: the badge, the "clean until" line and the "Clean now" card from the one surf state. */
  /* SIMPLE-8d-2h, 4: the chip's rating is the Surf page's Today (src/lib/useSurfNow.ts todayRating). */
  const surfState = surfTileState(storm, todayRating(surf.week), surfWin)
  const surfTag = surfState.tag
  const surfPart: SurfPart = {
    /* SIMPLE-8, 4.13: under a foot of face, "Flat" / "Ankle high", the Surf header's words (src/core/surfSizeWords.ts). */
    value: surfCall === null ? null : { text: surfSizeWords(surf.week[0]?.hour?.centerFt, surfCall.words) ?? surfCall.words, shared: { key: 'surf' } },
    tag: surfTag,
    /* SIMPLE-8d-2, 3: the body word left out when the value already says it ("Ankle high" over "ankle high · 8 s"). */
    line: [{ text: (surf.away !== null ? `at ${shortBeach(surf.away.name)}` : surfTileLine(surfCall === null ? null : (surfSizeWords(surf.week[0]?.hour?.centerFt, surfCall.words) ?? surfCall.words), surfLine(surf.sea, surf.now, now))) ?? '' }].filter((x) => x.text !== ''),
    far: surf.away?.far ?? null,
    /* Addendum 3, D1.1: the next daylight run (src/core/surfTileSpan.ts), each hour coloured by its quality. */
    bars: surfTileSpan(surf.series, now, daylight).map((h) => ({ v: h.centerFt, on: funOf(h), at: h.at.getTime(), tone: surfQualityTone(callOf(h, 0)?.quality ?? '') })),
    window: surfState.window === null ? null : { from: surfState.window.from.getTime(), to: surfState.window.to.getTime(), words: stretchWords(surfState.window, now, timeZone), size: callOf(winHour, 0)?.words ?? null, dark: surfState.window.dark === true },
    fun: (() => {
      const f = firstFun(surfDayHours(surf.series, timeZone).map((h) => ({ at: h.at, ft: h.centerFt, fun: funOf(h) })), now)
      return f === null || f === 'now' ? f : f.getTime()
    })(),
    coast: brief.facing !== null && surf.away === null,
    /* SIMPLE-8d-2, 3: the seven days the Surf page draws, the NWS's water alerts marking their days (never a day said clear). */
    week:
      surf.week.length === 0
        ? null
        : weekStrip(
            /* POLISH-3 2: each day's wind arrow, the called hour's wind against the surf read's own beach facing. */
            surf.week.map((d) => ({ date: d.date, call: d.call, centerFt: d.hour?.centerFt ?? null, parts: d.parts, windFromDeg: d.hour?.windFromDeg ?? null })),
            advisoryDays(stormAlerts, surf.week.map((d) => d.date), now, timeZone),
            surf.sea.facing ?? null,
          ),
  }
  /* The sky tile's cloud band: the cover now and the first change by the event. */
  /* S2.9.1: its "now" only from what was seen, a report under 45 min or the satellite's frame (src/core/skyFace.ts nowSky, src/core/homeWeather.ts bandHeadSeen). */
  const satKept = call === null ? null : satFor(venue.lat, venue.lon, call.event.getTime())
  const bandSeen = bandHeadSeen(
    nowSky(obs?.sky != null && obs.skyAt != null ? { sky: obs.sky, at: obs.skyAt } : null, satKept?.read == null || call === null ? null : { read: satKept.read, event: call.event }, cover, now),
    cover,
  )
  const bandRead = call === null ? null : cloudBand(at('cloud_cover', now), Array.from({ length: Math.max(0, Math.min(18, Math.ceil((call.event.getTime() - now.getTime()) / HOUR))) }, (_, k) => {
    const t = new Date(Math.floor(now.getTime() / HOUR) * HOUR + (k + 1) * HOUR)
    return { at: t, pct: at('cloud_cover', new Date(t.getTime() + HOUR / 2)) }
  }), timeZone, bandSeen)
  /* Batch SIMPLE-7, S2.9: Color tonight's kept answer (src/lib/bestSkyKept.ts), read here, never asked. */
  const kept = useKeptBestSky(venue, now)
  const pinkLine = kept.event === null || kept.event.kind !== 'sunset' ? null : pinkOverOcean({ event: kept.event.at, here: kept.here, facing: brief.facing, at: venue, now }, (a, b) => `${short(a)}–${short(b)}`)
  const pink = pinkLine === null || kept.event === null ? null : { text: pinkLine.text, event: kept.event.at.getTime() }
  const better = call === null || kept.event === null || Math.abs(kept.event.at.getTime() - call.event.getTime()) > 30 * 60_000 ? null : betterAt(kept.ranked, oneSkyCall(call.read).step, venue, units.distance === 'ft')
  const skyPart: SkyPart | null = call === null ? null : { kind: call.kind, event: call.event.getTime(), call: call.call, from: call.from?.getTime() ?? null, to: call.to?.getTime() ?? null, lookDeg: call.sunDeg, gapAt: call.read?.gapAt?.getTime() ?? null, dayIndex: call.dayIndex, band: bandRead?.words ?? null, bandTurnAt: bandRead?.turnAt ?? null, /* SIMPLE-8c, 8: the one evening colour call Color tonight reads too (src/core/oneSkyCall.ts). */ step: oneSkyCall(call.read).step, peak: peakOf(call.read, call.verdict)?.getTime() ?? null }
  /*
   * SIMPLE-8, 1.1 (8 Dec 3:42 PM, 1st Street Jetty: Tide "—"): the month
   * table first, else the day's predictions useTide holds (the same station),
   * else a month saved on this phone; never a dash while any of them has a
   * turn to come (src/core/homeCards.ts tideTileTurns).
   */
  /*
   * POLISH-3b, 4 (25 Dec 11:40, a Surf home near Norfolk: "Buchanan Creek · low 6:14p"): a Home with a surf
   * beach (the Surf home) reads the tide where its surf is, that beach's own open-coast station, the Surf
   * page's one answer (src/lib/useTide.ts openCoast); a weather or general Home the nearest station to the
   * spot, named on the tile. The month table (the briefing's, the spot's station) and a month saved for
   * another station are the general Home's only.
   */
  const surfTide = surfHomeOf(show, persona) && surf.spot !== null
  const tideSpot = surfTide && surf.spot !== null ? surf.spot : venue
  const tideHere = useTide(tideSpot, now, surfTide)
  const tideStation = tideHere.status === 'ok' ? tideHere.station.id : null
  const toTurns = (list: readonly TideExtreme[] | null) => list?.map((x) => ({ at: x.at.getTime(), feet: x.feet, kind: x.kind })) ?? null
  const monthTurns = surfTide ? [] : brief.turns
  const monthAhead = monthTurns.some((x) => x.at.getTime() > now.getTime())
  const savedTurns = useMemo(
    () => (monthAhead ? null : savedTideNear(tideSpot, tideStation, new Date(now.getTime() - TILE_TURNS_BACK_MS), surfTide)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [monthAhead, surfTide, tideSpot.lat, tideSpot.lon, tideStation, Math.floor(now.getTime() / HOUR)],
  )
  /* SIMPLE-8d-1e 4: no NOAA station within 50 km, the model's turns alone (src/core/modelTide.ts), never a saved station's. */
  const modelTide = tideHere.status === 'model'
  const tidePart: TidePart = { turns: modelTide ? tideTileTurns([toTurns(tideHere.extremes)], now.getTime()) : tideTileTurns([toTurns(monthTurns), toTurns(tideHere.status === 'ok' ? tideHere.predictions.extremes : null), toTurns(savedTurns)], now.getTime()) }
  const tideRetrying = tideHere.status === 'unavailable' && tideHere.reason === OPEN_COAST_RETRYING
  const said = windWords(wind, units.wind)
  /* Batch SIMPLE-5, Section 2.3: offshore / cross / onshore for the spot's beach (src/core/homeDay.ts windSideWords); no beach facing, nothing said. */
  /* SIMPLE-5 addendum 4, E1: a little inland, the Surf tile's beach's word within 25 mi (src/core/homeDay.ts windSideAt); SIMPLE-8c, 8: not named, the spot is in the header. */
  const beachKm = surf.away !== null && surf.spot !== null ? distanceMeters(venue, surf.spot) / 1000 : null
  /* SIMPLE-7, S2.5: on the spot's own surf beach, the surf read's side (one surf object). */
  const side = windSideAt(wind?.fromDeg ?? null, brief.facing, beachKm === null || surf.away === null ? null : { km: beachKm, facing: surf.sea.facing ?? null, name: shortBeach(surf.away.name) }, surf.away === null && surf.now !== null ? sideWord(surf.now) : null)
  /* SIMPLE-5 addendum 6, G4: these same words, held for the spot picker's live line under this spot (src/core/spotLiveLine.ts); settled only, nothing asked. */
  const lineSurf = surf.settled && brief.settled.facing && surf.away === null && storm.surf === null ? surfSizeWords(surf.week[0]?.hour?.centerFt, surfCall?.words) : null
  const lineQuality = lineSurf === null ? null : (surfCall?.quality ?? null)
  const lineWind = !(brief.settled.sea && brief.settled.facing) || wind === null ? null : windIn(wind.mps, units.wind) === null ? null : said === 'Calm' ? 'Calm' : `${Math.round(windIn(wind.mps, units.wind) ?? 0)} ${windUnitLabel(units.wind)}`
  useEffect(() => {
    keepHomeLine(lineSurf === null && lineWind === null ? null : { at: { lat: venue.lat, lon: venue.lon }, when: now.getTime(), surf: lineSurf, quality: lineQuality, wind: lineWind, side })
  }, [venue.lat, venue.lon, lineSurf, lineQuality, lineWind, side]) // eslint-disable-line react-hooks/exhaustive-deps
  const windPart: WindPart = {
    value: said === null ? null : { text: said, shared: { key: 'wind' } },
    tag: null,
    /* SIMPLE-6: the side word first, never cut; the gusts give way on a narrow tile (src/core/homeDay.ts windTileLine). D1.3: under 5 kt, "Calm · offshore" (windCalmSide). */
    line: windTileLine(gustWords(wind, units.wind), windCalmSide(side, wind?.mps ?? null)),
    /* Home_Visual: now and every 2 h, each with its speed. The same windAt, leaned to the station, as the words. */
    steps: wx === null ? null : [0, 2, 4, 6, 8].map((h) => {
      const w = h === 0 ? wind : windAt(wx, new Date(now.getTime() + h * HOUR), obs, now)
      return { fromDeg: w?.fromDeg ?? null, calm: w !== null && w.fromDeg === null, at: now.getTime() + h * HOUR, mps: w?.mps ?? null }
    }),
  }
  /* Drone: the one wind at 400 ft (Batch SIMPLE-3, Section 1c, src/lib/windNow.ts droneWindAt), now and by the hour, against the kit's rated wind. */
  const aloft = droneWindAt(wx, now, obs, now)
  const high = aloft?.mps ?? null
  const dTag = drone === null || high === null ? null : droneTag(high, drone.maxWindMps)
  const dSpeed = high === null ? null : `${Math.round(windIn(high, units.wind) ?? 0)} ${windUnitLabel(units.wind)}`
  /* Batch SIMPLE-5, Section 3: a blocker in the FAA data at the spot leads the tile ("Needs FAA approval · 0 ft zone"); the read is the Drone page's own. */
  const air = useAirspaceRead(venue, { afterHome: true })
  const blocker = airspaceBlocker(air === 'outside-us' ? null : air)
  const dronePart: DronePart = {
    ...(() => {
      /* Batch SIMPLE-7, S2.6 (7 Dec: "28 kt" over "28 kt at 400 ft"): the speed is said once (src/core/droneTile.ts droneTileWords). "Needs FAA approval" wrapped at 390 px (ux-rules 4), so a blocker is "FAA approval" over "needed · 0 ft zone". */
      const w = droneTileWords(dSpeed, dTag, blocker?.why ?? null, drone?.maxWindMps == null ? null : String(Math.round(windIn(drone.maxWindMps, units.wind) ?? 0)))
      return { value: w.value === null ? null : { text: w.value }, line: w.line === null ? null : [{ text: w.line }] }
    })(),
    tag: null,
    bars: wx === null ? [] : Array.from({ length: 12 }, (_, k) => {
      const t = k === 0 ? now : new Date(Math.floor(now.getTime() / HOUR) * HOUR + k * HOUR)
      const m = k === 0 ? high : (droneWindAt(wx, t, obs, now)?.mps ?? null)
      return { v: m === null ? null : (windIn(m, units.wind) ?? null), on: k === 0, at: t.getTime() }
    }),
    limit: drone?.maxWindMps == null ? null : windIn(drone.maxWindMps, units.wind),
  }
  /* Fish (Section 7.1): no all-day windows. "None today" only when every hour left today is 10 kt or more by the Wind tile's own wind. */
  const endOfDay = (() => {
    const d = localDate(now, timeZone)
    const left = Array.from({ length: 24 }, (_, k) => new Date(Math.floor(now.getTime() / HOUR) * HOUR + k * HOUR)).filter((t) => localDate(t, timeZone) === d)
    return left
  })()
  const windsLeft = wx === null ? [] : endOfDay.map((t, k) => (k === 0 ? wind : windAt(wx, new Date(t.getTime() + HOUR / 2), obs, now))).filter((w) => w !== null)
  const moonNext = (() => {
    /* The one moon (src/core/moonPass.ts): up, its set; down, its next rise; shown within 12 h. */
    const p = moonPass(now, venue.lat, venue.lon, timeZone)
    const e = p.up ? (p.set === null ? null : { kind: 'set' as const, at: p.set.getTime() }) : p.rise === null ? null : { kind: 'rise' as const, at: p.rise.getTime() }
    return e !== null && e.at > now.getTime() && e.at <= now.getTime() + 12 * HOUR ? e : null
  })()
  const fishPart: FishPart = { run: null, windy: windsLeft.length === 0 ? null : windsLeft.every((w) => (kt(w.mps) ?? 0) >= 10), noWind: wx === null, moon: moonNext }
  /* SIMPLE-8, 4.1: now's temperature and today's high and low, the Weather page's (src/lib/tempNowHere.ts: the nearest airport's report under an hour old, else the forecast, said as such; the low and high with the day's reports in them). */
  const tn = tempNowHere(wx, obs, now, timeZone)
  const fog = fr.fog
  const rain = fr.rain
  const weatherPart: WeatherPart = {
    tempC: tn.now.tempC,
    /* Not "forecast" beside the temperature when the sky word is the forecast's too (SIMPLE-8d-2, 3: the tile says neither). */
    tempSrc: tn.now.from === 'forecast' && cond?.from === 'forecast' ? null : tn.sourceShort,
    /* SIMPLE-8d-2, 3: the word alone on the tile, no "· forecast" (the Weather page still says where it came from). */
    cond: cond?.word ?? null,
    hiC: tn.hiC,
    loC: tn.loC,
    strip:
      wx === null
        ? null
        : weatherStrip({
            now,
            timeZone,
            lat: venue.lat,
            lon: venue.lon,
            nowcast: rain === null ? null : rain.bars.map((b) => ({ from: b.from.getTime(), mm: b.mm })),
            /* SIMPLE-8d-2i, 9: raining at the spot now, the Now slot says "Rain", never the chance. */
            rainingNow: rain?.state === 'raining',
            hour: (t, first, slotAt) => {
              /* The strip's Now is the one sky word's icon (as the Weather page's strip); later hours are the forecast's. */
              const c = first && cond?.icon != null ? { icon: cond.icon } : skyCondition({ code: at('weather_code', t), layers: { low: at('cloud_cover_low', t), mid: at('cloud_cover_mid', t), high: at('cloud_cover_high', t) }, day: sunUp(t), station: null })
              /* SIMPLE-8, 4.1: the strip's Now is the big number's temperature. SIMPLE-8b: the chance from the one rain series (src/lib/rainChanceHere.ts), and the hour's own rain, so each hour with rain shows its rain icon. */
              const chance = rainChanceAt(wx, slotAt, now)
              return { icon: c?.icon ?? null, tC: first ? tn.now.tempC : at('temperature_2m', t), rainPct: chance === null ? null : chance * 100, mm: rainMmIn(wx, slotAt) }
            },
          }),
    fog: fog === null || fog.line === null ? null : { line: fog.line, high: fog.now.level === 'high', windows: fog.windows.map((w) => ({ from: w.from.getTime(), to: w.to.getTime(), level: w.level })), say: fogSay(fog.now), strip: fogStripLine(fog, now) },
    rain:
      rain === null
        ? null
        : { state: rain.state, startsAt: rain.startsAt?.getTime() ?? null, intensity: rain.intensity, line: fr.rainLine, strip: rainStripShown(rain, now), bars: rain.bars.map((b) => ({ from: b.from.getTime(), mm: b.mm })), endsAt: rain.endsAt?.getTime() ?? null, endsBy: rain.endsBy, heavierAt: rain.heavierAt?.getTime() ?? null },
    rainHours: wx === null ? null : Array.from({ length: 7 }, (_, k) => { const end = Math.floor(now.getTime() / HOUR) * HOUR + (k + 1) * HOUR; /* SIMPLE-8d-2i, 5: the hour's chance as the strip's row says it (src/lib/rainChanceHere.ts rainChanceAt). */ return { at: end, mm: at('precipitation', new Date(end)), chance: rainChanceAt(wx, end - HOUR, now) } }),
  }
  const st = brief.settled
  const skySettled = st.sky && stationNowAnswered(venue, now, online)
  /*
   * ONE HOME, NOT TWO (SIMPLE-8d-2h, 1). 23 Dec 12:23, VB, the same minute: State A, 65°, "High cloud", no
   * station, gusts 37 kt, "Storm surf", "storm · no color call"; State B, 68° "Oceana 11:56 AM", gusts 22 kt.
   * State A was the forecast alone: the weather, wind, surf, fish and drone parts settled on the forecast
   * (st.sea) while the station's report (useStationObs) was still out, so temperature, sky word and wind were
   * the models' (gusts 34.6 kt at noon, 36.5 at 1 PM) and stormNow's wind clause turned the surf and the sky
   * over; that state was then kept (holdPart) and painted first on the next open. Only the Sky part waited
   * for a station. Now every part that reads the station is `waiting` until it has answered (a report or
   * none): what the phone showed stays until then, and nothing forecast-only is kept (src/lib/homeSnapshot.ts
   * Keep.waiting). With nothing held the forecast is drawn at once (the cold first number, the speed audit).
   */
  const stationIn = !online || stationObsAnswered(venue)
  /*
   * Batch SIMPLE-4, Section 1.1: each part's stores, kept fresh by the one rule
   * (src/lib/freshness.ts), and what they say: fresh, loading, or failed and
   * why. The part carries its data's own time, so the age a tile says is the
   * data's, never the draw's.
   */
  const clock = Math.max(now.getTime(), useFreshnessClock())
  const keys = brief.fresh ?? { sea: [], sky: [], tide: [] }
  const station = stationObsFresh(venue)
  const freshOf: Record<HomePart, Freshness> = {
    weather: freshnessOf(keys.sea, clock),
    sky: freshnessOf(keys.sky, clock),
    surf: freshnessOf(surf.fresh ?? [], clock),
    tide: freshnessOf(keys.tide, clock),
    wind: freshnessOf([...keys.sea, station], clock),
    fish: freshnessOf([...keys.sea, ...keys.tide], clock),
    drone: freshnessOf(keys.sea, clock),
  }
  /*
   * Batch SIMPLE-7, S2.6 (S0's rule, Batch SIMPLE-5 Section 0.8: saved data
   * shows at once, and a failed refresh is ONE line at the top, "Couldn't
   * refresh · showing 4:02 PM"): a part whose sources all failed keeps the
   * last numbers this phone saved for the spot today, never a skeleton, a
   * dash line or "The hours didn't load" over them. Today's only: a high and
   * low, a "now", belong to their day.
   */
  const lastSaved = <T,>(empty: (d: T) => boolean) => ({ empty, maxMs: SAVED_TODAY_MS, valid: (_d: T, t: number, at: number) => localDate(new Date(at), timeZone) === localDate(new Date(t), timeZone) })
  const shown = useHomeParts(
    `${venue.lat.toFixed(3)},${venue.lon.toFixed(3)}`,
    {
      weather: { live: weatherPart, settled: st.sea && fr.settled, waiting: !stationIn, dataAt: freshOf.weather.dataAt, ...lastSaved<WeatherPart>((d) => d.tempC === null && d.hiC === null && (d.strip == null || d.strip.length === 0)) },
      /* POLISH-3 1: an answer with no call in it never covers the last call shown (the tile keeps it, never a dash). */
      sky: { live: skyPart, settled: skySettled, valid: skyLive, dataAt: freshOf.sky.dataAt, empty: (d: SkyPart | null) => d === null || d.step == null },
      surf: { live: surfPart, settled: surf.settled && st.facing, waiting: !stationIn, dataAt: freshOf.surf.dataAt, ...lastSaved<SurfPart>((d) => d.value === null && d.bars.length === 0) },
      /* SIMPLE-8, 1.1: a table with a turn to come is an answer, whichever source it came from; one with none never covers the turns this phone last showed. */
      tide: { live: tidePart, settled: (surfTide ? tideHere.status !== 'loading' && tideHere.status !== 'idle' : st.tide) || tideLive(tidePart, now.getTime()), valid: tideLive, dataAt: freshOf.tide.dataAt, empty: (d: TidePart) => !tideLive(d, now.getTime()), maxMs: SAVED_TODAY_MS },
      wind: { live: windPart, settled: st.sea && st.facing, waiting: !stationIn, dataAt: freshOf.wind.dataAt, ...lastSaved<WindPart>((d) => d.value === null && d.steps === null) },
      fish: { live: fishPart, settled: st.sea, waiting: !stationIn, dataAt: freshOf.fish.dataAt },
      drone: { live: dronePart, settled: st.sea, waiting: !stationIn, dataAt: freshOf.drone.dataAt, ...lastSaved<DronePart>((d) => d.value === null && d.bars.length === 0) },
    },
    now,
  )
  /* Batch SIMPLE-6, H7: Settings › Debug › Speed's two moments, once per page load (src/lib/homeSpeed.ts). */
  const anyShown = HOME_PARTS.some((k) => shown[k] !== null)
  const allShown = HOME_PARTS.every((k) => shown[k] !== null)
  useEffect(() => {
    if (anyShown) markHomeNumber()
    if (allShown) markHomeTiles()
  }, [anyShown, allShown])
  /* SIMPLE-8b 1.12: the tip goes by itself 6 s after it is shown (src/lib/tileHint.ts TILE_HINT_MS), for good (onHintDone keeps it gone). */
  const hintDone = useRef(onHintDone)
  hintDone.current = onHintDone
  const tipUp = hint && toast === null
  useEffect(() => {
    if (!tipUp) return
    return tipClock(() => hintDone.current?.())
  }, [tipUp])
  /* Pull to refresh (Section 1.1): a pull down on the home asks every store again. Batch SIMPLE-6, H5: the page slides down and one spinner sits in the gap above it (src/core/pullGesture.ts), in the installed app only (src/lib/displayMode.ts); the old pill and its words are behind HOME_PULL_WORDS. */
  const engine = useEngineView()
  const [installed] = useState(() => HOME_PULL_IN_TAB || isInstalled())
  const pulled = usePullRefresh(requestRefresh, engine, installed)
  const pull = usePull(HOME_PULL_WORDS && installed ? requestRefresh : null)
  const pullHandlers = HOME_PULL_WORDS ? pull.handlers : pulled.handlers
  const slide = pulled.state.phase === 'idle' ? undefined : pulled.state.phase === 'pulling' || pulled.state.phase === 'ready' ? 'drag' : 'settle'

  /* ----------------------------------------------------- the moment, from what is shown */
  const sky = shown.sky === null || !skyLive(shown.sky.data, now.getTime()) ? null : shown.sky.data
  const tideShown = shown.tide?.data ?? null
  const nextTurn = tideShown === null ? null : (tideShown.turns.find((x) => x.at > now.getTime()) ?? null)
  const surfShown = shown.surf?.data ?? null
  const wShown = shown.weather?.data ?? null
  const shortHome = useShortHome()
  const { moment, moonRow } = useMemo<{ moment: Moment | null; moonRow: string | null }>(() => {
    const coast = surfShown?.coast === true
    const w = surfShown?.window ?? null
    const clean = coast && w !== null ? cleanMoment({ from: new Date(w.from), to: new Date(w.to), words: w.words, size: w.size, dark: w.dark }, now, timeZone) : null
    const fun = surfShown?.fun ?? null
    const swell = coast ? swellMoment(fun === null || fun === 'now' ? fun : new Date(fun), null, now, timeZone) : null
    /* Batch SIMPLE-3, Section 2b: the moon's one moment (Supermoon, Big moonrise, Moonset at sunrise; src/core/moonMoment.ts). */
    /* SIMPLE-8d-2c, 6.2: on a full moon rising within 90 min of sunset, that card says the headline, whatever the rank (src/core/fullMoonHeadline.ts). */
    const moon = fullMoonMoment(fullMoonHeadline(now, venue.lat, venue.lon, timeZone), moonHomeMoment(now, venue.lat, venue.lon, timeZone), now)
    const skyM = sky === null ? null : skyMoment({ kind: sky.kind, event: new Date(sky.event), call: sky.call, from: sky.from === null ? null : new Date(sky.from), to: sky.to === null ? null : new Date(sky.to), sunDeg: sky.lookDeg, gapAt: sky.gapAt == null ? null : new Date(sky.gapAt), step: sky.step ?? null }, now, timeZone)
    const r = wShown?.rain ?? null
    const held = rainHold.call
    const rainM = rainAway.away
      ? null
      : (rainGoneMoment(rainHold.gone, now, timeZone, RAIN_FADE_MS) ??
        (held !== null ? rainMoment({ state: held.state, startsAt: held.startsAt === null ? null : new Date(held.startsAt), intensity: held.intensity }, now, timeZone) : r == null ? null : rainMoment({ state: r.state, startsAt: r.startsAt === null ? null : new Date(r.startsAt), intensity: r.intensity }, now, timeZone)))
    const f = wShown?.fog ?? null
    /* Addendum 6, G5: the fog and a warning are the alert strip's lines, not cards (src/config/flags.ts HOME_FOG_MOMENT, HOME_WARNING_MOMENT). */
    const fogM = !HOME_FOG_MOMENT || f == null ? null : fogMoment({ line: f.line, now: { say: f.say ?? null }, windows: f.windows.map((x) => ({ from: new Date(x.from), to: new Date(x.to), level: x.level })) }, now)
    /* Batch SIMPLE-4, 3.6: an NWS warning here (the point's or the marine zone's) beats every other card. */
    const warnM = !HOME_WARNING_MOMENT ? null : warningMoment(listed.beach, now, timeZone)
    /* Section 7.1: no fish moment until a real computed window exists (the calm-water run said "7 AM–9 PM"). */
    const found = homeMoments([warnM, skyM, clean, swell, moon, rainM, fogM], shortHome)
    const picked = pickMoment(found, persona, now)
    /* SIMPLE-8d-2h step 1: a sunset of 3 or more has the card; the full moon is its one-line row under it. */
    return { moment: picked, moonRow: moonRowLine(found, picked) }
  }, [sky, surfShown, wShown, now, timeZone, venue, persona, play.now?.alerts, marine, listed.beach.length, rainHold, rainAway.away, shortHome]) // eslint-disable-line react-hooks/exhaustive-deps

  /* Batch SIMPLE-6, H4.3: only what was picked, in the order picked (src/core/homePicks.ts); never asked, every tile in the one order. */
  const order: TileKind[] = show === null ? tileOrder(persona, HOME_FISH_TILE) : [...show.tiles]
  const wide = wideTiles(order)
  /* H1.1: nothing on but Weather: the home IS the Weather page, one scroll; ☰ still reaches every page. */
  const weatherHome = show !== null && justWeather(show)
  /* SIMPLE-8b 1.3: Shoot mode, Shoot among the picks (or the old one answer, Shoot): the planner's door, Your plans and the golden time on the Sky tile. */
  const shootMode = show !== null ? show.picks.includes('shoot') : persona === 'shoot'
  /* SIMPLE-8d-2, 3: the Surf home (Surf the one answer, or among the picks): the Surf tile's picture is the week. */
  const surfMode = surfHomeOf(show, persona)
  /*
   * The planner's light cell (src/lib/goldenChip.ts goldenWords) is asked for in Shoot mode only, as its own
   * download: imported here it moved goldenChip and goldenNext into the first download, and the Weather tile's
   * tap painted its page ~30 ms later at 4x CPU (tap paint, 10 Dec: 234-242 ms against 103-213 on main).
   */
  const [golden, setGolden] = useState<typeof import('../lib/goldenChip.ts') | null>(null)
  useEffect(() => {
    if (!shootMode || golden !== null) return
    let live = true
    void import('../lib/goldenChip.ts').then((m) => live && setGolden(m), () => undefined)
    return () => {
      live = false
    }
  }, [shootMode, golden])
  /*
   * The grid has three rows (home fit): Your plans take the rows the tiles leave empty, never a tile's
   * room. Two or more empty: up to HOME_PLANS_MAX; one: the newest; none: the button alone.
   */
  const rowsLeft = 3 - (wide.length + Math.ceil((order.length - wide.length) / 2))
  const plansShown = rowsLeft >= 2 ? HOME_PLANS_MAX : rowsLeft === 1 ? 1 : 0
  /* POLISH-3 1: the Surf home with a row the tiles leave empty fills it with the Buoy and Cams tiles (src/components/HomeSurfTiles.tsx); Shoot's plans keep their rows. */
  const surfRow = surfMode && !shootMode && rowsLeft >= 1
  const pillWords = persona !== null ? PERSONA_PILL[persona] : show === null ? 'Pick yours' : 'Everything'
  /*
   * Addendum A4: offline, the saved forecast fades with age (src/core/offlineForecast.ts): dimmed
   * from 24 h; from 72 h only what the phone computes is up front (the sun, the moon, the tide) and
   * the saved forecast is behind a tap. The age is the oldest source's last answer, the time the
   * one line says.
   */
  const savedAt = engine.shownAt
  const age = forecastAge(savedAt, now, online)
  const [showOld, setShowOld] = useState(false)
  const held = age === 'old' && !showOld && savedAt !== null
  const stripFog = shown.weather?.data.fog?.strip ?? null
  /* SIMPLE-8c, decision 8: at the largest text, one tile to a row (src/core/homeColumns.ts). */
  const oneColumn = useOneColumn()
  const strip = alertStrip(stripAlerts, stripFog === null ? null : { words: stripFog, now: shown.weather?.data.fog?.say === 'now' }, now, timeZone, offshore)

  return (
    <div
      className={`home homep home--${ground}`}
      role="dialog"
      aria-label="Home"
      data-persona={persona ?? 'none'}
      data-columns={oneColumn ? 'one' : undefined}
      data-aged={age === 'fresh' ? undefined : age}
      data-pull={slide}
      data-hint={hint ? '' : undefined}
      style={slide === undefined ? undefined : ({ '--pull-y': `${Math.round(pulled.state.offset)}px` } as CSSProperties)}
      {...pullHandlers}
      onClickCapture={(e) => {
        /* A passive tap (inside the weather back-off); a tap on Retry is Retry's alone (src/lib/freshness.ts tapNudges). */
        void tapNudges(e.target)
        /* E6: the first tap on a tile ends the hint for good (SIMPLE-8b 1.12: the Weather-first home's tiles too, src/lib/tileHint.ts tileHintTap). */
        if (hint && tileHintTap(e.target)) onHintDone?.()
      }}
    >
      <PullIndicator pull={pulled.state} timeZone={timeZone} />
      {!HOME_PULL_WORDS || pull.state === null ? null : (
        <p className="homep__pull" role="status" data-pull={pull.state} style={{ transform: `translate(-50%, ${Math.round(pull.dy)}px)` }}>
          {pull.state === 'ready' ? 'Release to refresh' : pull.state === 'pulling' ? 'Pull to refresh' : 'Refreshing'}
        </p>
      )}
      {/* SIMPLE-7 W1: the Just weather home draws its own sky (src/components/SkyGlass.tsx), not this one under it. */}
      {live === null || play.inPlay || (weatherHome && WEATHER_GLASS) ? null : HOME_SKY_GLASS ? <SkyGlass scene={glassSky} /> : <LiveSkyDraw sky={live} />}
      {weatherHome ? (
        /*
         * SIMPLE-8d-2c, 5.1: the Just weather Home wears the Weather page's header (src/components/PageShell.tsx
         * PageTitles' look): "Weather" over "the spot · now ⌄", the ⌄ the spot picker. No hero box: the sky
         * is the page's own, full-bleed (src/components/SkyGlass.tsx).
         */
        <header className="homep__head homep__head--page" data-shared-head>
          <div className="ppage__titles">
            <p className="ppage__title">Weather</p>
            <button type="button" className="ppage__sub ppage__subbtn homep__spot" data-spot-change onClick={onSwitchSpot} disabled={onSwitchSpot === undefined} aria-label={`${headName.shown} · now: change the spot`}>
              <span className="ppage__subwords">
                <span className="homep__spotname" data-spot-name>
                  {headName.shown}
                </span>
                {' · now'}
              </span>
              <svg className="ppage__chev" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M7 10l5 5 5-5" />
              </svg>
            </button>
          </div>
          {onStar === undefined ? null : (
            <button type="button" className="homep__star" data-star={starred ? 'on' : 'off'} aria-pressed={starred} aria-label={starred ? `${placeName} is in Your spots: take it out` : `Keep ${placeName} in Your spots`} onClick={onStar}>
              {starred ? '★' : '☆'}
            </button>
          )}
        </header>
      ) : (
      <header className="homep__head">
        <button
          type="button"
          className="homep__spot home__spot"
          onClick={headName.street !== null && !streetShown ? () => setStreetFor(placeName) : onSwitchSpot}
          disabled={onSwitchSpot === undefined && (headName.street === null || streetShown)}
          aria-label={headName.street !== null && !streetShown ? `${headName.shown}: show the street` : `${streetShown && headName.street !== null ? headName.street : headName.shown}: find a spot`}
        >
          <span className="homep__spotname home__spotname" data-spot-name>
            {streetShown && headName.street !== null ? headName.street : headName.shown}
          </span>
          <svg className="homep__chev" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M2.5 4.5L6 8l3.5-3.5" />
          </svg>
        </button>
        {onStar === undefined ? null : (
          <button type="button" className="homep__star" data-star={starred ? 'on' : 'off'} aria-pressed={starred} aria-label={starred ? `${placeName} is in Your spots: take it out` : `Keep ${placeName} in Your spots`} onClick={onStar}>
            {starred ? '★' : '☆'}
          </button>
        )}
        {/* SIMPLE-8, 3.1 + 4.13: no "Surf first" / "Weather first" pill; only "Pick yours" while nothing is picked (HOME_PERSONA_PILL). ☰ › Settings changes it. */}
        {!HOME_PERSONA_PILL && !(persona === null && show === null) ? null : (
          <button type="button" className="homep__pill" data-persona-pill onClick={onPersona} aria-label={persona === null && show === null ? 'What do you do outside? Pick one' : `${pillWords}: change`}>
            {pillWords}
          </button>
        )}
      </header>
      )}
      {/* Batch SIMPLE-5, Section 0.8: the one line about the data (src/components/RefreshLine.tsx). */}
      <RefreshLine online={online} timeZone={timeZone} now={now} cachedAt={cachedPaintAt(shown, now.getTime())} />
      {toast === null ? null : (
        /* SIMPLE-8, 3.1: it floats over the foot, never over the spot ⌄, never pushing the home down (src/lib/homeToast.ts). */
        <p className="homep__toast homep__toast--float" role="status" data-home-toast>
          {toast}
        </p>
      )}
      {!hint || toast !== null ? null : (
        /* SIMPLE-8b 1.12: a tip over the top of the home with its ×, never a pill in the flow pushing the tiles down; gone after the first tile tap, the × or TILE_HINT_MS. */
        /* A tap on the tip itself puts it away too: for its few seconds it covers the head. */
        <div className="homep__tip" role="status" data-home-hint onClick={() => onHintDone?.()}>
          <p className="homep__tipwords">{TILE_HINT_WORDS}</p>
          <button type="button" className="homep__tipx" aria-label="Close the tip" onClick={() => onHintDone?.()}>
            ×
          </button>
        </div>
      )}
      {weatherHome ? (
        <main className="homep__body homep__body--weather" data-home-weather>
          <Suspense fallback={null}>
          <WeatherPage
            layout="home"
            venue={venue}
            placeName={placeName}
            timeZone={timeZone}
            units={units}
            now={now}
            onBack={onClose}
            onRadar={() => onOpen('radar-map')}
            onHour={(t) => onOpen('weather', t)}
            onTile={(t) => onOpen(t)}
            skyCall={(() => {
              const sk = shown.sky?.data ?? null
              return sk === null || sk.step == null ? null : { step: sk.step, at: sk.event }
            })()}
            plain={(() => {
              /* H1.1's one plain line ("Dry next 6 h"): the Weather tile's own rain line (src/core/homeRainLine.ts), under the same rules. */
              const w = shown.weather?.data ?? null
              return w?.rain != null && nowcastValid(savedAt, now, online) ? (rainLine(w.rain, w.rainHours, now, timeZone)?.text ?? null) : null
            })()}
            alerts={<AlertStrip {...strip} facts={warn === null ? null : stormLine} sheetFacts={sheetFacts} onFog={() => onOpen('weather')} timeZone={timeZone} at={venue} />}
          />
          </Suspense>
        </main>
      ) : null}
      {weatherHome ? null : (
      <>
      {/* Addendum 6, G5: ONE alert strip, at most two lines: the NWS alerts with their windows, the fog's line; in a storm its measured facts. */}
      <AlertStrip {...strip} facts={warn === null ? null : stormLine} sheetFacts={sheetFacts} onFog={() => onOpen('weather-fog')} timeZone={timeZone} at={venue} />
      <main className={oneColumn ? 'homep__body homep__body--scroll' : 'homep__body'}>
        {moment === null ? null : moment.kind === 'rain' ? (
          /* SIMPLE-8c, 9: the rain card can be put away, swiped sideways or with its ×, until the call changes. */
          <RainCard moment={moment} onOpen={() => onOpen(moment.target)} onAway={rainAway.putAway} />
        ) : (
          <button type="button" className={moment.oneLine === true ? 'hmoment hmoment--one' : 'hmoment'} data-moment={moment.kind} onClick={() => onOpen(moment.kind === 'fog' ? 'weather-fog' : moment.target)}>
            <MomentIcon kind={moment.kind} />
            <span className="hmoment__words">
              {/* SIMPLE-8d-2c, 6.2: the full moon headline is its line alone (src/core/homeTiles.ts Moment.oneLine). */}
              {moment.oneLine === true ? null : <span className="hmoment__eyebrow">{moment.eyebrow}</span>}
              <span className="hmoment__line">{moment.line}</span>
              {/* SIMPLE-8d-2h step 1: under a sunset of 3 or more, the full moon's line, one quiet row in the card. */}
              {moonRow === null ? null : (
                <span className="hmoment__moon" data-moon-row>
                  {moonRow}
                </span>
              )}
            </span>
            <Chev />
          </button>
        )}
        {held ? (
          <div className="hold" data-old-forecast>
            <p className="hold__sun">{sunMoonWords(venue, now, timeZone)}</p>
            <button type="button" className="hold__btn" onClick={() => setShowOld(true)}>
              {oldForecastWords(savedAt, now)} ›
            </button>
          </div>
        ) : (
          <WeatherTile shown={shown.weather} says={saysOf('weather', shown.weather, shown.weather !== null && shown.weather.data.tempC !== null)} now={now} timeZone={timeZone} units={units} online={online} savedAt={savedAt} rainCard={moment?.kind === 'rain'} onOpen={(t) => onOpen('weather', t ?? undefined)} />
        )}
        <div className="htiles" data-tiles={order.join(' ')}>
          {(held ? order.filter((k) => k === 'tide') : order).map((k) => (
            /* POLISH-3 1: one way to open things: a tile opens its page; the big Map button is the home's one way to the map (each page keeps the map icon in its header). */
            <Tile key={k} kind={k} wide={wide.includes(k)} onOpen={() => onOpen(k)} {...tileOf(k)} />
          ))}
          {!surfRow || held ? null : (
            <>
              <HomeBuoyTile read={surf} sea={surf.sea} now={now} onOpen={() => onOpen('surf')} />
              <HomeCamsTile spot={surf.spot ?? venue} miles={units.distance === 'ft'} onOpen={() => onOpen('surf')} />
            </>
          )}
          {/* SIMPLE-8b 1.3: Shoot mode's one way into the planner, under the tiles, and the plans it saved on this phone. No new page: the planner and the plan on its map. */}
          {!shootMode || onPlanShoot === undefined ? null : (
            <div className="hplan" data-home-plan>
              <button type="button" className="hplan__go" data-plan-shoot onClick={onPlanShoot}>
                Plan a shoot
                <Chev />
              </button>
              {plans.length === 0 || plansShown === 0 || onOpenPlan === undefined ? null : (
                <section className="hplan__list" aria-label="Your plans" data-your-plans>
                  <p className="hplan__title">Your plans</p>
                  {plans.slice(0, plansShown).map((pl) => (
                    <button key={pl.id} type="button" className="hplan__row" data-plan-id={pl.id} onClick={() => onOpenPlan(pl.id)}>
                      <span className="hplan__name">{pl.name}</span>
                      <span className="hplan__meta num">{pl.meta}</span>
                      <Chev />
                    </button>
                  ))}
                </section>
              )}
            </div>
          )}
        </div>
      </main>
      </>
      )}
      <nav className="homep__dock" aria-label="Map and menu">
        <button type="button" className="hdock__map hbtn--round" onClick={onOpenMap} aria-label="Open the map">
          Map
        </button>
        <button type="button" className="hdock__menu hbtn--round" onClick={onMenu} aria-label="Menu">
          <svg className="hdock__glyph" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
      </nav>
    </div>
  )

  /* ----------------------------------------------------- each tile, from what is shown */
  /** Section 1.1/1.2/1.6: the line under the detail line: nothing, the age, "couldn't refresh · Retry", or "Didn't load · Retry". */
  function saysOf(k: HomePart, _p: Shown<unknown> | null, hasValue: boolean): TileSays {
    /* Batch SIMPLE-5, Section 0.8: no age and no Retry on a tile; "Didn't load" only with no value at all (the one line at the top says the rest). */
    return tileSays({ fresh: freshOf[k], hasValue })
  }
  /** The tile's body with what it says about its age, and "Didn't load" in place of a dash when nothing came. */
  function withSays(k: HomePart, p: Shown<unknown> | null, body: TileBody): TileBody {
    const says = saysOf(k, p, body.value !== null)
    return says?.kind === 'missing' ? { ...body, value: { text: "Didn't load" }, line: [{ text: says.reason }], pic: null, says } : { ...body, says }
  }
  function hourWord(ms: number): string {
    return formatShortHour(new Date(ms), timeZone)
  }
  function tileOf(k: TileKind): TileBody {
    const body = tileBody(k)
    if (k === 'water' || body.skeleton === true) return body
    return withSays(k, shown[k], body)
  }
  function tileBody(k: TileKind): TileBody {
    const clock = (d: Date) => formatClock(d, timeZone)
    if (k === 'surf') {
      const p = shown.surf
      if (p === null) return { label: 'Surf', value: null, line: null, pic: null, skeleton: true }
      const bars = p.data.bars
      const s0 = bars[0]?.at ?? Math.floor(now.getTime() / HOUR) * HOUR
      const w = p.data.window
      const hours = bars.map((b, i) => ({ at: new Date(b.at ?? s0 + i * HOUR) }))
      /* POLISH-3b 3: a mini of the Surf page's 24 hours: its scale, a now line, the best window outlined with "Best 10a–dark" (src/core/surfTileSpan.ts surfTileMarks). */
      const marks = surfTileMarks(hours, now, w)
      const win = w === null || marks.window === null ? null : { ...marks.window, text: surfTileWindowWords(w.words) }
      const tag = [p.data.tag, p.data.far ?? null].filter((x) => x !== null).join(' · ')
      /* Batch SIMPLE-5, Section 2.4: size (the value), quality (the tag) and "clean until 5p": the one window, from the one series Surf Now reads. */
      /* SIMPLE-8d-2, 3: the gold card already says the clean stretch: the tile does not say it again. */
      const clean = moment?.kind === 'glassy' ? null : cleanLine(w, now, timeZone)
      const rest = p.data.line ?? []
      const week = surfMode ? (p.data.week ?? null) : null
      return {
        label: 'Surf',
        tag: tag === '' ? null : tag,
        value: p.data.value,
        line: clean === null ? p.data.line : [{ text: clean }, ...rest.map((x, i) => (i === 0 ? { ...x, text: ` · ${x.text}` } : x))],
        pic: week !== null ? (
          <SurfWeekStrip
            strip={week}
            onDay={(date) => {
              askSurfDay(date)
              onOpen('surf')
            }}
          />
        ) : bars.length === 0 ? null : (
          /* POLISH-3b 3: the window's words take the row above the bars ("Best 7a–12p tmrw" says its day), so the key and "tomorrow" give way to them; the tag says the quality. */
          <BarsPic
            values={bars}
            floor={CHART_MIN_TOP_FT}
            tone="surf"
            keys={win === null ? surfBarsKey(bars.map((b) => b.tone)) : []}
            window={win}
            now={marks.now}
            scale={surfScale(bars.map((b) => b.v), CHART_MIN_TOP_FT)}
            note={win === null ? spanDayNote(hours, now, (t) => localDate(t, timeZone)) : null}
            ticks={surfTileTicks(hours, now, (t) => hourWord(t.getTime()), (t) => (localDate(t, timeZone) === localDate(now, timeZone) ? null : new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone }).format(t)))}
          />
        ),
      }
    }
    if (k === 'tide') {
      /* SIMPLE-8d-2h step 1: Back Bay has no tide card, its one line (src/core/tideWater.ts noTideLine). */
      const noTide = noTideLine(venue)
      if (noTide !== null) return { label: 'Tide', value: null, noValue: true, line: [{ text: noTide }], pic: null }
      /* Batch SIMPLE-5, addendum B1: NOAA's tide stations are the US's; outside it the tile says so, never a skeleton or a lone dash. */
      /* SIMPLE-8d-2c 1: outside the US, and still asking after TIDE_WAIT_MS, the one wording, the words alone (src/lib/useTide.ts tideNoneWords). */
      const noStation = { label: 'Tide', value: null, noValue: true, line: [{ text: NO_TIDE_STATION }], pic: null }
      /* TIDES-1 4: outside the US the model tide where EOT20 has the spot (tideOutsideUs is null there). */
      if (!isUsOnlySourceAvailableAt('noaa-tide', venue.lat, venue.lon) && tideOutsideUs(venue.lat, venue.lon) !== null) return noStation
      /* POLISH-3b, 4: the Surf home's open-coast station has not answered: said so while it is asked again, never another station's times. */
      const retryingTile = { label: 'Tide', value: null, noValue: true, line: [{ text: OPEN_COAST_RETRYING }], pic: null }
      const p = shown.tide
      if (p === null) return tideRetrying ? retryingTile : tideWaited(tideHere) ? noStation : { label: 'Tide', value: null, line: null, pic: null, skeleton: true }
      const head = tideTileNext(p.data.turns, now.getTime())
      /*
       * SIMPLE-8, 1.1: no turn to come from any source. While the station is
       * still being asked that is a skeleton (a value on its way, never a
       * dash); a station too far, or a table that did not load, says so.
       */
      if (head === null) {
        if (tideRetrying) return retryingTile
        if (tideWaited(tideHere)) return noStation
        if (tideHere.status === 'loading' || tideHere.status === 'idle') return { label: 'Tide', value: null, line: null, pic: null, skeleton: true }
        /* SIMPLE-8d-2, 0.2: the one wording (src/lib/useTide.ts tideNoneWords). */
        /* SIMPLE-8d-2b, 0: the words alone, in the value's place: no dash over them. */
        if (tideHere.status === 'no-station') return { label: 'Tide', value: null, noValue: true, line: [{ text: tideNoneWords(tideHere, { waiting: '' }) }], pic: null }
        return { label: 'Tide', value: null, line: [{ text: "the tide table didn't load" }], pic: null }
      }
      const turns = p.data.turns.map((x) => ({ at: new Date(x.at), feet: x.feet, kind: x.kind }))
      const next = { ...head.next, at: new Date(head.next.at) }
      const after = head.after === null ? null : { ...head.after, at: new Date(head.after.at) }
      const from = now.getTime() - 2 * HOUR
      const to = now.getTime() + 10 * HOUR
      const x = (t: number) => (t - from) / (to - from)
      const curve = Array.from({ length: 49 }, (_, i) => from + i * 15 * 60_000).flatMap((t) => {
        const feet = tideAt(turns, new Date(t))
        return feet === null ? [] : [{ x: x(t), feet }]
      })
      const feetNow = tideAt(turns, now)
      const inSpan = turns.filter((t) => t.at.getTime() > from && t.at.getTime() < to)
      return {
        label: 'Tide',
        /* SIMPLE-8d-2c, 3: the station the turns are from, when this answer is a station's (a kept table or the model's turns name none). */
        station: tideHere.status === 'ok' && !modelTide ? homeTideStation(tideHere.station) : null,
        value: { text: `${next.kind === 'high' ? 'High' : 'Low'} ${short(next.at)}`, shared: { key: 'tide', value: `${next.kind} ${clock(next.at)}`.toLowerCase() } },
        /* SIMPLE-8d-1e 4: the model's turns say so, as the whole line (shorter than "then falling · low 10:41p", so it fits the tile at 390 px). */
        /* SIMPLE-8d-2h step 1: Rudee Inlet on the Virginia Beach station says so, as the line. */
        line: [{ text: modelTide ? MODEL_TIDE_SHORT : ((tideHere.status === 'ok' ? borrowedTideWords(venue, tideHere.station.id) : null) ?? `then ${next.kind === 'high' ? 'falling' : 'rising'}${after === null ? '' : ` · ${after.kind} ${short(after.at)}`}`) }],
        pic: curve.length < 2 ? null : <TidePic curve={curve} now={feetNow === null ? null : { x: x(now.getTime()), feet: feetNow }} turns={inSpan.map((t) => ({ x: x(t.at.getTime()), feet: t.feet, text: short(t.at) }))} />,
      }
    }
    if (k === 'wind') {
      const p = shown.wind
      if (p === null) return { label: 'Wind', value: null, line: null, pic: null, skeleton: true }
      const steps = p.data.steps
      return {
        label: 'Wind',
        value: p.data.value,
        line: p.data.line,
        pic:
          steps === null ? null : (
            <WindPic
              steps={steps.map((s, i) => ({
                key: s.at,
                toDeg: s.fromDeg === null ? null : (s.fromDeg + 180) % 360,
                calm: s.calm,
                speed: s.mps == null ? null : String(Math.round(windIn(s.mps, units.wind) ?? 0)),
                at: i === 0 ? 'now' : hourWord(s.at),
              }))}
            />
          ),
      }
    }
    if (k === 'sky') {
      /* Batch SIMPLE-4, Section 4.1: in a storm the Sky tile makes no colour call; it says a clearing only when the app computed one (src/core/stormWords.ts stormTiles). */
      if (storm.sky !== null) return { label: 'Sky', value: storm.sky.clearing === null ? null : { text: storm.sky.clearing }, line: [{ text: storm.sky.clearing === null ? 'storm · no color call' : 'storm' }], pic: null }
      const p = shown.sky
      if (p === null) return { label: 'Sky', value: null, line: null, pic: null, skeleton: true }
      const c = sky
      /* Batch SIMPLE-6, H12: the step's word, its five dots beside the label, and H10's trend after the line when it has one. */
      const step = c?.step ?? null
      const word = stepWord(step)
      const ev = c === null ? null : new Date(c.event)
      /* H10: now or wait, at this minute (src/core/skyTrend.ts); the tile's word already says the step, so the phrase goes without it. */
      /* Batch SIMPLE-6, H9: "Dramatic sky" on the line only on the computed evidence (src/lib/dramaNow.ts), the same the Sky page's rare-light row says. */
      const drama = brief.drama ?? null
      const trend = c === null || ev === null ? null : skyTrend({ kind: c.kind, event: ev, step, peak: c.peak == null ? null : new Date(c.peak), lat: venue.lat, lon: venue.lon, closing: gapClosingAt(venue.lat, venue.lon, c.event), dramatic: drama !== null, color: { from: c.from == null ? null : new Date(c.from), to: c.to == null ? null : new Date(c.to) } }, now, short)
      /* POLISH-3 1: no word yet while the sky is still coming in, the skeleton; settled with none, the line alone (src/core/homeTiles.ts skyTileShows). */
      const shows = skyTileShows({ word, hasLine: ev !== null && c !== null, settled: skySettled })
      if (shows === 'skeleton') return { label: 'Sky', value: null, line: null, pic: null, skeleton: true }
      return {
        label: 'Sky',
        tag: step === null ? null : stepDots(step),
        value: word === null ? null : { text: word, shared: { key: 'skycall', value: word } },
        noValue: shows === 'words',
        line:
          ev === null || c === null
            ? null
            : [{ text: `${c.kind} ${short(ev)}`, ...(c.kind === 'sunset' && c.dayIndex === 0 ? { shared: { key: 'sunset', value: `sunset ${clock(ev)}`.toLowerCase() } } : {}) }, skyLookPiece(compassPoint(c.lookDeg)), ...(drama === null ? [] : [{ text: ' · Dramatic sky', trend: 'dramatic' }]), ...(trend === null ? [] : [{ text: ` · ${trend.rest}`, trend: trend.phase }])],
        pic: ev === null || c === null ? null : skyPic(c, ev, p.at),
        /* Batch SIMPLE-7, S2.9: Color tonight's own reads (src/core/colorTonightLines.ts), from the page's kept answer; never asked from here. */
        chip: pink === null || ev === null || Math.abs(pink.event - ev.getTime()) > 30 * 60_000 ? null : pink.text,
        /* SIMPLE-8b 1.3: in Shoot mode one more line, the planner's light cell at now ("Golden 4:05p", src/lib/goldenChip.ts goldenWords). */
        golden: shootMode && golden !== null ? golden.goldenWords(venue, now, timeZone, sunHiddenAt(venue, now, at('cloud_cover_low', now), at('cloud_cover_mid', now))) : null,
        add: better === null ? undefined : { words: `${better.text} ›`, onOpen: () => onOpen('bestsky'), door: 'bestsky' },
      }
    }
    if (k === 'fish') {
      const p = shown.fish
      if (p === null) return { label: 'Fish', value: null, line: null, pic: null, skeleton: true }
      const turn = nextTurn === null ? null : { kind: nextTurn.kind, at: new Date(nextTurn.at) }
      const moon = p.data.moon ?? null
      const windy = p.data.windy === true
      const span = 12 * HOUR
      const x = (t: number) => (t - now.getTime()) / span
      const turnsIn = (tideShown?.turns ?? []).filter((t) => t.at > now.getTime() && t.at <= now.getTime() + span)
      const moonWords = moon === null ? null : `moon${moon.kind} ${short(new Date(moon.at))}`
      return {
        label: 'Fish',
        /* Section 7.1: the next tide turn (and the moon) until a real computed window exists; "None today" by the Wind tile's own wind. */
        value: storm.fish !== null ? { text: storm.fish } : windy ? { text: 'None today' } : turn === null ? null : { text: `${turn.kind === 'high' ? 'High' : 'Low'} ${short(turn.at)}` },
        line: windy ? [{ text: 'wind 10 kt+' }] : [{ text: turn === null ? '' : 'tide turn' }, ...(moonWords === null ? [] : [{ text: `${turn === null ? '' : ' · '}${moonWords}` }])].filter((s) => s.text !== ''),
        pic:
          p.data.noWind && turn === null ? null : (
            <FishPic
              run={null}
              marks={[...turnsIn.map((t) => ({ x: x(t.at), kind: 'tide' as const })), ...(moon === null ? [] : [{ x: x(moon.at), kind: 'moon' as const }])]}
              ticks={[{ x: 0, text: 'now', tone: 'now' }, ...turnsIn.slice(0, 1).map((t): Tick => ({ x: x(t.at), text: short(new Date(t.at)), tone: 'tide' })), { x: 1, text: hourWord(now.getTime() + span) }]}
            />
          ),
      }
    }
    if (k === 'water') return { label: 'Water', water: { at: venue, unit: units.temperature }, value: null, line: null, pic: null }
    /* Batch SIMPLE-6, H6: no drone in Kit, no limit; the space says where one comes from, and the tap is Kit (G2's drawer). */
    const add = drone === null ? { words: DRONE_ADD_WORDS, onOpen: () => onOpen('kit') } : undefined
    const p = shown.drone
    if (p === null) return { label: 'Drone', value: null, line: null, pic: null, skeleton: true, add }
    const bars = p.data.bars
    const lim = p.data.limit
    return {
      label: 'Drone',
      add,
      value: p.data.value,
      line: p.data.line,
      /* S2.6: a y-scale on the chart; the limit line only with a drone's limit, and with none the hours alone set the scale (src/core/droneTile.ts). */
      pic: bars.length === 0 ? null : <BarsPic values={bars} floor={0} tone="drone" limit={lim} limitText={lim === null ? null : droneLimitWords(lim, windUnitLabel(units.wind))} scale={droneScale(bars.map((b) => b.v), lim, windUnitLabel(units.wind))} ticks={[{ x: 0, text: 'now', tone: 'now' }, { x: 1, text: bars[bars.length - 1]?.at === undefined ? '' : hourWord(bars[bars.length - 1].at as number) }]} />,
    }
  }

  /** Home_Visual's sky: the day's arc of the call's event, the sun now on it while it is up, the event's end marked, the cloud band over it. */
  function skyPic(c: SkyPart, ev: Date, madeAt: number): ReactNode {
    const t = getTimes(new Date(ev.getTime() + (c.kind === 'sunrise' ? 6 : -6) * HOUR), venue.lat, venue.lon)
    const rise = t.sunrise instanceof Date && !Number.isNaN(t.sunrise.getTime()) ? t.sunrise.getTime() : null
    const set = t.sunset instanceof Date && !Number.isNaN(t.sunset.getTime()) ? t.sunset.getTime() : null
    const nowShare = rise === null || set === null || now.getTime() < rise || now.getTime() > set ? null : (now.getTime() - rise) / (set - rise)
    return <SkyPic nowShare={nowShare} nowText="now" eventShare={c.kind === 'sunset' ? 1 : 0} lit={skyStripLit(c.call)} band={bandNow(c.band, c.bandTurnAt, now.getTime(), madeAt)} />
  }
}

/*
 * PULL TO REFRESH (Batch SIMPLE-4, Section 1.1). The home never scrolls up and
 * down, so a pull down on it is free: past PULL_READY_PX it says "Release to
 * refresh", and a release asks every store again (src/lib/freshness.ts
 * requestRefresh). A sideways move (the hour strip) or an upward one is left
 * alone, and a tap never moves far enough to start one.
 *
 * Batch SIMPLE-6, H5: kept behind HOME_PULL_WORDS (off; null turns it off).
 * Its pill moved down over a page that stayed still, onto the Weather tile's
 * hour strip; the pull is now src/lib/usePullRefresh.ts.
 */
const PULL_START_PX = 12
const PULL_READY_PX = 80
type PullState = 'pulling' | 'ready' | 'refreshing'
/**
 * SIMPLE-8c, decision 8: whether the tiles go one to a row, from the screen's
 * width and the root's font size as drawn; read again on a resize (Safari's
 * text zoom is one: the screen gets fewer CSS px wide).
 */
/** SIMPLE-8d-2h step 1: the home is short (src/core/homeTiles.ts SHORT_HOME_PX); read again on a resize. No layout (a server render): not short. */
function useShortHome(): boolean {
  const read = () => typeof window !== 'undefined' && typeof window.innerHeight === 'number' && window.innerHeight > 0 && window.innerHeight < SHORT_HOME_PX
  const [short, setShort] = useState(read)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return
    const again = () => setShort(read())
    window.addEventListener('resize', again)
    return () => window.removeEventListener('resize', again)
  }, [])
  return short
}

function useOneColumn(): boolean {
  /* A render with no layout (a server render, a test with a bare window) keeps the default two. */
  const read = () => (typeof window === 'undefined' || typeof getComputedStyle !== 'function' || typeof document === 'undefined' ? false : homeOneColumn(window.innerWidth, Number.parseFloat(getComputedStyle(document.documentElement).fontSize)))
  const [one, setOne] = useState(read)
  useEffect(() => {
    const again = () => setOne(read())
    /* A text size set after the first draw (a style sheet that came late) is read on the next frame. */
    if (typeof requestAnimationFrame !== 'function') return
    const raf = requestAnimationFrame(again)
    window.addEventListener('resize', again)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', again)
    }
  }, [])
  return one
}

function usePull(onRefresh: (() => void) | null): { state: PullState | null; dy: number; handlers: Pick<HTMLAttributes<HTMLDivElement>, 'onTouchStart' | 'onTouchMove' | 'onTouchEnd' | 'onTouchCancel'> } {
  /* `ready` lives with the gesture, not in render state: a release read a stale "pulling" when the moves and the release came before a render (Batch SIMPLE-5, S0: the refresh audit's pull never refreshed). */
  const start = useRef<{ x: number; y: number; on: boolean; ready: boolean } | null>(null)
  const [dy, setDy] = useState(0)
  const [state, setState] = useState<PullState | null>(null)
  useEffect(() => {
    if (state !== 'refreshing') return
    const t = setTimeout(() => setState(null), 1200)
    return () => clearTimeout(t)
  }, [state])
  const reset = () => {
    start.current = null
    setDy(0)
    setState((s) => (s === 'refreshing' ? s : null))
  }
  return {
    state,
    dy,
    handlers: {
      onTouchStart: (e: ReactTouchEvent<HTMLDivElement>) => {
        const t = e.touches[0]
        /* Batch SIMPLE-6, H1.1: in the Just-weather home's scroll, a drag down is the scroll going back up until it is at its top; only then a pull. */
        const scroller = e.target instanceof Element ? e.target.closest('.homep__body--weather, .homep__body--scroll') : null
        const scrolled = scroller !== null && scroller.scrollTop > 0
        start.current = onRefresh !== null && e.touches.length === 1 && t !== undefined && !scrolled ? { x: t.clientX, y: t.clientY, on: false, ready: false } : null
      },
      onTouchMove: (e: ReactTouchEvent<HTMLDivElement>) => {
        const s = start.current
        const t = e.touches[0]
        if (s === null || t === undefined) return
        const down = t.clientY - s.y
        const side = Math.abs(t.clientX - s.x)
        if (!s.on) {
          if (down > PULL_START_PX && down > side * 1.5) s.on = true
          else {
            if (side > PULL_START_PX || down < -PULL_START_PX) start.current = null
            return
          }
        }
        s.ready = down >= PULL_READY_PX
        setDy(Math.max(0, Math.min(PULL_READY_PX, down * 0.6)))
        setState(s.ready ? 'ready' : 'pulling')
      },
      onTouchEnd: () => {
        const go = start.current?.on === true && start.current.ready
        reset()
        if (go) {
          /* Addendum 5, F1 + E5: one refresh indicator, the thin line at the top (RefreshLine); the pill's "Refreshing" is behind HOME_PULL_REFRESHING_PILL. */
          if (HOME_PULL_REFRESHING_PILL) setState('refreshing')
          onRefresh?.()
        }
      },
      onTouchCancel: reset,
    },
  }
}

/** The beach's name short enough for one line: its first words up to 16 letters ("Virginia Beach", not "Virginia Beach Oceanfront"). */
function shortBeach(name: string): string {
  const words = name.split(/[\s,]+/).filter((w) => w !== '')
  let out = ''
  for (const w of words) {
    const next = out === '' ? w : `${out} ${w}`
    if (next.length > 16 && out !== '') break
    out = next
  }
  return out
}

/* ------------------------------------------------------------- pieces */

interface TileBody {
  label: string
  tag?: string | null
  /** Null: a dash (the part has answered and there is no value), or the skeleton while it has not. */
  value: Seg | null
  /** SIMPLE-8d-2b, 0: no value at all, not even the dash: the line takes its place ("No tide station nearby"). */
  noValue?: boolean
  line: Seg[] | null
  pic: ReactNode
  /** Batch SIMPLE-3, Section 0.5: nothing settled or kept for this part yet: a light skeleton, never "…" or a dash. */
  skeleton?: boolean
  /** The Water tile reads the water temperature itself (one reading, src/lib/waterTemp.ts). */
  water?: { at: { lat: number; lon: number }; unit: 'F' | 'C' }
  /** Batch SIMPLE-5, Section 0.8: "Didn't load" when the part has no value and its sources gave up (src/lib/freshness.ts tileSays); nothing else. */
  says?: TileSays
  /** Batch SIMPLE-6, H6: a small door of its own under the line ("Add your drone for a limit ›"), never the tile's own tap. */
  add?: { words: string; onOpen: () => void; door?: string }
  /** Batch SIMPLE-7, S2.9: the Sky tile's own chip under the line ("Pink over the ocean to the E · 4:35–5:05", src/core/colorTonightLines.ts), never in the line. */
  chip?: string | null
  /** SIMPLE-8b 1.3: the Sky tile's golden time in Shoot mode ("Golden 4:05p"), a line of its own. */
  golden?: string | null
  /** SIMPLE-8d-2c, 3: the Tide tile's station, short in its head row, whole in its spoken words (src/core/tideWater.ts homeTideStation). */
  station?: { short: string; full: string } | null
}

/*
 * THE RAIN CARD, PUT AWAY BY HAND (SIMPLE-8c, 9). The gold card as before,
 * plus a 44 px × at its right, and a sideways drag: the card follows the finger
 * and, released past SWIPE_AWAY_PX, goes (docs/gestures.md, the home). Up or
 * down is left to the pull. A drag is never also a tap.
 */
function RainCard({ moment, onOpen, onAway }: { moment: Moment; onOpen: () => void; onAway: () => void }) {
  const start = useRef<{ x: number; y: number; id: number; axis: 'undecided' | 'sideways' | 'other' } | null>(null)
  const dragged = useRef(false)
  const [dx, setDx] = useState(0)
  const end = (away: boolean) => {
    start.current = null
    setDx(0)
    if (away) onAway()
  }
  return (
    <div className="hmoment-wrap" data-rain-card>
      <button
        type="button"
        className="hmoment hmoment--away"
        data-moment={moment.kind}
        style={dx === 0 ? undefined : { transform: `translateX(${dx}px)`, opacity: Math.max(0.2, 1 - Math.abs(dx) / (SWIPE_AWAY_PX * 2.5)) }}
        onPointerDown={(e) => {
          dragged.current = false
          start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, axis: 'undecided' }
        }}
        onPointerMove={(e) => {
          const s = start.current
          if (s === null || s.id !== e.pointerId) return
          const mx = e.clientX - s.x
          if (s.axis === 'undecided') s.axis = swipeAxis(mx, e.clientY - s.y)
          if (s.axis !== 'sideways') return
          dragged.current = true
          setDx(mx)
        }}
        onPointerUp={(e) => {
          const s = start.current
          if (s === null || s.id !== e.pointerId) return
          end(s.axis === 'sideways' && Math.abs(e.clientX - s.x) >= SWIPE_AWAY_PX)
        }}
        onPointerCancel={() => end(false)}
        onClick={() => {
          if (dragged.current) {
            dragged.current = false
            return
          }
          onOpen()
        }}
      >
        <MomentIcon kind={moment.kind} />
        <span className="hmoment__words">
          <span className="hmoment__eyebrow">{moment.eyebrow}</span>
          <span className="hmoment__line">{moment.line}</span>
        </span>
      </button>
      <button type="button" className="hmoment__x" aria-label="Hide this rain card" data-rain-away onClick={onAway}>
        ×
      </button>
    </div>
  )
}

function Chev() {
  return (
    <span className="htile__chev" aria-hidden="true">
      ›
    </span>
  )
}

/** Words, with the one-number audit's marks where a word is a value other screens say too (scripts/audit-one-number.mjs). */
function SegText({ seg }: { seg: Seg }) {
  if (seg.trend !== undefined) return <span data-sky-trend={seg.trend}>{seg.text}</span>
  return seg.shared === undefined ? <>{seg.text}</> : <span data-shared={seg.shared.key} {...(seg.shared.value === undefined ? {} : { 'data-value': seg.shared.value })}>{seg.text}</span>
}

/*
 * SIMPLE-8d-2b, 5: the tile's line. A line with a piece's shorter words
 * (the Sky tile's " · WSW" for " · look WSW") is measured: the whole line set
 * in the line's own font against the line's box, and src/core/tileLineFit.ts
 * lineFitsRow says which words go on. Measured again when the tile's width
 * changes; a line with no short form is never measured.
 */
function TileLine({ line }: { line: Seg[] }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [fits, setFits] = useState(true)
  const measured = hasShortForm(line)
  const whole = line.map((x) => x.text).join('')
  useLayoutEffect(() => {
    const el = ref.current
    if (!measured || el === null) return
    let ctx: CanvasRenderingContext2D | null = null
    const check = () => {
      const box = el.clientWidth
      if (!(box > 0)) return setFits(true)
      ctx ??= document.createElement('canvas').getContext('2d')
      if (ctx === null) return setFits(true)
      ctx.font = getComputedStyle(el).font
      setFits(lineFitsRow(ctx.measureText(whole).width, box))
    }
    check()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => ro.disconnect()
  }, [measured, whole])
  const words = fitWords(line, fits)
  const said = line.map((x, i) => ({ ...x, text: words[i] }))
  return (
    <span ref={ref} className={`htile__line${line.some((x) => x.give === true) ? ' htile__line--give' : ''}`} data-line-fit={measured ? (fits ? 'whole' : 'short') : undefined}>
      {said.map((x, i) => (x.give === true ? <span key={i} className="htile__give"><SegText seg={x} /></span> : <SegText key={i} seg={x} />))}
    </span>
  )
}

/** Batch SIMPLE-3, Section 0.5: a value on its way, drawn as a light bar (src/styles/home-tiles.css .hskel). */
function Skel({ wide = false }: { wide?: boolean }) {
  return <span className={`hskel${wide ? ' hskel--wide' : ''}`} aria-hidden="true" />
}

/*
 * Batch SIMPLE-4, Section 1.1: the tile is a box with one button over all of
 * it (the tap that opens the page) and, when there is one, the age or Retry
 * above that: a button cannot hold another button.
 */
function Tile({ kind, label, tag = null, value, noValue = false, line, pic, water, skeleton = false, says = null, add, chip = null, golden = null, station = null, onOpen, wide = false }: TileBody & { kind: TileKind; onOpen: () => void; wide?: boolean }) {
  /* H12: the sky's dots are read out as "3 of 5". */
  const named = skeleton ? `${label}: on its way` : [label, station === null ? null : station.full, tag !== null && /^[●○]{5}$/.test(tag) ? `${tag.split('●').length - 1} of 5` : tag, value?.text ?? (water === undefined && !noValue ? '—' : null), ...(line ?? []).map((x) => x.text), golden, chip].filter((x) => x !== null && x !== '').join(', ')
  return (
    <div className={`htile htile--${kind}${wide ? ' htile--wide' : ''}`} data-tile={kind} data-loading={skeleton ? '' : undefined} data-says={says?.kind} onClick={onOpen}>
      <button type="button" className="htile__open" aria-label={named} />
      <span className="htile__head">
        <span className="htile__label">{label}</span>
        {skeleton || station === null ? null : (
          <span className="htile__station" data-tide-station={station.full}>
            {station.short}
          </span>
        )}
        {tag === null ? null : <span className="htile__tag">{tag}</span>}
        <Chev />
      </span>
      {water !== undefined ? (
        <WaterReadout at={water.at} unit={water.unit} />
      ) : skeleton ? (
        <>
          <span className="htile__value">
            <Skel />
          </span>
          <span className="htile__line">
            <Skel wide />
          </span>
          {add === undefined ? null : <AddDoor add={add} />}
          <span className="htile__pic" />
        </>
      ) : (
        <>
          {noValue ? null : <span className="htile__value">{value === null ? '—' : <SegText seg={value} />}</span>}
          {line === null || line.length === 0 ? null : <TileLine line={line} />}
          {golden === null ? null : (
            <span className="htile__line htile__golden" data-golden-line="">
              {golden}
            </span>
          )}
          {chip === null ? null : (
            <span className="htile__chip" data-pink-ocean="">
              {chip}
            </span>
          )}
          {add === undefined ? null : <AddDoor add={add} />}
          <span className="htile__pic">{pic}</span>
        </>
      )}
    </div>
  )
}

/** Batch SIMPLE-6, H6: the Drone tile's words with no drone in Kit. */
const DRONE_ADD_WORDS = 'Add your drone for a limit ›'
function AddDoor({ add }: { add: NonNullable<TileBody['add']> }) {
  const go = add.onOpen
  return (
    <button type="button" className="htile__add" data-add={add.door ?? 'kit'} onClick={(e) => (e.stopPropagation(), go())}>
      {add.words}
    </button>
  )
}

function WaterReadout({ at, unit }: { at: { lat: number; lon: number }; unit: 'F' | 'C' }) {
  const s = useWaterTemp(at)
  const c = s.status === 'ok' ? s.reading.c : null
  const suit = c === null ? null : wetsuitWords(c)
  return (
    <>
      <span className="htile__value" data-water={s.status}>
        {s.status === 'loading' ? <Skel /> : c === null ? '—' : formatTemperature(c, unit).replace(/°[FC]$/, '°')}
      </span>
      <span className="htile__line">{s.status === 'none' ? 'no water temp here' : suit === null ? (s.status === 'loading' ? <Skel wide /> : null) : `${suit} typical`}</span>
      <span className="htile__pic">{c === null ? null : <Gauge c={c} />}</span>
    </>
  )
}

/** Where the water sits between 40 °F and 80 °F: the reading, drawn, never a trend we do not have. */
function Gauge({ c }: { c: number }) {
  const f = c * 1.8 + 32
  const x = Math.max(4, Math.min(156, ((f - 40) / 40) * 152 + 4))
  return (
    <svg className="hpic hpic--gauge" viewBox="0 0 160 24" preserveAspectRatio="none" aria-hidden="true">
      <line x1="4" x2="156" y1="12" y2="12" className="hpic__track" />
      <circle cx={x} cy="12" r="5" className="hpic__dotwater" />
    </svg>
  )
}

/* ------------------------------------------------------------- weather */

/** The rain's next two hours, 15 minutes a bar (src/core/rainNow.ts rainBars); a dry quarter a stub, an unsaid one nothing. */
function RainBars({ bars }: { bars: readonly { from: number; mm: number | null }[] }) {
  const w = 64 / Math.max(1, bars.length)
  return (
    <svg className="hwtile__rainbars" viewBox="0 0 64 16" preserveAspectRatio="none" aria-hidden="true" data-rain-bars={bars.length}>
      {/* SIMPLE-8, 4.8: wet quarters only; a row of dry stubs read as a stray dashed line (src/core/homeWeather.ts rainBarsDrawn). */}
      {rainBarsDrawn(bars).map((b) => (
        <rect key={b.from} x={b.slot * w + 0.75} y={16 - Math.max(1.5, b.share * 16)} width={Math.max(1, w - 1.5)} height={Math.max(1.5, b.share * 16)} rx="1" className="hwtile__rainbar hwtile__rainbar--wet" />
      ))}
    </svg>
  )
}


function WeatherTile({ shown, says, now, timeZone, units, online = true, savedAt = null, rainCard = false, onOpen }: { shown: Shown<WeatherPart> | null; says: TileSays; now: Date; timeZone: string; units: Units; online?: boolean; savedAt?: number | null; rainCard?: boolean; onOpen: (at: number | null) => void }) {
  const deg = (c: number | null) => formatTemperature(c, units.temperature).replace(/°[FC]$/, '°')
  const w = shown?.data ?? null
  const t = w?.tempC ?? null
  /* The hours from this one on; a kept answer's hours that have passed are not drawn (src/core/homeWeather.ts stripFrom). */
  const slots = stripFrom(w?.strip ?? [], now)
  const rainy = slots.some((s) => s.rainPct !== null || s.rainNow === true)
  const rain = w?.rain ?? null
  /* Batch SIMPLE-5, B5: the one rain line, from the nowcast (src/core/homeRainLine.ts); text only here, the tap is wired by the Weather map's agent through data-weather-map. */
  /* Addendum A4: offline, a saved nowcast is said only inside its window (an hour past the saved time, src/core/offlineForecast.ts nowcastValid); after that the radar needs a connection. */
  const nowcastOk = rain != null && nowcastValid(savedAt, now, online)
  const rainLineNow = says === null && shown !== null && nowcastOk ? rainLineOnTile(rainLine(rain, w?.rainHours, now, timeZone), rainCard) : null
  const rainSays: { kind: string; text: string } | null = rainLineNow ?? (says === null && shown !== null && !online && rain != null && !nowcastOk ? { kind: 'needs-connection', text: 'Radar needs a connection' } : null)
  const showRain = rain != null && nowcastOk && rain.strip && rain.line !== null && says === null
  /* Addendum 6, G5: fog on the alert strip is said there once; the tile says the sky. */
  const words = (w?.fog?.strip != null ? null : w?.fog?.line) ?? w?.cond ?? '—'
  /* Section 2.5: the strip starts at Now each time the home is drawn; a scroll to its end drops the edge's fade and ›. */
  const scroller = useRef<HTMLDivElement | null>(null)
  const [atEnd, setAtEnd] = useState(false)
  const firstHour = slots.find((s) => s.kind === 'hour')?.at ?? null
  /*
   * SIMPLE-4 (SIMPLE-3 leftover): the strip never shows 0 hours. Until the
   * forecast answers it holds light bars where the hours will be; a forecast
   * that answered with no hours says so in words (src/core/homeWeather.ts stripState).
   */
  const state = stripState(shown === null, slots.length)
  const label = (ms: number) => formatClock(new Date(ms), timeZone).replace(/:00 /, ' ')
  /* Opening the page puts the strip back at Now under it, so Back finds it at Now (a home drawn again starts there anyway). */
  const open = (at: number | null) => {
    onOpen(at)
    if (scroller.current !== null) scroller.current.scrollLeft = 0
    setAtEnd(false)
  }
  return (
    <div className="hwtile" data-tile="weather" data-loading={shown === null ? '' : undefined} onClick={() => open(null)}>
      <button type="button" className="hwtile__main" onClick={(e) => (e.stopPropagation(), open(null))} aria-label={`Weather: ${t === null ? (shown === null ? 'on its way' : 'no temperature') : deg(t)}${t === null || w?.tempSrc == null ? '' : ` (${w.tempSrc})`}${w?.cond == null ? '' : `, ${words}`}`}>
        <span className="htile__label">Weather</span>
        <span className="hwtile__temp num" data-shared="temp" data-value={t === null ? '' : deg(t)}>
          {shown === null ? <Skel /> : t === null ? '—' : deg(t)}
        </span>
        {/* SIMPLE-8, 4.9: the high and low under the number, smaller and dimmer, so they never read as another hour; neither known, no line (never "H — · L —"). */}
        {shown === null || (w?.hiC == null && w?.loC == null) ? null : (
          <span className="hwtile__hl num" data-hl>
            {`H ${deg(w?.hiC ?? null)} · L ${deg(w?.loC ?? null)}`}
          </span>
        )}
        {/* SIMPLE-8, 4.1: where the number came from, quietly: the station and its report's time, or "forecast". */}
        {shown === null || t === null || w?.tempSrc == null ? null : (
          <span className="hwtile__src" data-temp-src={w.tempSrc}>
            {w.tempSrc}
          </span>
        )}
      </button>
      <div className="hwtile__strip" data-end={atEnd ? '' : undefined}>
        <div
          ref={scroller}
          className="hwtile__hours"
          role="group"
          aria-label="The next 48 hours: scroll sideways, tap an hour to open the Weather page at it"
          data-hour-strip=""
          data-strip-slots={slots.length}
          data-strip-state={state}
          data-rain-row={rainy ? '' : undefined}
          onScroll={(e) => {
            const el = e.currentTarget
            setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 2)
          }}
        >
          {state === 'loading'
            ? Array.from({ length: STRIP_WAIT_SLOTS }, (_, k) => (
                <span key={k} className="hwtile__h hwtile__h--wait" data-slot="wait" aria-hidden="true">
                  <Skel />
                </span>
              ))
            : null}
          {state === 'none' ? <span className="hwtile__none">The hours didn't load</span> : null}
          {slots.map((s) => {
            const first = s.kind === 'hour' && s.at === firstHour && s.at === Math.floor(now.getTime() / HOUR) * HOUR
            const top = slotLabel(s, first, timeZone)
            const named = s.kind === 'sun' ? `${s.sun === 'sunrise' ? 'Sunrise' : 'Sunset'} ${label(s.at)}` : `${first ? 'Now' : s.dayBreak ? `${top} ${label(s.at)}` : label(s.at)}, ${deg(s.tC)}${s.rainNow === true ? ', raining' : s.rainPct === null ? '' : `, rain ${s.rainPct}%`}`
            return (
              <button
                key={`${s.kind}${s.at}`}
                type="button"
                className={`hwtile__h${s.kind === 'sun' ? ' hwtile__h--sun' : ''}${s.dayBreak ? ' hwtile__h--day' : ''}`}
                data-at={s.at}
                data-slot={s.kind}
                aria-label={named}
                onClick={(e) => {
                  e.stopPropagation()
                  open(s.kind === 'hour' && first ? null : Math.floor(s.at / HOUR) * HOUR)
                }}
              >
                <span className="hwtile__at">{top}</span>
                {s.kind === 'sun' ? <SunSlotIcon rising={s.sun === 'sunrise'} /> : s.icon === null ? <span className="hwtile__icon">—</span> : <SkyIconSvg icon={s.icon} className="hwtile__icon" />}
                {rainy ? <span className="hwtile__rain num">{/* SIMPLE-8, 4.8: the strip already holds only what to show (src/core/homeWeather.ts weatherStrip: 20% or more, or any chance in an hour the nowcast says rains). */ rainCellWords(s.kind === 'hour' ? { pct: s.rainPct, rainingNow: s.rainNow } : { pct: null })}</span> : null}
                <span className="hwtile__t num">{s.kind === 'sun' ? (s.sun === 'sunrise' ? 'rise' : 'set') : deg(s.tC)}</span>
              </button>
            )
          })}
        </div>
        <span className="hwtile__more" aria-hidden="true" data-more-hint>
          ›
        </span>
      </div>
      <span className="hwtile__line">
        {says?.kind === 'missing' ? (
          `Didn't load · ${says.reason}`
        ) : shown === null ? (
          <Skel wide />
        ) : (
          /* SIMPLE-8, 4.9: line 2 is ONE short condition; the high and low sit under the number. */
          words
        )}
      </span>
      {/* POLISH-3 1: the rain line is part of the tile, which opens the Weather page; no "map ›" (the big Map button is the home's one way to the map). */}
      {rainSays === null ? null : (
        <span className="hwtile__rainnow" data-rain-line={rainSays.kind} data-rain-strip={showRain ? '' : undefined}>
          {showRain && rain !== null ? <RainBars bars={rain.bars} /> : null}
          <span className="hwtile__rainline">{rainSays.text}</span>
        </span>
      )}
    </div>
  )
}
