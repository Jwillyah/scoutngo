import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { getMoonIllumination, getMoonPosition, getPosition, getTimes } from 'suncalc'
import { moonTimesOnLocalDay } from '../core/moonTimes.ts'
import type { LatLon } from '../core/geo.ts'
import { fogWords } from '../core/fogRisk.ts'
import { skyCondition } from '../core/skyWord.ts'
import { FORECAST_SAID } from '../core/weatherSkyNow.ts'
import { rainCellWords, rainChanceShown, restOfDayChance } from '../core/homeWeather.ts'
import { rainChanceAt, rainHourHere } from '../lib/rainChanceHere.ts'
import { skyNowHere } from '../lib/skyNowHere.ts'
import { tempNowHere } from '../lib/tempNowHere.ts'
import { todayShown } from '../core/tempNow.ts'
import { feelsLike } from '../core/feelsLike.ts'
import { uvTileLine } from '../core/uvNws.ts'
import { useUvNws, uvTodayHere } from '../lib/uvHere.ts'
import { localDate } from '../core/modelSkill.ts'
import { formatClock, formatShortHour } from '../core/timezone.ts'
import { pressureTrend, pressureWords, rainTileLine } from '../core/weatherTiles.ts'
import { dayAgreement, dayIcon, forecastsWord } from '../core/weatherWords.ts'
import { SKY_GLASS_STATES, skyGlassScene } from '../core/skyGlass.ts'
import { readForcedGlass } from '../lib/liveSkySetting.ts'
import { blowsToward, compassTicks, GAUGE_SWEEP_DEG, conditionWords, dayPrecipMm, feelsWhy, fullMoonWords, gaugeAngle, onRing, nwsGustWords, pastRainMm, PAST_RAIN_HOURS, precipWords, rainTileBig, summarySentences, sunArc, trendArrow, visibilityWords, weekBar, windTrend, GLASS_TILE_OPENS, type GlassTile } from '../core/weatherGlass.ts'
import { stepDots, stepWord, type SkyStep } from '../core/skyStep.ts'
import { useBlend } from '../lib/blendData.ts'
import { blendWords } from '../core/freshLine.ts'
import { useNowcast } from '../lib/stormData.ts'
import { useMarineAlerts } from '../lib/coastData.ts'
import { alertList, offshoreLines } from '../core/beachAlerts.ts'
import { alertTimeWords } from '../core/alertStrip.ts'
import { fetchBriefWindKept, fetchWeatherExtras, hourlyAt, type BriefWindKept, type Hourly } from '../lib/tideSheetData.ts'
import { forecastSays, type ForecastLoad } from '../core/offlineForecast.ts'
import { useRefreshGeneration } from '../lib/freshness.ts'
import { formatTemperature, windIn, windUnitLabel, type Units } from '../lib/units.ts'
import { useStationObs } from '../lib/useStationObs.ts'
import { useFogRain } from '../lib/useFogRain.ts'
import { windAt } from '../lib/windNow.ts'
import { compass } from '../lib/tideWords.ts'
import { PageShell } from './PageShell.tsx'
import { RadarStrip } from './RadarStrip.tsx'
import { SkyIconFilled } from './SkyIconFilled.tsx'
import { LineIcon, type LineIconId } from './LineIcons.tsx'
import { MoonGlyph } from './MoonGlyph.tsx'
import { SkyGlass } from './SkyGlass.tsx'
import { WEATHER_HERO_SPOT } from '../config/flags.ts'
import { DaysPage, ModelsPage } from './WeatherPages.tsx'
import '../styles/weather-glass.css'
import { SunSlotIcon } from './SunSlotIcon.tsx'

/*
 * THE WEATHER PAGE, "SKY GLASS" (Batch SIMPLE-7, Section 1, W1; mockup
 * docs/mockups/simple7/wx_A.png). The Weather page AND the Just weather home:
 * one component (`layout` 'page' or 'home'), from the one weather store. Top
 * to bottom:
 *
 *   hero      the spot (a tap: the spot picker), the temperature, the sky in
 *             words (honest about rain that just fell), high and low
 *   summary   plain sentences built in code (src/core/weatherGlass.ts), then
 *             48 hours that scroll sideways, the sunset and sunrise in place
 *   7 days    each day's range on the week's scale, the dot for now on today
 *   radar     the strip round the spot; a tap: the Weather map on Radar
 *   tiles     Wind · Feels like · Sunset · Rain · UV · Humidity · Visibility
 *             · Moon, each a tap to its own page, never the planner
 *   foot      "No ads. No account. Your spots stay on your phone." and
 *             "How we got this ›"
 *
 * Behind it, the drawn sky (src/core/skyGlass.ts, src/components/SkyGlass.tsx).
 * The old page stays behind src/config/flags.ts WEATHER_GLASS; with it on it
 * is still what Feels like, UV, Humidity and Visibility open (its hour chart).
 */
export type GlassTarget = 'wind' | 'sky' | 'sky-night'

export interface WeatherGlassProps {
  venue: LatLon
  placeName: string
  timeZone: string
  units: Units
  now: Date
  layout: 'page' | 'home'
  /** SIMPLE-8 item 3: an hour (ms, the hour's start) to highlight in the 48-hour strip, from an hour of the home's strip; the header stays at now. */
  at?: number | null
  onBack: () => void
  onMap?: () => void
  onRadar: (scanAt: Date | null) => void
  /** A tile's own page (the Wind map, the Sky page, the Sky page on Night). */
  onTile?: (t: GlassTarget) => void
  /** The spot's name: the spot picker. */
  onSpot?: () => void
  /** The home's alert strip (home layout). */
  alerts?: ReactNode
  /** The sky call's step and the sunrise or sunset it is for (ms), when the caller has it (the home does); said only on that event's tile. */
  skyCall?: { step: SkyStep; at: number } | null
  /** The old page's hour chart, for Feels like, UV, Humidity and Visibility. */
  details: (onBack: () => void) => ReactNode
}

