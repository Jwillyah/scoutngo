import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { getPosition, getTimes } from 'suncalc'
import type { LatLon } from '../core/geo.ts'
import { groundOf } from '../core/homeDay.ts'
import { fogWords } from '../core/fogRisk.ts'
import { skyCondition } from '../core/skyWord.ts'
import { localDate } from '../core/modelSkill.ts'
import { formatClock, formatShortHour } from '../core/timezone.ts'
import { pressureTrend, pressureWords, rainTileLine } from '../core/weatherTiles.ts'
import { dayAgreement, dayIcon, forecastsWord, leading, modelName } from '../core/weatherWords.ts'
import { useBlend } from '../lib/blendData.ts'
import { useNowcast } from '../lib/stormData.ts'
import { skyNowHere } from '../lib/skyNowHere.ts'
import { tempNowHere } from '../lib/tempNowHere.ts'
import { feelsLike } from '../core/feelsLike.ts'
import { uvTileLine } from '../core/uvNws.ts'
import { useUvNws, uvTodayHere } from '../lib/uvHere.ts'
import { cloudTileNow, skyNowLine } from '../core/weatherSkyNow.ts'
import { fetchBriefWind, fetchWeatherExtras, hourlyAt, type Hourly } from '../lib/tideSheetData.ts'
import { formatTemperature, type Units } from '../lib/units.ts'
import { useStationObs } from '../lib/useStationObs.ts'
import { useFogRain } from '../lib/useFogRain.ts'
import { gustWords, windAt, windWords } from '../lib/windNow.ts'
import { PageShell } from './PageShell.tsx'
import { MarineLine } from './MarineLine.tsx'
import { RadarStrip } from './RadarStrip.tsx'
import { SkyGlyph } from './SkyGlyph.tsx'
import { SkyIconSvg } from './SkyIconSvg.tsx'
import { LiveSkyDraw } from './LiveSky.tsx'
import { useLiveSky } from '../lib/useLiveSky.ts'
import { DaysPage, ModelsPage } from './WeatherPages.tsx'
import { TapInPage, type TapInPageProps, type TapInRow } from './TapInPage.tsx'
import { WeatherChart } from './WeatherChart.tsx'
import { CHART_HOURS, type ChartHour } from '../core/weatherChart.ts'
import { WEATHER_GLASS, WEATHER_HOUR_HEADLINE, WEATHER_PAGE_OLD_FIRST, WEATHER_TWO_PAGES } from '../config/flags.ts'
import { WeatherGlass, type GlassTarget } from './WeatherGlass.tsx'
import type { SkyStep } from '../core/skyStep.ts'
import { WeatherDayChart } from './WeatherDayChart.tsx'
import { DAY_CHART_HOURS, type DayChartHour } from '../core/weatherDayChart.ts'
import type { FogHour } from '../core/fogRisk.ts'

/*
 * ONE WEATHER PAGE (Addendum 5, F5; S5 item 2). 6 Dec 2026 a tap on the fog
 * line went through a tap-in page ("Now · 18 h line") and its "More details
 * ›" (the tile grid) before anything said where the fog was. Now, with
 * src/config/flags.ts WEATHER_TWO_PAGES off, one page, top to bottom:
 *
 *   headline   the temperature, the sky word, feels-like, high and low, and
 *              the rain or the fog in plain words (an hour of the home's
 *              strip: that hour, with "Back to now")
 *   hours      the hour strip
 *   chart      ONE chart, the next 24 h (src/core/weatherDayChart.ts): the
 *              temperature said at start, high, low and end; rain bars with
 *              their %; the fog window shaded; a tick every 3 h; now
 *   tiles      wind · rain · UV · humidity · pressure · cloud
 *   7 days     a tap: the days in full
 *   radar      the mini map; a tap opens the radar on the map
 *   foot       "Forecasts agree / disagree today ›" (the models, one tap
 *              deeper) and "How we got this ›"
 *
 * Every door lands here (src/lib/weatherDoor.ts); the fog line's scrolls to
 * the chart's fog window (`focus`). The two pages below stay behind the flag.
 *
 * THE WEATHER PAGE (Batch Pages, Section 2; board WeatherPage). Its own page:
 * from the home's "Weather ›" (and its temperature and hourly strip), and
 * from the map's Sky sheet. One screen at 390 x 844 and 412 x 915
 * (scripts/audit-pages.mjs):
 *
 *   top      the temperature now, the sky in a word, feels-like, high and low
 *   hours    the next six, the sunset or sunrise in its place
 *   tiles    Wind (gusts) · Rain (next 6 h) · UV (until) · Humidity (dew
 *            point) · Pressure (trend) · Cloud (the station that saw it)
 *   7 days   blended from the models, as the Weather tab had it
 *   radar    the strip round the spot; a tap opens the radar on the map
 *   foot     "N models agree · X leads here ›" and "How we got this ›"
 *
 * The temperature, high and low, wind and sky word are the home's own (the
 * briefing's forecast, the wind leaned to the station): the two screens
 * never say two numbers. Arithmetic in src/core/weatherTiles.ts.
 */
/** The fog line's door holds the chart at the top this long after the page opens (Addendum 5, F5). */
export const FOG_HOLD_MS = 4000
/** And this far under the top of the page's scroll. */
const FOG_MARGIN_PX = 8

