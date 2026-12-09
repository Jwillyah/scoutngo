import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { getMoonIllumination, getMoonPosition, getPosition, getTimes } from 'suncalc'
import { moonTimesOnLocalDay } from '../core/moonTimes.ts'
import type { LatLon } from '../core/geo.ts'
import { fogWords } from '../core/fogRisk.ts'
import { skyCondition } from '../core/skyWord.ts'
import { FORECAST_SAID } from '../core/weatherSkyNow.ts'
import { skyNowHere } from '../lib/skyNowHere.ts'
import { tempNowHere } from '../lib/tempNowHere.ts'
import { feelsNow, todayRow } from '../core/tempNow.ts'
import { localDate } from '../core/modelSkill.ts'
import { formatClock, formatShortHour } from '../core/timezone.ts'
import { rainTileLine, uvBand, uvLine } from '../core/weatherTiles.ts'
import { dayAgreement, dayIcon, forecastsWord } from '../core/weatherWords.ts'
import { SKY_GLASS_STATES, skyGlassScene } from '../core/skyGlass.ts'
import { readForcedGlass } from '../lib/liveSkySetting.ts'
import { blowsToward, conditionWords, feelsWhy, fullMoonWords, pastRainMm, PAST_RAIN_HOURS, summarySentences, sunArc, visibilityWords, weekBar, windTrend, GLASS_TILE_OPENS, type GlassTile } from '../core/weatherGlass.ts'
import { stepDots, stepWord, type SkyStep } from '../core/skyStep.ts'
import { useBlend } from '../lib/blendData.ts'
import { useNowcast } from '../lib/stormData.ts'
import { fetchBriefWind, fetchWeatherExtras, hourlyAt, type Hourly } from '../lib/tideSheetData.ts'
import { formatTemperature, windIn, windUnitLabel, type Units } from '../lib/units.ts'
import { useStationObs } from '../lib/useStationObs.ts'
import { useFogRain } from '../lib/useFogRain.ts'
import { windAt } from '../lib/windNow.ts'
import { compass } from '../lib/tideWords.ts'
import { PageShell } from './PageShell.tsx'
import { RadarStrip } from './RadarStrip.tsx'
import { SkyGlyph } from './SkyGlyph.tsx'
import { SkyIconSvg } from './SkyIconSvg.tsx'
import { MoonGlyph } from './MoonGlyph.tsx'
import { SkyGlass } from './SkyGlass.tsx'
import { DaysPage, ModelsPage } from './WeatherPages.tsx'
import '../styles/weather-glass.css'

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
  const obs = useStationObs(venue)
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
  useEffect(() => {
    let live = true
    void fetchBriefWind(venue).then((w) => live && setWx(w), () => undefined)
    void fetchWeatherExtras(venue).then((x) => live && setExtra(x), () => undefined)
    return () => {
      live = false
    }
  }, [venue.lat, venue.lon]) // eslint-disable-line react-hooks/exhaustive-deps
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
  const speedNum = (mps: number | null) => (mps === null ? null : Math.round(windIn(mps, units.wind) ?? 0))
  const speed = (mps: number) => `${speedNum(mps)} ${windUnitLabel(units.wind)}`
  const at = (s: Hourly | null, name: string, t: Date) => (s === null ? null : hourlyAt(s, name, t))
  const sunUp = (t: Date) => getPosition(t, venue.lat, venue.lon).altitude > -0.8
  const imperial = units.distance === 'ft'

  /* ------------------------------------------------ now */
  const today = localDate(now, timeZone)
  /* SIMPLE-8, 4.1: now's temperature and today's high and low, the home tile's (src/lib/tempNowHere.ts): the nearest airport's report under an hour old, else the forecast, said as such; the high and low with the day's reports in them. */
  const tn = tempNowHere(wx, obs, now, timeZone)
  const temp = tn.now.tempC
  /* An hour of the forecast's sky (src/core/skyWord.ts). */
  const skyAt = (t: Date) => skyCondition({ code: at(wx, 'weather_code', t), layers: { low: at(wx, 'cloud_cover_low', t), mid: at(wx, 'cloud_cover_mid', t), high: at(wx, 'cloud_cover_high', t) }, day: sunUp(t), station: null })
  /* SIMPLE-8 item 3: now's ONE sky word, from the observation chain (src/core/weatherSkyNow.ts: a report under 45 min, else the satellite's frame, else the forecast, said as such). The header, the strip's Now and the sky behind are all this. */
  const cond = skyNowHere(venue, wx, obs, now)
  const wind = windAt(wx, now, obs)
  /* SIMPLE-8, 4.1: beside a station's temperature, the forecast's feels-like moved by the station's miss (src/core/tempNow.ts feelsNow). */
  const feels = feelsNow(at(extra, 'apparent_temperature', now), at(wx, 'temperature_2m', now), tn.now)
  const hum = at(extra, 'relative_humidity_2m', now)
  const dew = at(extra, 'dew_point_2m', now)
  const uv = at(extra, 'uv_index', now)
  const code = at(wx, 'weather_code', now)
  const rainState = fr.rain?.state ?? null
  const rainingNow = rainState === 'raining'
  const precipSeries = useMemo(() => (wx === null ? [] : wx.times.map((t, i) => ({ at: t, mm: wx.values.precipitation?.[i] ?? null }))), [wx])
  const past3 = pastRainMm(precipSeries, now, PAST_RAIN_HOURS)
  const past6 = pastRainMm(precipSeries, now, 6)
  const fogNow = fr.fog?.now ?? null
  const fogSaid = fogWords(fogNow)
  const fogSeen = fogSaid !== null && fogSaid !== 'Fog possible'

  /* ------------------------------------------------ the sky behind */
  const minute = Math.floor(now.getTime() / 60_000)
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
  const blendAt = (t: number) => state?.hours.find((x) => Math.abs(x.at.getTime() - t) <= 1_800_000) ?? null
  const days = state === null ? [] : state.days.filter((d) => d.date >= today)
  const sentences = summarySentences({
    now,
    hours: Array.from({ length: 14 }, (_, i) => {
      const t = hour0 + i * 3_600_000
      return { at: new Date(t), rain: blendAt(t)?.rain.chance ?? null, gustMps: at(wx, 'wind_gusts_10m', new Date(t + 1_800_000)) }
    }),
    rainLine: fr.rainLine,
    todayHiC: days[0]?.hi ?? null,
    tomorrowHiC: days[1]?.hi ?? null,
    clock: hourWord,
    speed,
    deg: (c) => deg(c),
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
  const rowOf = (d: (typeof days)[number]) => (d.date === today ? todayRow(d.lo, d.hi, { hiC: tn.hiC, loC: tn.loC, observed: tn.observed }) : { lo: d.lo, hi: d.hi })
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
  const windLine = wind === null ? NOT_SAID : [wind.fromDeg === null ? 'calm' : `From ${compass(wind.fromDeg)}`, wind.gustMps === null ? null : `gusts ${speedNum(wind.gustMps)}`, trend].filter((x) => x !== null).join(' · ')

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

  const next6 = state === null ? [] : state.hours.filter((h) => h.at.getTime() > now.getTime() - 3_600_000 && h.at.getTime() <= now.getTime() + 6 * 3_600_000).map((h) => ({ at: h.at, chance: h.rain.chance }))
  const rainBig = past6 === null ? '—' : imperial ? `${(past6 / 25.4).toFixed(2).replace(/^0/, '')}"` : `${past6.toFixed(1)} mm`
  const uvLater = extra === null ? [] : extra.times.filter((t) => t > now.getTime() && localDate(new Date(t), timeZone) === today).map((t) => ({ at: new Date(t), uv: hourlyAt(extra, 'uv_index', new Date(t)) }))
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
  type Tile = { k: GlassTile; label: string; big: ReactNode; line: ReactNode; art?: ReactNode }
  const tiles: Tile[] = [
    {
      k: 'wind',
      label: 'Wind',
      big: null,
      art: (
        <span className="wglass__compass" data-toward={toward ?? ''}>
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="40" className="wglass__ring" />
            <text x="50" y="21" className="wglass__n">N</text>
            {toward === null ? null : (
              <g transform={`rotate(${toward} 50 50)`}>
                <line x1="50" y1="84" x2="50" y2="16" className="wglass__arrow" />
                <path d="M50 10 L44 22 L56 22 Z" className="wglass__head" />
              </g>
            )}
            <circle cx="50" cy="50" r="17" className="wglass__hub" />
          </svg>
          <span className="wglass__speed num">{wind === null ? '—' : speedNum(wind.mps)}</span>
          <span className="wglass__unit">{windUnitLabel(units.wind)}</span>
        </span>
      ),
      line: windLine
    },
    { k: 'feels', label: 'Feels like', big: deg(feels), line: feelsWhy(temp, feels, wind?.mps ?? null, hum, degDiff) ?? NOT_SAID },
    {
      k: 'sunset',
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
    { k: 'rain', label: 'Rain', big: rainBig, line: past6 === null ? `last 6 h: ${NOT_SAID}` : <>last 6 h<br />Next: {state === null ? NOT_SAID : rainTileLine(next6, now, hourWord)}</> },
    {
      k: 'uv',
      label: 'UV',
      big: uv === null ? '—' : String(Math.round(uv)),
      line: uv === null ? NOT_SAID : (uvLine(Math.round(uv), uvLater.map((h) => ({ at: h.at, uv: h.uv === null ? null : Math.round(h.uv) })), hourWord) ?? uvBand(uv).word),
      art: uv === null ? null : (
        <span className="wglass__uvbar" aria-hidden="true">
          <i style={{ left: `${Math.min(100, (uv / 11) * 100).toFixed(1)}%` }} />
        </span>
      )
    },
    { k: 'humidity', label: 'Humidity', big: hum === null ? '—' : `${Math.round(hum)}%`, line: dew === null ? `Dew point: ${NOT_SAID}` : `Dew point ${deg(dew)}.` },
    { k: 'visibility', label: 'Visibility', big: visBig, line: visibilityWords(visMi) ?? NOT_SAID },
    {
      k: 'moon',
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
    const chance = blendAt(picked)?.rain.chance ?? null
    const word = skyAt(t)?.word ?? null
    const temp1 = at(wx, 'temperature_2m', t)
    const rest = [word, temp1 === null ? null : deg(temp1), chance === null ? null : `rain ${Math.round(chance * 100)}%`, w === null ? null : `wind ${speed(w.mps)}${w.fromDeg === null ? '' : ` ${compass(w.fromDeg)}`}`].filter((x) => x !== null)
    return `${hourWord(new Date(picked))}: ${rest.length === 0 ? NOT_SAID : rest.join(' · ')}`
  })()
  const hl = (
    <p className="wglass__hl num">
      H:{deg(tn.hiC ?? days[0]?.hi ?? null)} L:{deg(tn.loC ?? days[0]?.lo ?? null)}
    </p>
  )
  const condLine = [conditionWords(cond?.word ?? null, past3, rainingNow), cond?.from === 'forecast' ? FORECAST_SAID : null, fogSeen ? fogSaid : null].filter((x) => x !== null).join(' · ')

  const body = (
    <>
      <section className="wglass__hero" data-weather-head>
        {layout === 'page' ? (
          <button type="button" className="wglass__spot" onClick={onSpot} disabled={onSpot === undefined} data-spot-name>
            {placeName}
          </button>
        ) : null}
        <p className="wglass__temp num" role="status" data-shared="temp" data-value={temp === null ? '' : deg(temp)}>
          {temp === null ? (wx === null ? '…' : '—') : deg(temp)}
        </p>
        <p className="wglass__cond" data-condition>
          {condLine}
        </p>
        {hl}
        {/* SIMPLE-8, 4.1: where the temperature came from, quietly: "Oceana station · 7:35 AM", or "forecast". */}
        {/* "forecast" is said once: the condition line says it already when the sky word is the forecast's too. */}
        {temp === null || tn.source === null || (tn.now.from === 'forecast' && cond?.from === 'forecast') ? null : (
          <p className="wglass__src" data-temp-src={tn.source}>
            {tn.source}
          </p>
        )}
      </section>
      {alerts}
      {(nowcast?.alerts ?? []).slice(0, layout === 'home' ? 0 : 1).map((a) => (
        <details key={a.event + a.headline} className="wpage__alert">
          <summary>
            {a.event}
            {a.ends === null ? '' : ` · until ${clock(a.ends)}`} ›
          </summary>
          <p>{a.headline}</p>
          <p>{a.sender}, as issued.</p>
        </details>
      ))}

      <section className="wglass__card wglass__summary" data-summary>
        <p className="wglass__words" data-fog-rain={fr.rainLine ?? undefined}>
          {sentences.length > 0 ? sentences.join(' ') : wx === null ? 'Reading the forecast…' : `The forecast did not say.`}
        </p>
        <ol ref={hoursRef} className="hstrip wpage__hours wpage__hours--48 wglass__hours" aria-label="The next 48 hours: tap an hour for its values here">
          {strip.map((c) => {
            if (c.kind === 'sun') {
              return (
                <li key={`sun${c.at}`} className="wglass__hour wglass__hour--sun" data-sun={c.word}>
                  <span className="wglass__at">{clock(new Date(c.at)).replace(/ [AP]M$/, '')}</span>
                  <SkyIconSvg icon="sun" className="wglass__icon" />
                  <span className="wglass__t">{c.word}</span>
                </li>
              )
            }
            const t = new Date(c.at + 1_800_000)
            const isNow = c.at <= now.getTime()
            /* The strip's Now is the header's one sky word (its icon), never a second reading; later hours are the forecast's. */
            const cc = isNow && cond?.icon != null ? { icon: cond.icon } : skyAt(t)
            const chance = blendAt(c.at)?.rain.chance ?? null
            const on = !isNow && picked === c.at
            const label = isNow ? 'Now' : formatShortHour(new Date(c.at), timeZone)
            return (
              <li key={c.at} className={`hstrip__step wglass__hour${on ? ' wglass__hour--picked' : ''}`} data-weather-at={on ? String(c.at) : undefined}>
                <button type="button" className="wglass__hourbtn" aria-pressed={on} aria-label={isNow ? 'Now' : `${hourWord(new Date(c.at))}: its values here`} onClick={() => setPicked(isNow || on ? null : c.at)}>
                  <span className="wglass__at">{label}</span>
                  {cc === null ? <span className="wglass__icon">—</span> : <SkyIconSvg icon={cc.icon} className="wglass__icon" />}
                  <span className="wglass__pct num">{chance === null || chance < 0.1 ? '' : `${Math.round(chance * 100)}%`}</span>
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
                  <SkyGlyph icon={dayIcon(d)} size={20} />
                  <span className="wglass__rain num">{d.rainChance === null || d.rainChance < 0.1 ? '' : `${Math.round(d.rainChance * 100)}%`}</span>
                </span>
                <span className="wglass__lo num">{deg(row.lo)}</span>
                <span className="wglass__bar" aria-hidden="true">
                  {bar === null ? null : <i className="wglass__fill" style={{ left: `${bar.left}%`, right: `${bar.right}%` }} />}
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
          <li key={t.k} className={`wtile wglass__tile wtile--${t.k}`}>
            <button type="button" className="wglass__tilebtn" onClick={() => go(t.k)} data-tile-open={GLASS_TILE_OPENS[t.k]}>
              <span className="wtile__label wglass__label">{t.label}</span>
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
      <div className="wpage wpage--home wglass wglass--home" data-weather-home data-weather-glass={scene.band}>
        <SkyGlass scene={scene} />
        {view === 'days' && state !== null ? (
          <PageShell kind="wpage wglass-days" title="7 days" sub={`${placeName} · now`} ground="night" how={null} onBack={() => setView('main')}>
            <DaysPage state={state} venue={venue} timeZone={timeZone} units={units} risk={null} />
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
      ground={scene.band === 'golden' ? 'golden' : scene.band === 'day' ? 'day' : 'night'}
      backdrop={<SkyGlass scene={scene} />}
      onBack={onBack}
      onMap={onMap}
      inner={{ open: view !== 'main', close: () => setView('main') }}
      how={how}
      howLines={5}
      footNote="Forecasts can be wrong · look first"
      foot={
        forecasts === null || state === null ? <span /> : (
          <button type="button" className="dpage__link" data-forecasts onClick={() => setView('models')}>
            {forecasts} ›
          </button>
        )
      }
    >
      {view === 'days' && state !== null ? (
        <DaysPage state={state} venue={venue} timeZone={timeZone} units={units} risk={null} />
      ) : view === 'models' && state !== null ? (
        <ModelsPage state={state} venue={venue} timeZone={timeZone} units={units} at={now} risk={null} />
      ) : (
        body
      )}
    </PageShell>
  )
}