const NOT_SAID = 'the forecast did not say'

export function WeatherGlass({ venue, placeName, timeZone, units, now, layout, at: openAt = null, onBack, onMap, onRadar, onTile, onSpot, alerts = null, skyCall = null, details }: WeatherGlassProps) {
  const { state, reason } = useBlend(venue, timeZone, true)
  const nowcast = useNowcast(venue, true)
  /* SIMPLE-8d-2i, 1: the marine zones' alerts, the home's own question (kept 30 min, src/lib/coastData.ts), read through the one list. */
  const marine = useMarineAlerts(venue)
  const listed = alertList(nowcast?.alerts ?? [], (marine ?? []).map((a) => ({ ...a, onset: a.onset ?? null, url: a.url ?? null })))
  const obs = useStationObs(venue)
  /* SIMPLE-8b, 1.8: the NWS UV forecast for the spot's ZIP (US only; src/lib/uvHere.ts). */
  const uvNws = useUvNws(venue)
  const [wx, setWx] = useState<Hourly | null>(null)
  const [extra, setExtra] = useState<Hourly | null>(null)
  const [view, setView] = useState<'main' | 'days' | 'models' | 'details'>('main')
  /*
   * SIMPLE-8 item 3: the hour picked in the strip. It is highlighted there and
   * its values said there; the header, H/L and the tiles stay at now (8 Dec
   * 7:59: the header at 10 AM over tiles at now read as a contradiction).
   */
  const [picked, setPicked] = useState<number | null>(openAt)
  const hoursRef = useRef<HTMLOListElement | null>(null)
  const fr = useFogRain(venue, now, timeZone, { radar: nowcast?.radar ?? null })
  /* SIMPLE-8c, P0 (c): asking, failed, or an answer and how old (src/core/offlineForecast.ts forecastSays). */
  const [load, setLoad] = useState<ForecastLoad>({ state: 'asking' })
  /* The one Retry and pull to refresh (src/lib/freshness.ts requestRefresh) ask again here too: a failed page is not failed for ever. */
  const generation = useRefreshGeneration()
  /* A new spot starts asking again: the last spot's forecast is not this one's (set while drawing, before the asking below). */
  const spotKey = `${venue.lat},${venue.lon}`
  const [askedFor, setAskedFor] = useState(spotKey)
  if (askedFor !== spotKey) {
    setAskedFor(spotKey)
    setWx(null)
    setExtra(null)
    setLoad({ state: 'asking' })
  }
  useEffect(() => {
    let live = true
    const take = (k: BriefWindKept) => {
      if (!live) return
      if (k.hourly !== null && k.fetchedAt !== null) {
        setWx(k.hourly)
        setLoad({ state: 'ok', fetchedAt: k.fetchedAt, stale: k.stale && !k.refreshing })
      } else setLoad((was) => (was.state === 'ok' ? was : { state: 'failed' }))
      /* A kept answer given at once while a new one is out: how that ended (new, or the kept one with its age). */
      if (k.refreshing) void fetchBriefWindKept(venue, { wait: true }).then(take, () => undefined)
    }
    void fetchBriefWindKept(venue).then(take, () => live && setLoad((was) => (was.state === 'ok' ? was : { state: 'failed' })))
    void fetchWeatherExtras(venue).then((x) => live && x !== null && setExtra(x), () => undefined)
    return () => {
      live = false
    }
  }, [venue.lat, venue.lon, generation]) // eslint-disable-line react-hooks/exhaustive-deps
  /* An hour opened from the home's strip: the strip scrolls sideways to show it (the page itself does not move). */
  useEffect(() => {
    if (openAt === null || view !== 'main') return
    const ol = hoursRef.current
    const li = ol?.querySelector<HTMLElement>('[data-weather-at]') ?? null
    if (ol === null || li === null) return
    ol.scrollLeft += li.getBoundingClientRect().left - ol.getBoundingClientRect().left - li.getBoundingClientRect().width
  }, [openAt, view])

  const deg = (c: number | null) => formatTemperature(c, units.temperature).replace(/°[FC]$/, '°')
  const degDiff = (c: number) => `${Math.round(units.temperature === 'F' ? (c * 9) / 5 : c)}°`
  const clock = (d: Date) => formatClock(d, timeZone)
  const hourWord = (d: Date) => formatClock(d, timeZone).replace(/:00 /, ' ')
  /* "noon" for 12 PM, as Apple and the NWS say it. */
  const uvHour = (d: Date) => (hourWord(d) === '12 PM' ? 'noon' : hourWord(d))
  const speedNum = (mps: number | null) => (mps === null ? null : Math.round(windIn(mps, units.wind) ?? 0))
  const speed = (mps: number) => `${speedNum(mps)} ${windUnitLabel(units.wind)}`
  const at = (s: Hourly | null, name: string, t: Date) => (s === null ? null : hourlyAt(s, name, t))
  const sunUp = (t: Date) => getPosition(t, venue.lat, venue.lon).altitude > -0.8
  const imperial = units.distance === 'ft'

  /* ------------------------------------------------ now */
  const today = localDate(now, timeZone)
  /* SIMPLE-8, 4.1: now's temperature and today's high and low, the home tile's (src/lib/tempNowHere.ts): the nearest airport's report under an hour old, else the forecast, said as such; the high and low with the day's reports in them. */
  const fsays = forecastSays(load, now, timeZone)
  const tn = tempNowHere(wx, obs, now, timeZone)
  const temp = tn.now.tempC
  /* An hour of the forecast's sky (src/core/skyWord.ts). */
  const skyAt = (t: Date) => skyCondition({ code: at(wx, 'weather_code', t), layers: { low: at(wx, 'cloud_cover_low', t), mid: at(wx, 'cloud_cover_mid', t), high: at(wx, 'cloud_cover_high', t) }, day: sunUp(t), station: null })
  /* SIMPLE-8 item 3: now's ONE sky word, from the observation chain (src/core/weatherSkyNow.ts: a report under 45 min, else the satellite's frame, else the forecast, said as such). The header, the strip's Now and the sky behind are all this. */
  const cond = skyNowHere(venue, wx, obs, now)
  const wind = windAt(wx, now, obs)
  const hum = at(extra, 'relative_humidity_2m', now)
  const dew = at(extra, 'dew_point_2m', now)
  /* SIMPLE-8b, 1.7: feels like by the NWS's rules from the temperature, wind and humidity this page shows (src/core/feelsLike.ts), not Open-Meteo's apparent temperature. */
  const feels = feelsLike(temp, wind?.mps ?? null, hum)?.c ?? null
  /* SIMPLE-8b, 1.7 + 1.8: the NWS's UV for the ZIP, else Open-Meteo's cloud-adjusted estimate; now, the day's peak and its hour. */
  const uvDay = uvTodayHere(uvNws, extra, venue, now, timeZone)
  const uv = uvDay?.now ?? null
  const code = at(wx, 'weather_code', now)
  const rainState = fr.rain?.state ?? null
  const rainingNow = rainState === 'raining'
  const precipSeries = useMemo(() => (wx === null ? [] : wx.times.map((t, i) => ({ at: t, mm: wx.values.precipitation?.[i] ?? null }))), [wx])
  /*
   * SIMPLE-8, 3.1: the brief's hours start at midnight GMT, so in the evening
   * the last 6 h reached back before them and the Rain tile said "— · the
   * forecast did not say" for a dry day. The page's own question has
   * yesterday in it (past_days=1): its hours first, the brief's where it has
   * none.
   */
  const rainSeries = useMemo(() => {
    const own = extra === null ? [] : extra.times.map((t, i) => ({ at: t, mm: extra.values.precipitation?.[i] ?? null })).filter((x) => x.mm !== null)
    const have = new Set(own.map((x) => x.at))
    return [...own, ...precipSeries.filter((x) => !have.has(x.at))].sort((a, b) => a.at - b.at)
  }, [extra, precipSeries])
  const past3 = pastRainMm(precipSeries, now, PAST_RAIN_HOURS)
  const past6 = pastRainMm(rainSeries, now, 6)
  const fogNow = fr.fog?.now ?? null
  const fogSaid = fogWords(fogNow)
  const fogSeen = fogSaid !== null && fogSaid !== 'Fog possible'

  /* ------------------------------------------------ the sky behind */
  const minute = Math.floor(now.getTime() / 60_000)
  /* SIMPLE-8d-2c, 5.1: the Home this page is the body of, where its sky is drawn (below). */
  const homeRef = useRef<HTMLDivElement | null>(null)
  const [homeEl, setHomeEl] = useState<Element | null>(null)
  useLayoutEffect(() => {
    if (layout === 'home') setHomeEl(homeRef.current?.closest('.home') ?? null)
  }, [layout])
  const scene = useMemo(() => {
    const forced = readForcedGlass()
    if (forced !== null && forced in SKY_GLASS_STATES) return skyGlassScene(SKY_GLASS_STATES[forced as keyof typeof SKY_GLASS_STATES])
    const t = new Date(Math.floor(now.getTime() / 60_000) * 60_000)
    const sun = getPosition(t, venue.lat, venue.lon)
    const m = getMoonPosition(t, venue.lat, venue.lon)
    const ill = getMoonIllumination(t)
    const cover = wx === null ? null : Math.max(at(wx, 'cloud_cover_low', now) ?? 0, at(wx, 'cloud_cover_mid', now) ?? 0, at(wx, 'cloud_cover_high', now) ?? 0)
    /* The sky word wins over the layers (as the live sky's): "Overcast" is a deck, "Clear" is clear. */
    const word = cond?.word.toLowerCase() ?? null
    const pct = cover === null ? null : word === 'overcast' ? 100 : word === 'clear' ? Math.min(cover, 5) : cover
    return skyGlassScene({
      sun: { alt: sun.altitude, az: sun.azimuth },
      moon: { alt: m.altitude, az: m.azimuth, fraction: ill.fraction },
      code,
      cover: pct,
      fallingNow: rainState === 'raining' ? true : rainState === 'dry' ? false : null,
      fogSeen,
      wind: wind === null ? null : { fromDeg: wind.fromDeg, mps: wind.mps },
    })
  }, [minute, venue.lat, venue.lon, wx, code, cond?.word, rainState, fogSeen, wind?.fromDeg, wind?.mps]) // eslint-disable-line react-hooks/exhaustive-deps

  /* ------------------------------------------------ the summary and the 48 hours */
  const hour0 = Math.floor(now.getTime() / 3_600_000) * 3_600_000
  /* SIMPLE-8b, 1.12: the rain chance by the hour is the home strip's series, read the home's way (src/lib/rainChanceHere.ts), not the blend's. */
  const rainAt = (t: number): number | null => rainChanceAt(wx, t, now)
  /* SIMPLE-8b: the nowcast's quarter hours, so an hour it says rains shows rain here as on the home's strip. */
  const nowcastBars = fr.rain === null ? null : fr.rain.bars.map((b) => ({ from: b.from.getTime(), mm: b.mm }))
  const days = state === null ? [] : state.days.filter((d) => d.date >= today)
  const sentences = summarySentences({
    now,
    hours: Array.from({ length: 14 }, (_, i) => {
      const t = hour0 + i * 3_600_000
      return { at: new Date(t), rain: rainAt(t), gustMps: at(wx, 'wind_gusts_10m', new Date(t + 1_800_000)) }
    }),
    rainLine: fr.rainLine,
    todayHiC: days[0]?.hi ?? null,
    tomorrowHiC: days[1]?.hi ?? null,
    clock: hourWord,
    speed,
    deg: (c) => deg(c),
    nwsGust: nwsGustWords(listed.beach),
  })
  const sun48 = [0, 1, 2]
    .flatMap((k) => {
      const tt = getTimes(new Date(now.getTime() + k * 86_400_000), venue.lat, venue.lon)
      return [
        { at: tt.sunrise as Date, word: 'rise' },
        { at: tt.sunset as Date, word: 'set' },
      ]
    })
    .filter((s) => s.at instanceof Date && !Number.isNaN(s.at.getTime()) && s.at.getTime() > now.getTime() && s.at.getTime() < hour0 + 48 * 3_600_000)
  const strip: ({ kind: 'hour'; at: number } | { kind: 'sun'; at: number; word: string })[] = [
    ...Array.from({ length: 48 }, (_, i) => ({ kind: 'hour' as const, at: hour0 + i * 3_600_000 })),
    ...sun48.map((s) => ({ kind: 'sun' as const, at: s.at.getTime(), word: s.word })),
  ].sort((a, b) => a.at - b.at)

  /* ------------------------------------------------ the week */
  /* SIMPLE-8, 4.1: today's row has the day's reports in it (the night's observed low), as the header's H/L. */
  /* SIMPLE-8d-1d 4: today's row, the header's H/L and the 7 days page are one pair (src/core/tempNow.ts todayShown). */
  const rowOf = (d: (typeof days)[number]) => (d.date === today ? todayShown(d.lo, d.hi, tn) : { lo: d.lo, hi: d.hi })
  const todayHL = rowOf(days[0]?.date === today ? days[0] : { date: today, lo: null, hi: null } as (typeof days)[number])
  const daysState = useMemo(() => (state === null ? null : { ...state, days: state.days.map((d) => (d.date === today ? { ...d, ...todayShown(d.lo, d.hi, tn) } : d)) }), [state, today, tn.hiC, tn.loC]) // eslint-disable-line react-hooks/exhaustive-deps
  const weekLo = Math.min(...days.map((d) => rowOf(d).lo).filter((v): v is number => v !== null))
  const weekHi = Math.max(...days.map((d) => rowOf(d).hi).filter((v): v is number => v !== null))

  /* ------------------------------------------------ the tiles */
  const toward = wind?.fromDeg == null ? null : blowsToward(wind.fromDeg)
  const windLater = Array.from({ length: 6 }, (_, i) => {
    const t = new Date(hour0 + (i + 1) * 3_600_000)
    const w = windAt(wx, t, obs, now)
    return { at: t, mps: w === null ? null : w.mps }
  })
  const trend = windTrend(wind?.mps ?? null, windLater, speed, hourWord)

  const sunTimes = getTimes(now, venue.lat, venue.lon)
  const nextSun = [0, 1]
    .flatMap((k) => {
      const tt = getTimes(new Date(now.getTime() + k * 86_400_000), venue.lat, venue.lon)
      return [
        { at: tt.sunrise as Date, word: 'Sunrise' },
        { at: tt.sunset as Date, word: 'Sunset' },
      ]
    })
    .filter((s) => s.at instanceof Date && !Number.isNaN(s.at.getTime()) && s.at.getTime() > now.getTime())
    .sort((a, b) => a.at.getTime() - b.at.getTime())[0]
  /* The call's dots only on the event they are for (within 30 min of the tile's sunrise or sunset). */
  const skyStep = skyCall !== null && nextSun !== undefined && Math.abs(skyCall.at - nextSun.at.getTime()) <= 30 * 60_000 ? skyCall.step : null
  const arc = sunArc(now, sunTimes.sunrise as Date, sunTimes.sunset as Date)

  const next6 = wx === null ? [] : Array.from({ length: 7 }, (_, i) => hour0 + i * 3_600_000).map((t) => ({ at: new Date(t), chance: rainAt(t) }))
  /* Today's row says the most the same hours say for the rest of today. */
  const todayChance = restOfDayChance(Array.from({ length: 24 }, (_, i) => hour0 + i * 3_600_000).map((t) => ({ at: t, chance: rainAt(t) })), hour0, today, timeZone)
  /* SIMPLE-8, 3.1: a known zero is "Dry"; nothing known, no tile (src/core/weatherGlass.ts rainTileBig). */
  const rainBig = rainTileBig(past6, imperial)
  /* SIMPLE-8, 4.3: Precipitation, today's and tomorrow's totals from the hours; Pressure, the gauge and its trend. */
  const tomorrow = new Date(Date.parse(`${today}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
  const precipToday = precipWords(dayPrecipMm(rainSeries, today, timeZone), imperial)
  const precipTomorrow = precipWords(dayPrecipMm(rainSeries, tomorrow, timeZone), imperial)
  const hpa = at(extra, 'pressure_msl', now)
  const pTrend = pressureTrend(hpa, at(extra, 'pressure_msl', new Date(now.getTime() - 3 * 3_600_000)))
  const needle = gaugeAngle(hpa)
  const visM = at(wx, 'visibility', now)
  const visMi = obs?.visMi ?? (visM === null ? null : visM / 1609.344)
  const visBig = visMi === null ? '—' : imperial ? `${visMi >= 10 ? Math.round(visMi) : Math.round(visMi * 10) / 10} mi` : `${Math.round(visMi * 1.609344)} km`
  const moonIll = getMoonIllumination(now)
  /* The venue's own civil days (src/core/moonTimes.ts), today's and tomorrow's; suncalc's own moon times run on a UTC day. */
  const moonDays = [moonTimesOnLocalDay(now, venue.lat, venue.lon, timeZone), moonTimesOnLocalDay(new Date(now.getTime() + 86_400_000), venue.lat, venue.lon, timeZone)]
  const moonNext = moonDays
    .flatMap((d) => [
      { at: d.rise, word: 'rises' },
      { at: d.set, word: 'sets' },
    ])
    .filter((m): m is { at: Date; word: string } => m.at instanceof Date && m.at.getTime() > now.getTime())
    .sort((a, b) => a.at.getTime() - b.at.getTime())[0]

  const go = (k: GlassTile) => {
    const to = GLASS_TILE_OPENS[k]
    if (to === 'details') setView('details')
    else if (to === 'radar') onRadar(nowcast?.radar?.scanAt ?? null)
    else onTile?.(to)
  }
  /* SIMPLE-8, 4.3: each tile's header carries an icon from the one line-icon set (src/components/LineIcons.tsx), as the Surf tiles. */
  type Tile = { k: GlassTile; icon: LineIconId; label: string; big: ReactNode; line: ReactNode; art?: ReactNode; wide?: boolean }
  /*
   * SIMPLE-8, 4.3 (Apple's Wind tile): across both columns, the wind, gusts
   * and direction as rows, the full compass ring with its ticks beside them.
   * 3.1: the ring's middle is the speed's alone; the arrow's head and tail
   * stop at the hub (8 Dec: the "5" sat on the tail line).
   */
  const compassArt = <WindCompass toward={toward} speed={wind === null ? '—' : String(speedNum(wind.mps))} unit={windUnitLabel(units.wind)} />
  const unit = windUnitLabel(units.wind)
  const windRows = (
    <span className="wglass__rows">
      <span className="wglass__row">
        <span>Wind</span>
        <b className="num">{wind === null ? '—' : `${speedNum(wind.mps)} ${unit}`}</b>
      </span>
      <span className="wglass__row">
        <span>Gusts</span>
        <b className="num">{wind === null || wind.gustMps === null ? '—' : `${speedNum(wind.gustMps)} ${unit}`}</b>
      </span>
      <span className="wglass__row">
        <span>Direction</span>
        <b className="num">{wind === null ? '—' : wind.fromDeg === null ? 'Calm' : `${Math.round(wind.fromDeg)}° ${compass(wind.fromDeg)}`}</b>
      </span>
    </span>
  )
  const arrow = trendArrow(pTrend)
  const gaugeArt = <PressureGauge needle={needle} arrow={arrow} trend={pTrend} value={hpa === null || imperial ? pressureWords(hpa, imperial) : String(Math.round(hpa))} unit={hpa === null ? '' : imperial ? 'inHg' : 'hectopascals'} />
  const tiles: Tile[] = [
    { k: 'wind', icon: 'wind', label: 'Wind', big: null, wide: true, art: (
      <span className="wglass__windbody">
        {windRows}
        {compassArt}
      </span>
    ), line: trend },
    { k: 'feels', icon: 'thermo', label: 'Feels like', big: deg(feels), line: feelsWhy(temp, feels, wind?.mps ?? null, hum, degDiff) ?? NOT_SAID },
    {
      k: 'sunset',
      icon: 'sunset',
      label: nextSun?.word ?? 'Sun',
      big: nextSun === undefined ? '—' : clock(nextSun.at),
      art: (
        <svg className="wglass__arc" viewBox="0 0 100 34" aria-hidden="true">
          <path d="M4 32 Q50 -8 96 32" className="wglass__arcline" />
          {arc === null ? null : <circle cx={4 + arc * 92} cy={32 - 4 * 20 * arc * (1 - arc) * 1.0} r="3.5" className="wglass__sun" />}
        </svg>
      ),
      line: skyStep === null ? null : (
        <>
          Color: <b>{stepWord(skyStep)}</b> <span className="wglass__dots" aria-label={`${skyStep} of 5`}>{stepDots(skyStep)}</span>
        </>
      )
    },
    /* SIMPLE-8, 3.1: not drawn with nothing known; a known zero is "Dry · last 6 h". */
    ...(rainBig === null ? [] : [{ k: 'rain' as const, icon: 'drop' as const, label: 'Rain', big: rainBig, line: <>last 6 h<br />Next: {wx === null ? NOT_SAID : rainTileLine(next6, now, hourWord)}</> }]),
    /* SIMPLE-8, 4.3: '<0.05" today · 0.2" expected tomorrow'; not drawn with today not known. */
    ...(precipToday === null ? [] : [{ k: 'precip' as const, icon: 'drop' as const, label: 'Precipitation', big: precipToday, line: <>today{precipTomorrow === null ? '' : <><br />{precipTomorrow} expected tomorrow</>}</> }]),
    {
      k: 'uv',
      icon: 'sun',
      label: 'UV',
      big: uv === null ? '—' : String(uv),
      line: uvDay === null ? NOT_SAID : uvTileLine(uvDay, uvHour),
      art: uv === null ? null : (
        <span className="wglass__uvbar" aria-hidden="true">
          <i style={{ left: `${Math.min(100, (uv / 11) * 100).toFixed(1)}%` }} />
        </span>
      )
    },
    { k: 'humidity', icon: 'drops', label: 'Humidity', big: hum === null ? '—' : `${Math.round(hum)}%`, line: dew === null ? `Dew point: ${NOT_SAID}` : `Dew point ${deg(dew)}.` },
    { k: 'pressure', icon: 'gauge', label: 'Pressure', big: null, art: gaugeArt, line: pTrend === null ? (hpa === null ? NOT_SAID : null) : `${pTrend[0].toUpperCase()}${pTrend.slice(1)} over 3 h` },
    { k: 'visibility', icon: 'eye', label: 'Visibility', big: visBig, line: visibilityWords(visMi) ?? NOT_SAID },
    {
      k: 'moon',
      icon: 'moon',
      label: 'Moon',
      big: null,
      art: <MoonGlyph phase={moonIll.phase} size={44} strong />,
      line: (
        <>
          {Math.round(moonIll.fraction * 100)}%{moonNext === undefined ? '' : ` · ${moonNext.word} ${clock(moonNext.at)}`}
          <br />
          {fullMoonWords(moonIll.phase)}
        </>
      )
    },
  ]

  const how = (
    <>
      <p>The temperature: {tn.now.from === 'station' ? `${tn.source}: the nearest airport's report, under an hour old.` : tn.now.from === 'forecast' ? "Open-Meteo's forecast for this spot, and it says so (no airport report under an hour old)." : 'nothing said it.'} High and low: {tn.observed ? "that station's reports since midnight with the forecast's hours still to come." : "Open-Meteo's forecast for today."} The home's own numbers.</p>
      <p>The sky word: {cond === null ? 'nothing said it.' : cond.from === 'station' ? `${cond.source}: the nearest airport's report, under 45 minutes old.` : cond.from === 'satellite' ? "the satellite's latest frame over the spot (no airport report under 45 minutes old)." : 'the forecast, and it says so (no airport report or satellite frame under 45 minutes old).'}</p>
      <p>The summary is built from those numbers: the rain chance by the hour, the strongest gust in the next 12 hours, tomorrow's high against today's.</p>
      <p>Rain in the last hours: the forecast's own hourly amounts, added up. "Rain ended" only after a tenth of an inch or more in the last 3 hours.</p>
      <p>Precipitation: the forecast's hourly amounts for today and tomorrow, each added up over the whole day. Pressure: Open-Meteo's sea-level pressure, its arrow now against three hours ago.</p>
      <p>The 7 days: {state === null ? 'the forecast models, once they answer.' : `${state.models.length} forecast models, each corrected for how it has done here and blended by it.`}</p>
      <p>The sky behind the page is drawn from the sun's height and side, the cloud cover, rain falling now, and fog only when a nearby station saw it.</p>
      <p>Sun and moon times: worked out on this phone.</p>
    </>
  )

  /* The foot's "Forecasts agree / disagree today ›" (Addendum 5, F5): the models, one tap deeper. */
  const forecasts = state === null ? null : forecastsWord(dayAgreement(state.hours.filter((h) => localDate(h.at, timeZone) === today)))
  if (view === 'details') return <>{details(() => setView('main'))}</>

  /* SIMPLE-8 item 3: the picked hour's values, said in the strip's card, never in the header. */
  const pickedLine = (() => {
    if (picked === null || picked <= now.getTime() || picked >= hour0 + 48 * 3_600_000) return null
    const t = new Date(picked + 1_800_000)
    const w = windAt(wx, t, obs, now)
    const chance = rainAt(picked)
    const word = skyAt(t)?.word ?? null
    const temp1 = at(wx, 'temperature_2m', t)
    const rest = [word, temp1 === null ? null : deg(temp1), chance === null ? null : `rain ${Math.round(chance * 100)}%`, w === null ? null : `wind ${speed(w.mps)}${w.fromDeg === null ? '' : ` ${compass(w.fromDeg)}`}`].filter((x) => x !== null)
    return `${hourWord(new Date(picked))}: ${rest.length === 0 ? NOT_SAID : rest.join(' · ')}`
  })()
  const hl = (
    <p className="wglass__hl num">
      H:{deg(todayHL.hi)} L:{deg(todayHL.lo)}
    </p>
  )
  const condLine = [conditionWords(cond?.word ?? null, past3, rainingNow), cond?.from === 'forecast' && tn.now.from !== 'station' ? FORECAST_SAID : null, fogSeen ? fogSaid : null].filter((x) => x !== null).join(' · ')

  const body = (
    <>
      <section className="wglass__hero" data-weather-head>
        {layout === 'page' && WEATHER_HERO_SPOT ? (
          <button type="button" className="wglass__spot" onClick={onSpot} disabled={onSpot === undefined} data-spot-name>
            {placeName}
          </button>
        ) : null}
        <p className="wglass__temp num" role="status" data-shared="temp" data-value={temp === null ? '' : deg(temp)}>
          {temp === null ? (wx === null ? fsays.missing : '—') : deg(temp)}
        </p>
        <p className="wglass__cond" data-condition>
          {condLine}
        </p>
        {hl}
        {/* SIMPLE-8c, P0 (c): the kept forecast standing in for one that failed, said with its time. */}
        {fsays.asOf === null ? null : (
          <p className="wglass__src" data-as-of>
            {fsays.asOf}
          </p>
        )}
        {/* SIMPLE-8, 4.1: where the temperature came from, quietly: "Oceana station · 7:35 AM", or "forecast". */}
        {/* "forecast" is said once: the condition line says it already when the sky word is the forecast's too. */}
        {temp === null || tn.source === null || (tn.now.from === 'forecast' && cond?.from === 'forecast') ? null : (
          <p className="wglass__src" data-temp-src={tn.source}>
            {tn.source}
          </p>
        )}
      </section>
      {alerts}
      {/* SIMPLE-8d-2i, 1: the home's one alert list (src/core/beachAlerts.ts alertList): the beach's alert, then the water further out as one quiet line. */}
      {listed.beach.slice(0, layout === 'home' ? 0 : 1).map((a) => (
        <details key={a.event + a.headline} className="wpage__alert" data-beach-alert>
          <summary>
            {a.event}
            {a.ends === null ? '' : ` · until ${alertTimeWords(a.ends, now, timeZone)}`} ›
          </summary>
          <p>{a.headline}</p>
          <p>{a.sender}, as issued.</p>
        </details>
      ))}
      {layout === 'home'
        ? null
        : offshoreLines(listed.offshore, now, timeZone).map((l) => (
            <p key={l} className="wglass__src" data-offshore-alert>
              {l}
            </p>
          ))}

      <section className="wglass__card wglass__summary" data-summary>
        <p className="wglass__words" data-fog-rain={fr.rainLine ?? undefined}>
          {sentences.length > 0 ? sentences.join(' ') : wx === null ? fsays.words : `The forecast did not say.`}
        </p>
        <ol ref={hoursRef} className="hstrip wpage__hours wpage__hours--48 wglass__hours" aria-label="The next 48 hours: tap an hour for its values here">
          {strip.map((c) => {
            if (c.kind === 'sun') {
              return (
                <li key={`sun${c.at}`} className="wglass__hour wglass__hour--sun" data-sun={c.word}>
                  <span className="wglass__at">{clock(new Date(c.at)).replace(/ [AP]M$/, '')}</span>
                  {/* SIMPLE-8d-2i, 8: the horizon sun Home's strip draws, never a full sun in an overcast row. */}
                  <SunSlotIcon rising={c.word === 'rise'} className="wglass__sunslot" />
                  <span className="wglass__t">{c.word}</span>
                </li>
              )
            }
            const t = new Date(c.at + 1_800_000)
            const isNow = c.at <= now.getTime()
            /* The strip's Now is the header's one sky word (its icon), never a second reading; later hours are the forecast's. */
            const cc = isNow && cond?.icon != null ? { icon: cond.icon } : skyAt(t)
            /* SIMPLE-8b (decided 10 Dec): each hour with rain (the nowcast's, the forecast's sky or amount) shows its own rain icon and chance, the home strip's rule (src/core/homeWeather.ts rainHour); a dry hour its chance from RAIN_SHOW_PCT, the home's one threshold (SIMPLE-8c, 0: 11 Dec, it was 10% here). */
            const r = rainHourHere(wx, c.at, now, cc?.icon ?? null, nowcastBars, rainingNow)
            const on = !isNow && picked === c.at
            const label = isNow ? 'Now' : formatShortHour(new Date(c.at), timeZone)
            return (
              <li key={c.at} className={`hstrip__step wglass__hour${on ? ' wglass__hour--picked' : ''}`} data-weather-at={on ? String(c.at) : undefined}>
                <button type="button" className="wglass__hourbtn" aria-pressed={on} aria-label={isNow ? 'Now' : `${hourWord(new Date(c.at))}: its values here`} onClick={() => setPicked(isNow || on ? null : c.at)}>
                  <span className="wglass__at">{label}</span>
                  {r.icon === null ? <span className="wglass__icon">—</span> : <SkyIconFilled icon={r.icon} className="wglass__icon" />}
                  <span className="wglass__pct num" data-rain-hour={r.wet ? '' : undefined} data-rain-now={r.rainingNow ? '' : undefined}>{rainCellWords(r)}</span>
                  <span className="wglass__t num">{isNow ? deg(temp) : deg(at(wx, 'temperature_2m', t))}</span>
                </button>
              </li>
            )
          })}
        </ol>
        {pickedLine === null ? null : (
          <p className="wglass__picked" data-hour-picked={String(picked)}>
            {pickedLine}
          </p>
        )}
      </section>

      {state === null ? (
        <p className="wglass__card wpage__note">{reason === null ? 'Asking six forecast models about here…' : `No 7 days: ${reason}.`}</p>
      ) : (
        <button type="button" className="wglass__card wglass__week" data-week onClick={() => setView('days')}>
          <span className="wglass__label">7-day</span>
          {days.map((d, i) => {
            const row = rowOf(d)
            const bar = weekBar(row.lo, row.hi, weekLo, weekHi, i === 0 ? temp : null)
            return (
              <span key={d.date} className="wglass__day">
                <span className="wglass__name">{d.date === today ? 'Today' : new Date(`${d.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })}</span>
                <span className="wglass__dicon">
                  <SkyIconFilled icon={dayIcon(d)} className="wglass__dayicon" />
                  <span className="wglass__rain num">{((p) => (p === null ? '' : `${p}%`))(rainChanceShown(d.date === today ? todayChance : d.rainChance))}</span>
                </span>
                <span className="wglass__lo num">{deg(row.lo)}</span>
                <span className="wglass__bar" aria-hidden="true">
                  {/* SIMPLE-8, 3.1 + 4.3: the colour runs cool → warm across the WEEK's scale, each day showing its own stretch of it (Apple's). */}
                  {bar === null ? null : <i className="wglass__fill wglass__fill--week" style={{ clipPath: `inset(0 ${bar.right}% 0 ${bar.left}% round 3px)` }} data-left={bar.left} data-right={bar.right} />}
                  {bar === null || bar.dot === null ? null : <b className="wglass__now" style={{ left: `${bar.dot}%` }} />}
                </span>
                <span className="wglass__hi num">{deg(row.hi)}</span>
              </span>
            )
          })}
        </button>
      )}

      <div className="wglass__radar">
        <RadarStrip venue={venue} radar={nowcast?.radar ?? null} timeZone={timeZone} dist={imperial ? 'mi' : 'km'} onOpen={() => onRadar(nowcast?.radar?.scanAt ?? null)} short />
      </div>

      <ul className="wglass__tiles wtiles">
        {tiles.map((t) => (
          <li key={t.k} className={`wtile wglass__tile wtile--${t.k}${t.wide === true ? ' wglass__tile--wide' : ''}`}>
            <button type="button" className="wglass__tilebtn" onClick={() => go(t.k)} data-tile-open={GLASS_TILE_OPENS[t.k]}>
              <span className="wtile__label wglass__label">
                <LineIcon id={t.icon} className="wglass__licon" />
                {t.label}
              </span>
              {t.big === null ? null : <span className="wtile__big wglass__big num">{t.big}</span>}
              {t.art ?? null}
              {t.line === null ? null : <span className="wtile__line wglass__line">{t.line}</span>}
            </button>
          </li>
        ))}
      </ul>
      <p className="wglass__promise">No ads. No account. Your spots stay on your phone.</p>
    </>
  )

  if (layout === 'home') {
    return (
      <div ref={homeRef} className="wpage wpage--home wglass wglass--home" data-weather-home data-weather-glass={scene.band}>
        {/*
         * SIMPLE-8d-2c, 5.1 (the box behind the temperature): the sky is drawn on the Home itself, full-bleed
         * behind the whole page, not inside the scrolling body. Inside it (WebKit: the body's
         * -webkit-overflow-scrolling: touch, a stacking context of its own) the fixed canvas was painted in the
         * body's layer, over the header, and on the phone as a dark box behind the big temperature that scrolled
         * with it. As a child of .home it sits under everything on it, as every other home's sky does. With no
         * Home round it (before the first layout, a test's render), here as before.
         */}
        {homeEl === null ? <SkyGlass scene={scene} /> : createPortal(<SkyGlass scene={scene} />, homeEl)}
        {view === 'days' && state !== null ? (
          <PageShell kind="wpage wglass-days" title="7 days" sub={`${placeName} · now`} ground="night" how={null} onBack={() => setView('main')}>
            <DaysPage state={daysState ?? state} venue={venue} timeZone={timeZone} units={units} risk={null} />
          </PageShell>
        ) : null}
        {body}
      </div>
    )
  }
  return (
    <PageShell
      kind="wpage wpage--one wglass"
      title="Weather"
      sub={`${placeName} · now`}
      onSub={WEATHER_HERO_SPOT ? undefined : onSpot}
      ground={scene.band === 'golden' ? 'golden' : scene.band === 'day' ? 'day' : 'night'}
      backdrop={<SkyGlass scene={scene} />}
      onBack={onBack}
      onMap={onMap}
      inner={{ open: view !== 'main', close: () => setView('main') }}
      how={how}
      howLines={5}
      footNote="Forecasts can be wrong · look first"
      /* SIMPLE-8d-2c, 6.3: fetched at load.fetchedAt; SIMPLE-8d-2e: the days and the agreement are the blend's (useBlend), said as how many of its models answered ("6 models blended"). */
      fresh={{ fetchedAt: load.state === 'ok' ? load.fetchedAt : null, models: [], words: blendWords(state?.models ?? []), now, timeZone }}
      foot={
        forecasts === null || state === null ? <span /> : (
          <button type="button" className="dpage__link" data-forecasts onClick={() => setView('models')}>
            {forecasts} ›
          </button>
        )
      }
    >
      {view === 'days' && state !== null ? (
        <DaysPage state={daysState ?? state} venue={venue} timeZone={timeZone} units={units} risk={null} />
      ) : view === 'models' && state !== null ? (
        <ModelsPage state={state} venue={venue} timeZone={timeZone} units={units} at={now} risk={null} />
      ) : (
        body
      )}
    </PageShell>
  )
}

/** The ring's radius and the hub's, in the 100-unit box: the arrow stops at the hub, so the speed in the middle sits on nothing. */
export const COMPASS_RING = 44
export const COMPASS_HUB = 22

/*
 * SIMPLE-8, 4.3 (Apple's Wind tile): the full ring with a tick every 5°, the
 * long ones every 30°, N E S W inside it, the arrow pointing where the wind
 * blows to with a ring at its tail. 3.1: the middle is the speed's alone (8
 * Dec: the "5" sat on the tail line): the arrow's two halves stop at the hub.
 */
export function WindCompass({ toward, speed, unit }: { toward: number | null; speed: string; unit: string }) {
  const tail = toward === null ? null : onRing(50, 50, COMPASS_RING - 4, toward + 180)
  return (
    <span className="wglass__compass" data-toward={toward ?? ''}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {compassTicks(5).map((t) => {
          const a = onRing(50, 50, 47, t.deg)
          const b = onRing(50, 50, t.long ? 42 : 44, t.deg)
          return <line key={t.deg} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={t.long ? 'wglass__tick wglass__tick--long' : 'wglass__tick'} />
        })}
        {(['N', 'E', 'S', 'W'] as const).map((w, i) => {
          const p = onRing(50, 50, 35, i * 90)
          return (
            <text key={w} x={p.x} y={p.y} className="wglass__n" dominantBaseline="central">
              {w}
            </text>
          )
        })}
        {toward === null || tail === null ? null : (
          <>
            <g transform={`rotate(${toward} 50 50)`} data-arrow>
              <line x1="50" y1={50 - COMPASS_HUB} x2="50" y2={50 - COMPASS_RING + 10} className="wglass__arrow" />
              <path d={`M50 ${50 - COMPASS_RING + 2} L44.5 ${50 - COMPASS_RING + 12} L55.5 ${50 - COMPASS_RING + 12} Z`} className="wglass__head" />
              <line x1="50" y1={50 + COMPASS_HUB} x2="50" y2={50 + COMPASS_RING - 7} className="wglass__arrow" />
            </g>
            <circle cx={tail.x} cy={tail.y} r="3" className="wglass__tail" />
          </>
        )}
      </svg>
      <span className="wglass__mid">
        <span className="wglass__speed num">{speed}</span>
        <span className="wglass__unit">{unit}</span>
      </span>
    </span>
  )
}

/* SIMPLE-8, 4.3: Pressure as a gauge (src/core/weatherGlass.ts gaugeAngle), the needle on its dial, the trend's arrow over the value. */
export function PressureGauge({ needle, arrow, trend, value, unit }: { needle: number | null; arrow: string | null; trend: string | null; value: string; unit: string }) {
  return (
    <span className="wglass__gauge" data-trend={trend ?? ''}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {Array.from({ length: 25 }, (_, i) => {
          const d = -GAUGE_SWEEP_DEG / 2 + i * (GAUGE_SWEEP_DEG / 24)
          const a = onRing(50, 54, 40, d)
          const b = onRing(50, 54, i % 6 === 0 ? 33 : 35, d)
          return <line key={d} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="wglass__tick" />
        })}
        {needle === null ? null : (
          <g transform={`rotate(${needle} 50 54)`} data-needle={needle}>
            <line x1="50" y1="25" x2="50" y2="15" className="wglass__needle" />
          </g>
        )}
      </svg>
      <span className="wglass__mid wglass__mid--gauge">
        <span className="wglass__arrowword">{arrow ?? ''}</span>
        <span className="wglass__speed num">{value}</span>
        <span className="wglass__unit">{unit}</span>
      </span>
    </span>
  )
}