interface WeatherPageProps {
  venue: LatLon
  placeName: string
  timeZone: string
  units: Units
  now: Date
  onBack: () => void
  /** The round Map button (Batch Flow, Section 2). */
  onMap?: () => void
  /** The radar on the map. */
  onRadar: (scanAt: Date | null) => void
  /** Batch SIMPLE-3, Section 2.5: the hour to open on (a tap on an hour of the home's strip), ms; null or absent, now. */
  at?: number | null
  /*
   * Batch SIMPLE-6, H1.1: 'home', the Weather page as the home itself for
   * "Just weather" (nothing picked but Weather): one vertical scroll, no
   * page shell, in this order: the temperature, the sky, feels/high/low and
   * one plain line; the alerts (the home's G5 strip, `alerts`); 48 hours
   * that scroll sideways; the chart (temperature and rain); Wind · Rain · UV
   * · Humidity · Pressure · Cloud; the 7 days; the radar. The same numbers
   * as the page (one computation, here). When F5's one Weather page lands,
   * this is the place it replaces.
   */
  layout?: 'page' | 'home'
  /** 'home': the alert strip, drawn second. */
  alerts?: ReactNode
  /** 'home': an hour of the strip, or the 7 days (no hour), opens the Weather page there. */
  onHour?: (at?: number) => void
  /** 'home': the home's one plain line (the Weather tile's rain line), first; else this page's rain or fog words. */
  plain?: string | null
  /** Addendum 5, F5: where the door lands; 'fog' scrolls to the chart's fog window. */
  focus?: 'fog' | null
  /** SIMPLE-7 W1: a Sky Glass tile's own page (the Wind map, the Sky page, the Sky page on Night). */
  onTile?: (t: GlassTarget) => void
  /** SIMPLE-7 W1: the spot's name on the Sky Glass page: the spot picker. */
  onSpot?: () => void
  /** SIMPLE-7 W1: the sky call's step and its event (ms), for the Sunset tile's dots, when the caller has it. */
  skyCall?: { step: SkyStep; at: number } | null
}

/*
 * SIMPLE-7, W1: with WEATHER_GLASS on, the Weather page and the Just weather
 * home are the Sky Glass page (src/components/WeatherGlass.tsx). The fog
 * line's door and an hour of the home's strip still open the one page below
 * (its fog window, that hour), and so do four of the glass page's tiles.
 */
export function WeatherPage(props: WeatherPageProps) {
  const now0 = Math.floor(props.now.getTime() / 3_600_000) * 3_600_000
  const later = props.at != null && props.at >= now0 + 3_600_000
  /* SIMPLE-8 item 3: an hour opens the glass page with that hour highlighted in its strip; the header stays at now (src/config/flags.ts WEATHER_HOUR_HEADLINE). */
  if (!WEATHER_GLASS || props.focus === 'fog' || (WEATHER_HOUR_HEADLINE && later && props.layout !== 'home')) return <WeatherPageOld {...props} />
  return (
    <WeatherGlass
      venue={props.venue}
      placeName={props.placeName}
      timeZone={props.timeZone}
      units={props.units}
      now={props.now}
      layout={props.layout ?? 'page'}
      at={later ? (props.at ?? null) : null}
      onBack={props.onBack}
      onMap={props.onMap}
      onRadar={props.onRadar}
      onTile={props.onTile}
      onSpot={props.onSpot}
      alerts={props.alerts}
      skyCall={props.skyCall ?? null}
      details={(back) => <WeatherPageOld {...props} layout="page" at={null} focus={null} onBack={back} />}
    />
  )
}

export function WeatherPageOld({ venue, placeName, timeZone, units, now, onBack, onMap, onRadar, onSpot, at: openAt = null, layout = 'page', alerts: alertSlot = null, onHour, plain = null, focus = null }: WeatherPageProps) {
  const { state, reason } = useBlend(venue, timeZone, true)
  const nowcast = useNowcast(venue, true)
  const obs = useStationObs(venue)
  /* SIMPLE-8b, 1.8: the NWS UV forecast for the spot's ZIP (src/lib/uvHere.ts); the glass page asks the same, kept once. */
  const uvNws = useUvNws(venue)
  const [wx, setWx] = useState<Hourly | null>(null)
  const [extra, setExtra] = useState<Hourly | null>(null)
  const [view, setView] = useState<'main' | 'days' | 'models'>('main')
  /* SIMPLE-8, 4.1: now's temperature and today's high and low, the glass page's and the home's (src/lib/tempNowHere.ts). */
  const tn = tempNowHere(wx, obs, now, timeZone)
  /* Batch SIMPLE-2, Section 4: the skeleton page first; "More details ›" opens the old page, unchanged (src/config/flags.ts WEATHER_PAGE_OLD_FIRST). */
  const [more, setMore] = useState(WEATHER_PAGE_OLD_FIRST)
  /* The hour on show: the one the home's strip opened (a later hour), else now; "Back to now" brings it back. The page mounts afresh each time it opens. SIMPLE-8 item 3: only with WEATHER_HOUR_HEADLINE on; off, the header is always now. */
  const [hourAt, setHourAt] = useState<number | null>(WEATHER_HOUR_HEADLINE && openAt !== null && openAt >= Math.floor(now.getTime() / 3_600_000) * 3_600_000 + 3_600_000 ? openAt : null)
  /* Batch SIMPLE-3, Sections 1 and 1b: the fog and the rain here, the home's own (src/lib/useFogRain.ts), with this page's radar scan. */
  const fr = useFogRain(venue, now, timeZone, { radar: nowcast?.radar ?? null })
  /* Addendum 5, F5: the one chart's hours, from the hour now, and the fog in each (src/core/fogRisk.ts through useFogRain: the home's own fog). */
  const hour0 = Math.floor(now.getTime() / 3_600_000) * 3_600_000
  const dayHours = useMemo<DayChartHour[]>(
    () =>
      Array.from({ length: DAY_CHART_HOURS + 1 }, (_, i) => {
        const t = new Date(hour0 + i * 3_600_000)
        const h = state?.hours.find((x) => Math.abs(x.at.getTime() - t.getTime()) <= 1_800_000) ?? null
        return { at: t, tempC: i === 0 ? tn.now.tempC : wx === null ? null : hourlyAt(wx, 'temperature_2m', t), rain: h === null ? null : h.rain.chance }
      }),
    [hour0, wx, state, tn.now.tempC], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const dayFog = useMemo<FogHour[]>(
    () =>
      dayHours.flatMap((h, i) => {
        const f = fr.fogAt(i === 0 ? now : h.at)
        return f === null ? [] : [{ ...f, at: h.at }]
      }),
    [dayHours, fr], // eslint-disable-line react-hooks/exhaustive-deps
  )
  /* The fog line's door: the chart (its fog window) at the top of the scroll, again as what is above it fills in. */
  const chartRef = useRef<HTMLDivElement | null>(null)
  const fogBands = dayFog.length
  /*
   * The parts above and below the chart fill in as their answers come (the
   * alerts, the 7 days, the radar), so one scroll lands short: the pages audit
   * found the chart 37 px and 177 px down. It is held at the top for
   * FOG_HOLD_MS after the page opens, until a finger or a wheel moves the page.
   */
  useEffect(() => {
    if (focus !== 'fog' || view !== 'main') return
    const body = chartRef.current?.closest('.ppage__body') ?? null
    let held = true
    const letGo = () => {
      held = false
    }
    body?.addEventListener('pointerdown', letGo, { passive: true })
    body?.addEventListener('touchstart', letGo, { passive: true })
    body?.addEventListener('wheel', letGo, { passive: true })
    const until = Date.now() + FOG_HOLD_MS
    let raf = 0
    const hold = () => {
      if (!held || Date.now() > until) return
      const chart = chartRef.current
      if (chart !== null && body !== null) {
        const want = Math.round(chart.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - FOG_MARGIN_PX)
        if (Math.abs(body.scrollTop - want) > 1) body.scrollTop = want
      }
      raf = requestAnimationFrame(hold)
    }
    hold()
    return () => {
      cancelAnimationFrame(raf)
      body?.removeEventListener('pointerdown', letGo)
      body?.removeEventListener('touchstart', letGo)
      body?.removeEventListener('wheel', letGo)
    }
  }, [focus, view, fogBands > 0]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let live = true
    void fetchBriefWind(venue).then((w) => live && setWx(w), () => undefined)
    void fetchWeatherExtras(venue).then((x) => live && setExtra(x), () => undefined)
    return () => {
      live = false
    }
  }, [venue.lat, venue.lon]) // eslint-disable-line react-hooks/exhaustive-deps

  const deg = (c: number | null) => formatTemperature(c, units.temperature).replace(/°[FC]$/, '°')
  const clock = (d: Date) => formatClock(d, timeZone)
  /* "2 PM", or "Wed 2 PM" on another day than today. */
  const whenWords = (ms: number) => {
    const d = new Date(ms)
    const hour = formatClock(d, timeZone).replace(/:00 /, ' ')
    return localDate(d, timeZone) === localDate(now, timeZone) ? hour : `${new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }).format(d)} ${hour}`
  }
  const hourWord = (d: Date) => formatClock(d, timeZone).replace(/:00 /, ' ')
  const at = (s: Hourly | null, name: string, t: Date) => (s === null ? null : hourlyAt(s, name, t))
  const sunUp = (t: Date) => getPosition(t, venue.lat, venue.lon).altitude > -0.8

  /* The home's numbers: the briefing's hour now, its day's high and low. */
  const today = localDate(now, timeZone)
  /* SIMPLE-8, 4.1: the day's high and low (the reports since midnight with the forecast's hours to come) and now's temperature, from the one selector. */
  const dayTemps = [tn.loC, tn.hiC].filter((v): v is number => v !== null)
  const temp = tn.now.tempC
  /* One sky word (src/core/skyWord.ts, Batch NOW 1.3) for an hour of the forecast. */
  const skyAt = (t: Date, station: null) => skyCondition({ code: at(wx, 'weather_code', t), layers: { low: at(wx, 'cloud_cover_low', t), mid: at(wx, 'cloud_cover_mid', t), high: at(wx, 'cloud_cover_high', t) }, day: sunUp(t), station })
  /* SIMPLE-8 item 3: now's ONE sky word, from the observation chain (src/core/weatherSkyNow.ts); the header and the Cloud tile are both this. */
  const cond = skyNowHere(venue, wx, obs, now)
  const condLine = skyNowLine(cond, tn.now.from === 'station')
  const wind = windAt(wx, now, obs)
  /* SIMPLE-8b, 1.7: feels like by the NWS's rules from the temperature, wind and humidity shown (src/core/feelsLike.ts). */
  const feels = feelsLike(temp, wind?.mps ?? null, at(extra, 'relative_humidity_2m', now))?.c ?? null

  /* The hours: six from this one, the sunset or sunrise in place of the hour nearest it. */
  const cells = useMemo(() => {
    const start = Math.floor(now.getTime() / 3_600_000) * 3_600_000
    const hours = Array.from({ length: 6 }, (_, i) => ({ kind: 'hour' as const, at: new Date(start + i * 3_600_000) }))
    const sun = [0, 1].flatMap((k) => {
      const tt = getTimes(new Date(now.getTime() + k * 86_400_000), venue.lat, venue.lon)
      return [{ at: tt.sunrise as Date, word: 'sunrise' as const }, { at: tt.sunset as Date, word: 'sunset' as const }]
    }).find((s) => s.at instanceof Date && s.at.getTime() > now.getTime() && s.at.getTime() < start + 6 * 3_600_000)
    if (sun === undefined) return hours
    const near = hours.reduce((a, b, i) => (Math.abs(b.at.getTime() - sun.at.getTime()) < Math.abs(hours[a].at.getTime() - sun.at.getTime()) && i > 0 ? i : a), 1)
    return hours.map((h, i) => (i === near ? { kind: 'sun' as const, at: sun.at, word: sun.word } : h))
  }, [now, venue.lat, venue.lon])

  /* The tiles. */
  const next6 = state === null ? [] : state.hours.filter((h) => h.at.getTime() > now.getTime() - 3_600_000 && h.at.getTime() <= now.getTime() + 6 * 3_600_000).map((h) => ({ at: h.at, chance: h.rain.chance }))
  const rainNow = next6[0]?.chance ?? null
  /* SIMPLE-8b, 1.7 + 1.8: the NWS's UV for the ZIP, else Open-Meteo's cloud-adjusted estimate (src/core/uvNws.ts). */
  const uvDay = uvTodayHere(uvNws, extra, venue, now, timeZone)
  const uv = uvDay?.now ?? null
  const uvHour = (d: Date) => (hourWord(d) === '12 PM' ? 'noon' : hourWord(d))
  const hum = at(extra, 'relative_humidity_2m', now)
  const dew = at(extra, 'dew_point_2m', now)
  const hpa = at(extra, 'pressure_msl', now)
  const trend = pressureTrend(hpa, at(extra, 'pressure_msl', new Date(now.getTime() - 3 * 3_600_000)))
  /* SIMPLE-8 item 3: the tile says the headline's one sky word, from the same value, never a second reading (src/core/weatherSkyNow.ts cloudTileNow). */
  const cloud = cloudTileNow(cond)
  const imperial = units.distance === 'ft'
  const tiles: { k: string; label: string; big: string; line: string }[] = [
    { k: 'wind', label: 'Wind', big: windWords(wind, units.wind) ?? '—', line: gustWords(wind, units.wind) ?? 'gusts not said' },
    { k: 'rain', label: 'Rain', big: rainNow === null ? '—' : `${Math.round(rainNow * 100)}%`, line: rainTileLine(next6, now, hourWord) },
    { k: 'uv', label: 'UV', big: uv === null ? '—' : String(uv), line: uvDay === null ? 'not said' : uvTileLine(uvDay, uvHour) },
    { k: 'humidity', label: 'Humidity', big: hum === null ? '—' : `${Math.round(hum)}%`, line: dew === null ? 'dew point not said' : `dew point ${deg(dew)}` },
    { k: 'pressure', label: 'Pressure', big: pressureWords(hpa, imperial), line: trend ?? 'trend not said' },
    { k: 'cloud', label: 'Cloud', big: cloud.big, line: cloud.line },
  ]

  /* The models' line at the foot. */
  const lead = state === null ? null : leading(state.history, state.models)
  const todays = state === null ? null : dayAgreement(state.hours.filter((h) => localDate(h.at, timeZone) === today))
  const modelsLine = state === null ? null : `${todays !== null && todays.agree ? `${state.models.length} models agree` : todays === null ? `${state.models.length} models` : `Models ${todays.word}`}${lead === null ? '' : ` · ${modelName(lead)} leads here`} ›`

  /* The week's scale for the range bars. */
  const lows = state?.days.map((d) => d.lo).filter((v): v is number => v !== null) ?? []
  const highs = state?.days.flatMap((d) => [d.hi, d.hiHi]).filter((v): v is number => v !== null) ?? []
  const lo = Math.min(...lows)
  const hi = Math.max(...highs)
  const x = (v: number) => `${(((v - lo) / Math.max(1, hi - lo)) * 100).toFixed(1)}%`
  /* Batch LIVE, Section 7: the live sky here only with Settings › Live sky on everywhere. */
  const live = useLiveSky('weather', venue, now, at(wx, 'weather_code', now), { low: at(wx, 'cloud_cover_low', now), mid: at(wx, 'cloud_cover_mid', now), high: at(wx, 'cloud_cover_high', now) }, cond?.word ?? null)
  const ground = live?.ground ?? groundOf(getPosition(now, venue.lat, venue.lon).altitude, at(wx, 'weather_code', now), false)
  const dist = imperial ? 'mi' : 'km'
  const alerts = nowcast?.alerts ?? []

  const how = (
    <>
      <p>The temperature: {tn.now.from === 'station' ? `${tn.source}, the nearest airport's report under an hour old` : "Open-Meteo's forecast for this spot"}; high and low: {tn.observed ? "that station's reports since midnight with the forecast's hours to come" : "Open-Meteo's forecast"}. The sky word: the same chain as the home's. The home's own numbers.</p>
      <p>The wind: the same forecast{obs === null ? '' : `, leaned toward ${obs.id}'s report of ${formatShortHour(obs.at, timeZone)}`}, worked out on this phone.</p>
      <p>Feels like: worked out on this phone by the National Weather Service's rules from the temperature, wind and humidity here (wind chill at 50 °F and below with 3 mph of wind or more, heat index from 80 °F, else the air). UV: the National Weather Service's forecast for the spot's ZIP code, from the EPA{uvDay?.source === 'estimate' ? "; here none, so Open-Meteo's estimate (with cloud)" : ''}. Humidity, dew point, pressure: Open-Meteo, by the hour. Pressure's trend: now against three hours ago; under 1 hPa is steady.</p>
      <p>The sky word and Cloud: {cond === null ? 'nothing said it.' : cond.from === 'station' ? `${cond.source}: the nearest airport's report, under 45 minutes old.` : cond.from === 'satellite' ? 'the satellite\'s latest frame over the spot (no airport report under 45 minutes old).' : 'the forecast (no airport report or satellite frame under 45 minutes old).'}</p>
      <p>Rain and the 7 days: {state === null ? 'the models, once they answer.' : `${state.models.length} models (${state.models.map(modelName).join(', ')}), each corrected for how it has done here and blended by it.`}</p>
      <p>Radar: the nearest rain on the latest scan.</p>
    </>
  )

  const oldPage = (
    <PageShell
      kind="wpage"
      title="Weather"
      sub={`${placeName} · now`}
      ground={ground}
      backdrop={live === null ? null : <LiveSkyDraw sky={live} />}
      onBack={onBack}
      onMap={onMap}
      inner={{ open: view !== 'main' || (more && !WEATHER_PAGE_OLD_FIRST), close: () => (view !== 'main' ? setView('main') : setMore(false)) }}
      how={how}
      foot={
        modelsLine === null ? <span /> : (
          <button type="button" className="dpage__link" onClick={() => setView('models')}>
            {modelsLine}
          </button>
        )
      }
    >
      {view !== 'main' && state !== null ? (
        view === 'models' ? <ModelsPage state={state} venue={venue} timeZone={timeZone} units={units} at={now} risk={null} /> : <DaysPage state={state} venue={venue} timeZone={timeZone} units={units} risk={null} />
      ) : (
        <>
          {alerts.slice(0, 1).map((a) => (
            <details key={a.event + a.headline} className="wpage__alert">
              <summary>
                {a.event}
                {a.ends === null ? '' : ` · until ${clock(a.ends)}`} ›
              </summary>
              <p>{a.headline}</p>
              <p>{a.sender}, as issued.</p>
            </details>
          ))}
          <div className="wpage__top">
            <p className="wpage__temp num" role="status" data-shared="temp" data-value={temp === null ? '' : deg(temp)}>
              {temp === null ? (wx === null ? '…' : '—') : deg(temp)}
            </p>
            <div className="wpage__side">
              <p className="wpage__cond" data-condition>{condLine ?? '—'}</p>
              <p className="wpage__line num">
                feels {deg(feels)} · H {deg(dayTemps.length === 0 ? null : Math.max(...dayTemps))} L {deg(dayTemps.length === 0 ? null : Math.min(...dayTemps))}
              </p>
            </div>
          </div>

          <ol className="hstrip wpage__hours">
            {cells.map((c) => {
              if (c.kind === 'sun') {
                return (
                  <li key={`sun${c.at.getTime()}`} className="hstrip__step hstrip__step--sun">
                    <span className="hstrip__at">{clock(c.at).replace(/ [AP]M$/, '')}</span>
                    <SkyIconSvg icon="sun" className="hstrip__icon" />
                    <span className="hstrip__t">{c.word === 'sunset' ? 'set' : 'rise'}</span>
                  </li>
                )
              }
              const t = new Date(c.at.getTime() + 1_800_000)
              const cc = skyAt(t, null)
              return (
                <li key={c.at.getTime()} className="hstrip__step">
                  <span className="hstrip__at">{c.at.getTime() <= now.getTime() ? 'Now' : formatShortHour(c.at, timeZone)}</span>
                  {cc === null ? <span className="hstrip__icon">—</span> : <SkyIconSvg icon={cc.icon} className="hstrip__icon" />}
                  <span className="hstrip__t">{c.at.getTime() <= now.getTime() ? deg(temp) : deg(at(wx, 'temperature_2m', t))}</span>
                </li>
              )
            })}
          </ol>

          <ul className="wtiles">
            {tiles.map((t) => (
              <li key={t.k} className={`wtile wtile--${t.k}`}>
                <span className="wtile__label">{t.label}</span>
                <span className="wtile__big num">{t.big}</span>
                <span className="wtile__line">{t.line}</span>
              </li>
            ))}
          </ul>

          {state === null ? (
            <p className="wpage__note">{reason === null ? 'Asking six forecast models about here…' : `No 7 days: ${reason}.`}</p>
          ) : (
            <button type="button" className="wweek" onClick={() => setView('days')}>
              <span className="wweek__head">7 days · blended from {state.models.length} models</span>
              {state.days.map((d) => (
                <span key={d.date} className="wweek__day">
                  <span className="wweek__name">{d.date === today ? 'Today' : new Date(`${d.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })}</span>
                  <SkyGlyph icon={dayIcon(d)} size={16} />
                  <span className="wweek__rain num">{d.rainChance === null || d.rainChance < 0.1 ? '' : `${Math.round(d.rainChance * 100)}%`}</span>
                  <span className="wweek__lo num">{deg(d.lo)}</span>
                  <span className="wweek__bar" aria-hidden="true">
                    {d.lo === null || d.hi === null ? null : <i className="wweek__fill" style={{ left: x(d.lo), right: `calc(100% - ${x(d.hi)})` }} />}
                  </span>
                  <span className="wweek__hi num">{deg(d.hi)}</span>
                </span>
              ))}
            </button>
          )}

          <RadarStrip venue={venue} radar={nowcast?.radar ?? null} timeZone={timeZone} dist={dist} onOpen={() => onRadar(nowcast?.radar?.scanAt ?? null)} short />
          <MarineLine venue={venue} />
        </>
      )}
    </PageShell>
  )

  /* ------------------------------------------------------ ONE page (Addendum 5, F5) */
  const forecasts = forecastsWord(todays)
  const dayHiOne = dayTemps.length === 0 ? null : Math.max(...dayTemps)
  const dayLoOne = dayTemps.length === 0 ? null : Math.min(...dayTemps)
  /* Plain words first (docs/ux-rules.md 19): the rain, else the fog, under the numbers' headline. */
  const plainNow = fr.rainLine ?? fr.fog?.line ?? null
  const atHour = (() => {
    if (hourAt === null) return null
    const t = new Date(hourAt + 1_800_000)
    const c = skyAt(t, null)
    const h = state?.hours.find((x) => Math.abs(x.at.getTime() - t.getTime()) <= 1_800_000) ?? null
    const w = windWords(windAt(wx, t, obs, now), units.wind)
    return {
      temp: at(wx, 'temperature_2m', t),
      word: c?.word ?? null,
      /* Addendum 6, G8: through src/core/fogRisk.ts fogWords: "Fog now" only when seen. */
      line: [fogWords(fr.fogAt(t)), h === null || h.rain.chance === null ? null : `rain ${Math.round(h.rain.chance * 100)}%`, w === null ? null : `wind ${w}`].filter((x) => x !== null).join(' · ') || 'the forecast did not say more',
    }
  })()
  const onePage = (
    <PageShell
      kind="wpage wpage--one"
      title="Weather"
      sub={`${placeName} · ${hourAt === null ? 'now' : whenWords(hourAt)}`}
      /* SIMPLE-8b (decided 10 Dec): the spot name changes the spot here too (the fog door and an hour open this page). */
      onSub={onSpot}
      ground={ground}
      backdrop={live === null ? null : <LiveSkyDraw sky={live} />}
      onBack={onBack}
      onMap={onMap}
      inner={{ open: view !== 'main', close: () => setView('main') }}
      how={how}
      footNote="Forecasts can be wrong · look first"
      foot={
        forecasts === null || state === null ? <span /> : (
          <button type="button" className="dpage__link" data-forecasts onClick={() => setView('models')}>
            {forecasts} ›
          </button>
        )
      }
    >
      {view !== 'main' && state !== null ? (
        view === 'models' ? <ModelsPage state={state} venue={venue} timeZone={timeZone} units={units} at={now} risk={null} /> : <DaysPage state={state} venue={venue} timeZone={timeZone} units={units} risk={null} />
      ) : (
        <>
          {alerts.slice(0, 1).map((a) => (
            <details key={a.event + a.headline} className="wpage__alert">
              <summary>
                {a.event}
                {a.ends === null ? '' : ` · until ${clock(a.ends)}`} ›
              </summary>
              <p>{a.headline}</p>
              <p>{a.sender}, as issued.</p>
            </details>
          ))}
          {atHour === null ? (
            <section className="wpage__head" data-weather-head>
              <div className="wpage__top">
                <p className="wpage__temp num" role="status" data-shared="temp" data-value={temp === null ? '' : deg(temp)}>
                  {temp === null ? (wx === null ? '…' : '—') : deg(temp)}
                </p>
                <div className="wpage__side">
                  <p className="wpage__cond" data-condition>{condLine ?? '—'}</p>
                  <p className="wpage__line num">
                    feels {deg(feels)} · H {deg(dayHiOne)} L {deg(dayLoOne)}
                  </p>
                </div>
              </div>
              {plainNow === null ? null : (
                <p className="wpage__words" data-fog-rain={plainNow}>
                  {plainNow}
                </p>
              )}
            </section>
          ) : (
            <section className="wpage__head" data-weather-head data-weather-at={String(hourAt)}>
              <div className="wpage__top">
                <p className="wpage__temp num" role="status">
                  {atHour.temp === null ? '—' : deg(atHour.temp)}
                </p>
                <div className="wpage__side">
                  <p className="wpage__cond">{atHour.word ?? '—'}</p>
                  <p className="wpage__line num">{whenWords(hourAt as number)}</p>
                </div>
              </div>
              <p className="wpage__words">{atHour.line}</p>
              <button type="button" className="tipage__btn wpage__back" onClick={() => setHourAt(null)}>
                Back to now
              </button>
            </section>
          )}

          <ol className="hstrip wpage__hours">
            {cells.map((c) => {
              if (c.kind === 'sun') {
                return (
                  <li key={`sun${c.at.getTime()}`} className="hstrip__step hstrip__step--sun">
                    <span className="hstrip__at">{clock(c.at).replace(/ [AP]M$/, '')}</span>
                    <SkyIconSvg icon="sun" className="hstrip__icon" />
                    <span className="hstrip__t">{c.word === 'sunset' ? 'set' : 'rise'}</span>
                  </li>
                )
              }
              const t = new Date(c.at.getTime() + 1_800_000)
              const cc = skyAt(t, null)
              return (
                <li key={c.at.getTime()} className="hstrip__step">
                  <span className="hstrip__at">{c.at.getTime() <= now.getTime() ? 'Now' : formatShortHour(c.at, timeZone)}</span>
                  {cc === null ? <span className="hstrip__icon">—</span> : <SkyIconSvg icon={cc.icon} className="hstrip__icon" />}
                  <span className="hstrip__t">{c.at.getTime() <= now.getTime() ? deg(temp) : deg(at(wx, 'temperature_2m', t))}</span>
                </li>
              )
            })}
          </ol>

          <WeatherDayChart ref={chartRef} hours={dayHours} now={now} timeZone={timeZone} temp={deg} fog={dayFog} focus={focus === 'fog'} />

          <ul className="wtiles">
            {tiles.map((t) => (
              <li key={t.k} className={`wtile wtile--${t.k}`}>
                <span className="wtile__label">{t.label}</span>
                <span className="wtile__big num">{t.big}</span>
                <span className="wtile__line">{t.line}</span>
              </li>
            ))}
          </ul>

          {state === null ? (
            <p className="wpage__note">{reason === null ? 'Asking six forecast models about here…' : `No 7 days: ${reason}.`}</p>
          ) : (
            <button type="button" className="wweek" onClick={() => setView('days')}>
              <span className="wweek__head">7 days</span>
              {state.days.map((d) => (
                <span key={d.date} className="wweek__day">
                  <span className="wweek__name">{d.date === today ? 'Today' : new Date(`${d.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })}</span>
                  <SkyGlyph icon={dayIcon(d)} size={16} />
                  <span className="wweek__rain num">{d.rainChance === null || d.rainChance < 0.1 ? '' : `${Math.round(d.rainChance * 100)}%`}</span>
                  <span className="wweek__lo num">{deg(d.lo)}</span>
                  <span className="wweek__bar" aria-hidden="true">
                    {d.lo === null || d.hi === null ? null : <i className="wweek__fill" style={{ left: x(d.lo), right: `calc(100% - ${x(d.hi)})` }} />}
                  </span>
                  <span className="wweek__hi num">{deg(d.hi)}</span>
                </span>
              ))}
            </button>
          )}

          <RadarStrip venue={venue} radar={nowcast?.radar ?? null} timeZone={timeZone} dist={dist} onOpen={() => onRadar(nowcast?.radar?.scanAt ?? null)} short />
          <MarineLine venue={venue} />
        </>
      )}
    </PageShell>
  )
  /* H1.1: the Just-weather home is its own layout below, F5 or not. */
  if (!WEATHER_TWO_PAGES && layout !== 'home') return onePage
  if (more && layout !== 'home') return oldPage

  /* ------------------------------------------------------ the tap-in page (board Page_Weather) */
  const start = hourAt ?? Math.floor(now.getTime() / 3_600_000) * 3_600_000
  const chartHours: ChartHour[] = Array.from({ length: CHART_HOURS + 1 }, (_, i) => {
    const t = new Date(start + i * 3_600_000)
    const h = state?.hours.find((x) => Math.abs(x.at.getTime() - t.getTime()) <= 1_800_000) ?? null
    return { at: t, tempC: i === 0 && hourAt === null ? temp : at(wx, 'temperature_2m', t), rain: h === null ? null : h.rain.chance }
  })
  const word = (k: string) => tiles.find((t) => t.k === k)
  const rows: TapInRow[] = (['rain', 'cloud', 'humidity', 'uv'] as const).flatMap((k) => {
    const t = word(k)
    return t === undefined ? [] : [{ label: k === 'cloud' ? 'Clouds' : t.label, value: t.big, detail: t.line }]
  })
  const dayHi = dayTemps.length === 0 ? null : Math.max(...dayTemps)
  const dayLo = dayTemps.length === 0 ? null : Math.min(...dayTemps)
  /* Plain words first (docs/ux-rules.md 19): the rain, else the fog, ahead of the numbers. */
  const nowWords = fr.rainLine ?? fr.fog?.line ?? null
  const hero = ((): NonNullable<TapInPageProps['hero']> => {
    if (hourAt === null) {
      return {
        eyebrow: 'Now',
        value: temp === null ? (wx === null ? '…' : '—') : `${deg(temp)}${cond === null ? '' : ` ${cond.word}`}`,
        sub: `${nowWords === null ? '' : `${nowWords} · `}High ${deg(dayHi)} · low ${deg(dayLo)} · feels ${deg(feels)}`,
        shared: { key: 'temp', value: temp === null ? '' : deg(temp) },
        subData: nowWords === null ? undefined : { 'data-fog-rain': nowWords },
      }
    }
    const t = new Date(hourAt + 1_800_000)
    const tc = at(wx, 'temperature_2m', t)
    const c = skyAt(t, null)
    const h = state?.hours.find((x) => Math.abs(x.at.getTime() - t.getTime()) <= 1_800_000) ?? null
    const fog = fr.fogAt(t)
    const w = windWords(windAt(wx, t, obs, now), units.wind)
    return {
      eyebrow: whenWords(hourAt),
      value: tc === null ? '—' : `${deg(tc)}${c === null ? '' : ` ${c.word}`}`,
      sub: [/* Addendum 6, G8: through src/core/fogRisk.ts fogWords: "Fog now" only when seen. */ fog?.level === 'high' ? fogWords(fog) : null, h === null || h.rain.chance === null ? null : `rain ${Math.round(h.rain.chance * 100)}%`, w === null ? null : `wind ${w}`].filter((x) => x !== null).join(' · ') || 'the forecast did not say more',
      shared: undefined,
      subData: { 'data-weather-at': String(hourAt) },
    }
  })()
  if (layout === 'home') {
    const hour0 = Math.floor(now.getTime() / 3_600_000) * 3_600_000
    const hours48 = Array.from({ length: 48 }, (_, i) => hour0 + i * 3_600_000)
    return (
      <div className="wpage wpage--home" data-weather-home>
        <div className="wpage__top">
          <p className="wpage__temp num" role="status" data-shared="temp" data-value={temp === null ? '' : deg(temp)}>
            {temp === null ? (wx === null ? '…' : '—') : deg(temp)}
          </p>
          <div className="wpage__side">
            <p className="wpage__cond" data-condition>{condLine ?? '—'}</p>
            <p className="wpage__line num">
              feels {deg(feels)} · H {deg(dayHi)} L {deg(dayLo)}
            </p>
            {(plain ?? nowWords) === null ? null : (
              <p className="wpage__plain" data-fog-rain={plain ?? nowWords ?? ''}>
                {plain ?? nowWords}
              </p>
            )}
          </div>
        </div>
        {alertSlot}
        <ol className="hstrip wpage__hours wpage__hours--48" aria-label="The next 48 hours">
          {hours48.map((h) => {
            const t = new Date(h + 1_800_000)
            const cc = skyAt(t, null)
            const isNow = h <= now.getTime()
            return (
              <li key={h} className="hstrip__step">
                <button type="button" className="wpage__hour" onClick={() => onHour?.(isNow ? undefined : h)} aria-label={`${isNow ? 'Now' : whenWords(h)}: open the Weather page`}>
                  <span className="hstrip__at">{isNow ? 'Now' : formatShortHour(new Date(h), timeZone)}</span>
                  {cc === null ? <span className="hstrip__icon">—</span> : <SkyIconSvg icon={cc.icon} className="hstrip__icon" />}
                  <span className="hstrip__t">{isNow ? deg(temp) : deg(at(wx, 'temperature_2m', t))}</span>
                </button>
              </li>
            )
          })}
        </ol>
        {WEATHER_TWO_PAGES ? <WeatherChart hours={chartHours} timeZone={timeZone} /> : <WeatherDayChart hours={dayHours} now={now} timeZone={timeZone} temp={deg} fog={dayFog} focus={false} />}
        <ul className="wtiles">
          {tiles.map((t) => (
            <li key={t.k} className={`wtile wtile--${t.k}`}>
              <span className="wtile__label">{t.label}</span>
              <span className="wtile__big num">{t.big}</span>
              <span className="wtile__line">{t.line}</span>
            </li>
          ))}
        </ul>
        {state === null ? (
          <p className="wpage__note">{reason === null ? 'Asking six forecast models about here…' : `No 7 days: ${reason}.`}</p>
        ) : (
          <button type="button" className="wweek" onClick={() => onHour?.()}>
            <span className="wweek__head">7 days · blended from {state.models.length} models</span>
            {state.days.map((d) => (
              <span key={d.date} className="wweek__day">
                <span className="wweek__name">{d.date === today ? 'Today' : new Date(`${d.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })}</span>
                <SkyGlyph icon={dayIcon(d)} size={16} />
                <span className="wweek__rain num">{d.rainChance === null || d.rainChance < 0.1 ? '' : `${Math.round(d.rainChance * 100)}%`}</span>
                <span className="wweek__lo num">{deg(d.lo)}</span>
                <span className="wweek__bar" aria-hidden="true">
                  {d.lo === null || d.hi === null ? null : <i className="wweek__fill" style={{ left: x(d.lo), right: `calc(100% - ${x(d.hi)})` }} />}
                </span>
                <span className="wweek__hi num">{deg(d.hi)}</span>
              </span>
            ))}
          </button>
        )}
        <RadarStrip venue={venue} radar={nowcast?.radar ?? null} timeZone={timeZone} dist={dist} onOpen={() => onRadar(nowcast?.radar?.scanAt ?? null)} short />
        <p className="wpage__safety">Forecasts can be wrong · look first</p>
      </div>
    )
  }
  return (
    <TapInPage
      title="Weather"
      spot={placeName}
      ground={ground}
      kind="wpage"
      onBack={onBack}
      how={how}
      safety="Forecasts can be wrong · look first"
      when={hourAt === null ? 'now' : whenWords(hourAt)}
      hero={hero}
      actions={hourAt === null ? [] : [{ label: 'Back to now', onClick: () => setHourAt(null) }]}
      chart={<WeatherChart hours={chartHours} timeZone={timeZone} />}
      rows={rows}
      onMore={() => setMore(true)}
    >
      {alerts.slice(0, 1).map((a) => (
        <details key={a.event + a.headline} className="wpage__alert">
          <summary>
            {a.event}
            {a.ends === null ? '' : ` · until ${clock(a.ends)}`} ›
          </summary>
          <p>{a.headline}</p>
          <p>{a.sender}, as issued.</p>
        </details>
      ))}
    </TapInPage>
  )
}
