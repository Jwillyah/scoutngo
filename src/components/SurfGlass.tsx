import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { getMoonIllumination, getMoonPosition, getPosition } from 'suncalc'
import type { LatLon } from '../core/geo.ts'
import type { StationObs } from '../core/nowcast.ts'
import type { SpotStats } from '../core/spotSkill.ts'
import { buoyFaceFt } from '../core/spotSkill.ts'
import { surfWords } from '../core/freshLine.ts'
import { camRows } from '../core/camRows.ts'
import { SKY_GLASS_STATES, skyGlassScene } from '../core/skyGlass.ts'
import { SURF_QUALITY_STEPS, stepWord, surfQualityStep, weekScale } from '../core/surfWeekRows.ts'
import { chartTopFt } from '../core/surfRange.ts'
import { formatShortClock, formatShortHour } from '../core/timezone.ts'
import { readingAge, wetsuitWords } from '../core/waterTemp.ts'
import { nextTurns } from '../core/tideWindow.ts'
import { heldHomeLine } from '../lib/homeLine.ts'
import { readForcedGlass } from '../lib/liveSkySetting.ts'
import { clearSurfDay, peekSurfDay } from '../lib/surfDayAsk.ts'
import { advisoryDays, dayAlertLine, weekStrip } from '../core/surfWeekStrip.ts'
import { useMarineAlerts } from '../lib/coastData.ts'
import { dayHeader, dayLight, dayTides, dayWater, lightAt, lightRows, PART_PASSED, partCards, tideAt, type ViewHourIn } from '../core/surfDayView.ts'
import { freshTrack, useFreshnessClock } from '../lib/freshness.ts'
import { localDate } from '../core/moonTimes.ts'
import { wallClock } from '../core/timezone.ts'
import { SurfWeekStrip } from './SurfWeekStrip.tsx'
import { blowsTo, buoyVsForecastNow, footTicks, glassHours, summaryWords, swellRows, tabAtScroll, weekLabelFit, weekPick, windTileWords, windTurn } from '../lib/surfGlass.ts'
import { daylightAt, surfSub, surfWindow, windFromNow, windowHour } from '../lib/surfTapIn.ts'
import { fetchBriefWind, hourlyAt, type Hourly } from '../lib/tideSheetData.ts'
import { compass, metresToFeet } from '../lib/tideWords.ts'
import { formatTemperature, formatWind, type Units } from '../lib/units.ts'
import { useBuoyPage } from '../lib/useBuoyPage.ts'
import { useSurfCams } from '../lib/useSurfCams.ts'
import { callOf, seaNow, sideWord, surfNowFrom, todayRating, type SurfRead } from '../lib/useSurfNow.ts'
import { surfSeaFresh, type SurfSea } from '../lib/useSurfSea.ts'
import { MarineAlertLines } from './MarineAlertLines.tsx'
import type { WaterState } from '../lib/waterTemp.ts'
import { tideNoneWords, tideTable, type TideInfo } from '../lib/useTide.ts'
import { buoyCard, chopLine } from '../core/buoyCard.ts'
import { MODEL_TIDE_SHORT } from '../core/modelTide.ts'
import { useWaterTemp } from '../lib/waterTemp.ts'
import { BuoysBody } from './BuoysPageV2.tsx'
import { FieldReportCard } from './FieldReportCard.tsx'
import { TodayChart } from './SurfRangeChart.tsx'
import { useTodayHours } from '../lib/useTodayHours.ts'
import { readSkillBook } from '../lib/spotSkillStore.ts'
import { venueToday } from '../core/eventDay.ts'
import { PageShell } from './PageShell.tsx'
import { SkyGlass } from './SkyGlass.tsx'
import { spotKey } from '../core/spotSkill.ts'
import { BEACH_CAP } from '../core/surf.ts'
import { LEARNING_NOTE, sizeHasFeet, surfBodyWords, surfSizeNote, surfSizeWords } from '../core/surfSizeWords.ts'
import { surfWhy } from '../core/surfWhy.ts'
import { partKindWord, partRowWords } from '../core/surfReads.ts'
import { LEAN_BUOY_MAX_AGE_MS } from '../lib/surfPageData.ts'
import { SURF_EMPTY_TILES, SURF_WEEK_RANGE_CHART } from '../config/flags.ts'
import { TideCurve } from './TideCurve.tsx'
import { LineIcon } from './LineIcons.tsx'
import '../styles/weather-glass.css'
import '../styles/surf-quality.css'
import '../styles/surf-glass.css'

/*
 * THE SURF PAGE, "SKY GLASS" (SIMPLE-7, S2.3; mockup docs/mockups/simple7/
 * surf_A.png). The Weather page's drawn sky (src/core/skyGlass.ts, the one
 * engine; by day its ocean tones) and its glass cards, over the ONE surf read
 * (src/lib/useSurfNow.ts, the home's own). Top to bottom:
 *
 *   hero      the spot, the size, the 5-step quality bar, the quality word and
 *             the body height, the swell and wind line
 *   summary   one plain sentence and the week's pick; the next 24 hours as
 *             bars coloured by quality (0/1/2/3 ft, daylight shaded, now,
 *             3-hour ticks); the tide under them, high and low labelled; the
 *             colour legend
 *   7 days    the week strip and the picked day (DayView); the old range
 *             bars behind src/config/flags.ts SURF_WEEK_RANGE_CHART, off
 *   wind      the coastline (land and sea, by the beach's facing) and the
 *             arrow where the wind blows TO; the side now and its turn
 *   swell     up to three parts, the swell that matters first (the biggest
 *             heading for the beach, src/core/surfReads.ts leadSwell)
 *   buoy      the reading, "≈ X ft at this beach", against the forecast
 *   water     the temperature and the wetsuit
 *   cams      name · owner · free/paid · faces · distance ↗, one tap to the
 *             owner's site, no drawing
 *   how was it  five colours; a tap opens this phone's field report
 *
 * Every number is the read's; where it has none, a dash and the words why.
 * The colours are src/core/surfWeekRows.ts surfQualityStep's, through
 * src/styles/surf-quality.css. The old page stays behind
 * src/config/flags.ts SURF_TAPIN_PAGE; "More details ›" opens the detail
 * page as before.
 */

export interface SurfGlassProps {
  /** SIMPLE-8d-1d 1: the station the wind now leans to, named on the wind tile (src/lib/useSurfNow.ts windStation). */
  windStation?: string | null
  now: Date
  timeZone: string
  venue: LatLon
  spot: LatLon
  placeName: string
  sea: SurfSea
  stats: SpotStats
  units: Units
  station: StationObs | null
  tide: TideInfo
  how: ReactNode
  onBack: () => void
  /** What "More details ›" opens; null or absent: no such button (POLISH-3 3, src/config/flags.ts SURF_DETAIL_PAGE off). */
  onMore?: (() => void) | null
  /** The one surf read (useSurfNow); absent (tests), worked here from the same inputs. */
  read?: SurfRead
}

const SAFETY = 'Forecasts can be wrong · look first'
/* POLISH-3 3: the scroll's last line, the Weather page's own promise (src/components/WeatherGlass.tsx); the warning is SAFETY's alone. */
const SURF_PROMISE = 'No ads. No account. Your spots stay on your phone.'
const HOUR = 3_600_000
const TABS = ['Surf', 'Week', 'Cams', 'Buoys'] as const
type Tab = (typeof TABS)[number]

/* The 24 hours' picture. */
const CW = 330
const CH = 112
const PL = 18
const PB = 16
const PT = 6

function HourBars({ series, now, timeZone, spot }: { series: SurfRead['series']; now: Date; timeZone: string; spot: LatLon }) {
  const { from, to, hours } = glassHours(series, now)
  if (hours.length === 0) return <p className="sglass__none">The forecast did not say for the next hours.</p>
  const top = chartTopFt(hours.map((h) => h.ft))
  const span = to.getTime() - from.getTime()
  const x = (t: number) => PL + ((t - from.getTime()) / span) * (CW - PL)
  const y = (ft: number) => PT + (1 - Math.min(ft, top) / top) * (CH - PT - PB)
  const slot = (CW - PL) / 24
  const day = daylightAt(spot)
  /* Daylight, hour by hour, as runs: the stretches shaded. */
  const lit: { a: number; b: number }[] = []
  for (let t = from.getTime(); t < to.getTime(); t += HOUR) {
    if (!day(new Date(t + HOUR / 2))) continue
    const last = lit.at(-1)
    if (last !== undefined && last.b === t) last.b = t + HOUR
    else lit.push({ a: t, b: t + HOUR })
  }
  const ticks = [0, 3, 6, 9, 12, 15, 18, 21].map((k) => new Date(Math.ceil(now.getTime() / HOUR) * HOUR + k * HOUR)).filter((t) => t.getTime() < to.getTime())
  const nowX = x(now.getTime())
  return (
    <svg className="sglass__hours" viewBox={`0 0 ${CW} ${CH}`} role="img" aria-label="The next 24 hours of surf, one bar an hour, coloured by quality; daylight shaded" data-surf-bars>
      {lit.map((r) => (
        <rect key={r.a} className="sglass__day" x={x(r.a)} y={PT} width={x(r.b) - x(r.a)} height={CH - PT - PB} data-daylight />
      ))}
      {footTicks(top).map((ft) => (
        <g key={ft}>
          <line className="sglass__grid" x1={PL} x2={CW} y1={y(ft)} y2={y(ft)} />
          <text className="sglass__axis" x={PL - 4} y={y(ft) + 3} textAnchor="end" data-ytick={ft}>
            {ft === top ? `${ft} ft` : ft}
          </text>
        </g>
      ))}
      {hours.map((h) => {
        const hh = Math.max(2, CH - PB - y(h.ft))
        return <rect key={h.at.getTime()} className="sglass__hbar sbars__bar" x={x(h.at.getTime() - HOUR / 2) + 1} y={CH - PB - hh} width={slot - 2} height={hh} rx={2} data-sq={h.step ?? undefined} data-bar={h.ft.toFixed(1)} />
      })}
      <line className="sglass__now" x1={nowX} x2={nowX} y1={PT} y2={CH - PB} data-now />
      <text className="sglass__axis" x={Math.max(PL, nowX)} y={CH - 3} textAnchor="start">
        now
      </text>
      {ticks.slice(1).map((t) => (
        <text key={t.getTime()} className="sglass__axis" x={x(t.getTime())} y={CH - 3} textAnchor="middle" data-xtick>
          {formatShortHour(t, timeZone)}
        </text>
      ))}
    </svg>
  )
}

/* The week's picture. */
const WW = 330
/* SIMPLE-8c, 6: ten taller (it was 136), for the day's three parts under its bar. */
const WH = 146
const WL = 22
/* SIMPLE-8, 3.2: three lines under each day (the day, the size, the quality word); SIMPLE-8c, 6: and the parts' strip above them. */
const WB = 54
/* SIMPLE-8c, 6: the AM / midday / PM marks under each bar: their height, the gap between, and their inset from the column's sides. */
const PART_H = 4
const PART_GAP = 2
const PART_INSET = 5
/* SIMPLE-8, 3.2: a thin rounded bar, this share of its column. */
const WEEK_BAR_SHARE = 0.26
/* SIMPLE-8, 3.2: the quality word's room is its column less this (today's outline sits 1.5 inside the column). */
const WEEK_WORD_INSET = 4
/* The size labels' font size in the drawing's units (surf-glass.css .sglass__wsize, 10px; the drawing is drawn about 1:1). */
const WEEK_SIZE_PX = 10

function WeekRange({ week, picked = null }: { week: SurfRead['week']; picked?: string | null }) {
  const scale = weekScale(week.map((d) => d.call?.highFt ?? null))
  const pick = summaryPick(week)
  const col = (WW - WL) / Math.max(1, week.length)
  const y = (ft: number) => 6 + (1 - Math.min(ft, scale.topFt) / scale.topFt) * (WH - WB - 6)
  /* SIMPLE-7b, item 2: a size label wider than its column is squeezed into it (src/lib/surfGlass.ts weekLabelFit), never run into the next. */
  const sizeFit = (text: string) => {
    const fit = weekLabelFit(text, col, WEEK_SIZE_PX)
    return fit === null ? {} : { textLength: fit, lengthAdjust: 'spacingAndGlyphs' as const }
  }
  /* SIMPLE-8, 3.2: the quality word ("Poor–fair", "Very poor") kept WEEK_WORD_INSET inside its column, clear of today's outline and of the next day's word. */
  const wordFit = (text: string) => {
    const fit = weekLabelFit(text, col - WEEK_WORD_INSET, WEEK_SIZE_PX)
    return fit === null ? {} : { textLength: fit, lengthAdjust: 'spacingAndGlyphs' as const }
  }
  return (
    <svg className="sglass__week" viewBox={`0 0 ${WW} ${WH}`} role="img" aria-label={`Seven days, each day's likely range coloured by its best part's quality, on a scale to ${scale.topFt} ft; under each bar three marks, morning, midday and afternoon, each coloured by its own quality; today outlined`} data-week-top={scale.topFt}>
      {scale.ticks.map((t) => (
        <g key={t.ft}>
          <line className="sglass__grid" x1={WL} x2={WW} y1={y(t.ft)} y2={y(t.ft)} />
          <text className="sglass__axis" x={WL - 4} y={y(t.ft) + 3} textAnchor="end" data-ytick={t.ft}>
            {t.text}
          </text>
        </g>
      ))}
      {week.map((d, i) => {
        const cx = WL + col * i + col / 2
        const name = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${d.date}T12:00:00Z`))
        const c = d.call
        const lo = c === null ? null : y(c.lowFt)
        const hi = c === null ? null : y(c.highFt)
        /* SIMPLE-8, 3.2: a thin rounded range bar, the day's low to its high on the axis from 0, in the quality colour. */
        const bw = Math.max(6, col * WEEK_BAR_SHARE)
        const step = c === null ? null : surfQualityStep(c.quality)
        const qword = step === null ? '' : stepWord(step)
        /* SIMPLE-8c, 6: the day's three parts, each its own colour (src/core/surfDayParts.ts); a part not called is a faint mark. */
        const pw = Math.max(2, (col - 2 * PART_INSET - 2 * PART_GAP) / 3)
        const px0 = cx - col / 2 + PART_INSET
        return (
          <g key={d.date} className="sglass__wday" data-day={d.date} data-best={i === pick ? 'true' : undefined} data-picked={d.date === picked ? 'true' : undefined} opacity={c?.confidence === 'guess' ? 0.75 : 1}>
            {/* Today outlined, never filled: the whole column, bar and words. */}
            {i === 0 ? <rect className="sglass__wtoday" x={cx - col / 2 + 1.5} y={1} width={col - 3} height={WH - 2} rx={8} data-today /> : null}
            {/* SIMPLE-8d-2, 3: the day the home's strip opened the page on, outlined as today is. */}
            {d.date === picked && i !== 0 ? <rect className="sglass__wtoday" x={cx - col / 2 + 1.5} y={1} width={col - 3} height={WH - 2} rx={8} data-picked-day /> : null}
            {c === null || lo === null || hi === null ? null : <rect className="sglass__wbar" x={cx - bw / 2} y={hi} width={bw} height={Math.max(bw, lo - hi)} rx={bw / 2} data-sq={step ?? undefined} data-quality={c.quality} />}
            {/* SIMPLE-8d-2i, 6: the best day's mark is the Home strip's, an underline at the column's foot (the box is today's). */}
            {i === pick && c !== null ? <rect className="sglass__wbest" x={cx - col / 4} y={WH - 3} width={col / 2} height={2} rx={1} data-pick /> : null}
            {c === null || d.parts === undefined ? null : (
              <g data-parts={d.date} aria-hidden="true">
                {d.parts.map((pt, k) => (
                  <rect key={pt.name} className="sglass__wpart" x={px0 + k * (pw + PART_GAP)} y={WH - WB + 3} width={pw} height={PART_H} rx={1.5} data-part={pt.name} data-sq={pt.step ?? undefined} />
                ))}
              </g>
            )}
            <text className="sglass__wname" x={cx} y={WH - 30} textAnchor="middle">
              {name}
            </text>
            <text className="sglass__wsize" x={cx} y={WH - 17} textAnchor="middle" data-size {...sizeFit(c === null ? '—' : c.words.replace(/ ft$/, ''))}>
              {c === null ? '—' : c.words.replace(/ ft$/, '')}
            </text>
            <text className="sglass__wq" x={cx} y={WH - 5} textAnchor="middle" data-wq {...wordFit(qword)}>
              {qword}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/*
 * SIMPLE-8d-2, 4: ONE DAY (src/core/surfDayView.ts; built from the batch's
 * words, the mockup surfday.png is not in the repo). The week strip on top
 * (the home's own, src/components/SurfWeekStrip.tsx; a tap picks the day),
 * the day's header, its three part cards, its hours as bars with each hour's
 * wind under it, and one time cursor: a tap or a drag across the hours
 * (touch-action pan-y: an up or down drag is still the page's scroll) reads
 * that hour's size, quality and wind out. At the foot the forecast's run.
 */
/* One hour's tide on the day view's tide row: a dot at its height between the day's low and high. */
function TideCell({ ft, lo, hi }: { ft: number | null; lo: number; hi: number }) {
  return <span className="sglass__dtide" data-tide-cell={ft === null ? '' : ft.toFixed(1)}>{ft === null ? null : <i style={{ bottom: `${(((ft - lo) / Math.max(0.1, hi - lo)) * 80).toFixed(0)}%` }} />}</span>
}

interface DayViewProps {
  week: SurfRead['week']
  series: SurfRead['series']
  day: string
  onDay: (date: string) => void
  timeZone: string
  units: Units
  /* SIMPLE-8d-2b, 4: the day's tiles and the rows the cursor moves. */
  now: Date
  sea: SurfSea
  tide: TideInfo
  water: WaterState
  spot: LatLon
  /** The hour the cursor starts on (an index into the day's hours); none: no hour picked. Tests set it. */
  startCursor?: number | null
}
export function DayView({ week, series, day, onDay, timeZone, units, now, sea, tide, water, spot, startCursor = null }: DayViewProps) {
  /* POLISH-3 1: the NWS water alerts in force on the picked day are said here, the day sheet (the strip no longer marks them); the same kept answer the page's alert lines read. */
  const marineAlerts = useMarineAlerts(spot)
  const advisories = useMemo(() => advisoryDays((marineAlerts ?? []).map((a) => ({ event: a.event, onset: a.onset ?? null, ends: a.ends })), week.map((d) => d.date), now, timeZone), [marineAlerts, week, now, timeZone])
  /* POLISH-3 2: each day's wind arrow, against the beach the read is for. */
  const strip = useMemo(() => weekStrip(week.map((d) => ({ date: d.date, call: d.call, centerFt: d.hour?.centerFt ?? null, parts: d.parts, windFromDeg: d.hour?.windFromDeg ?? null })), advisories, sea.facing ?? null), [week, advisories, sea.facing])
  const dayIndex = Math.max(0, week.findIndex((d) => d.date === day))
  const picked = week[dayIndex]
  const hours: ViewHourIn[] = series.flatMap((h) => {
    const n = wallClock(h.at, timeZone)?.hour ?? null
    if (n === null || n < 5 || n > 20 || localDate(h.at, timeZone) !== picked?.date) return []
    const c = callOf(h, dayIndex)
    return [{ at: h.at, hour: n, centerFt: h.centerFt, windKt: h.windKt, call: c === null ? null : { words: c.words, quality: c.quality } }]
  })
  const [cursor, setCursor] = useState<number | null>(startCursor)
  const barsRef = useRef<HTMLDivElement | null>(null)
  const pickAt = (clientX: number) => {
    const el = barsRef.current
    if (el === null || hours.length === 0) return
    const r = el.getBoundingClientRect()
    setCursor(Math.max(0, Math.min(hours.length - 1, Math.floor(((clientX - r.left) / Math.max(1, r.width)) * hours.length))))
  }
  if (picked === undefined) return null
  const dayNws = dayAlertLine(strip.days[dayIndex]?.advisories ?? [])
  const name = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${picked.date}T12:00:00Z`))
  const top = chartTopFt(hours.map((h) => h.centerFt))
  const cur = cursor === null ? null : (hours[cursor] ?? null)
  const wind = (kt: number | null) => (kt === null ? '—' : formatWind(kt * 0.514444, units.wind).replace(/ (kt|mph|km\/h|m\/s)$/, ''))
  /*
   * SIMPLE-8d-2b, 4 (Jwilly, 21 Dec): the picked day's Swell / Tide / Water / Light. The swell is the page's
   * own seaNow and swellRows, read now on today and at the day's midday hour on any other; the tide the day's
   * highs and lows; the water today's reading only; the light src/core/lastLight.ts's first and last light.
   */
  const isToday = dayIndex === 0
  const swellAt = isToday ? now : (hours.find((h) => h.hour === 12)?.at ?? hours[0]?.at ?? null)
  const dayLead = swellAt === null ? null : (swellRows(seaNow(sea, swellAt, null).parts, sea.facing)[0] ?? null)
  /* TIDES-1 4: the one selector; a model tide's turns are times only, its heights never a depth. */
  const table = tideTable(tide)
  const turns = table === null ? [] : dayTides(table.extremes, picked.date, timeZone)
  const curve = table === null ? [] : table.curve
  const wat = dayWater(water.status === 'ok' ? water.reading.c : null, isToday)
  const light = dayLight(picked.date, spot.lat, spot.lon, timeZone)
  const clock = (d: Date | null) => (d === null ? '—' : formatShortClock(d, timeZone))
  /* One cursor; every row reads it: the wind under each bar, the tide's height at the hour, where it sits in the day's light. */
  const tideFt = hours.map((h) => tideAt(curve, h.at))
  const known = tideFt.filter((v): v is number => v !== null)
  const tLo = known.length === 0 ? 0 : Math.min(...known)
  const tHi = known.length === 0 ? 1 : Math.max(...known)
  const lit = hours.map((h) => lightAt(light, h.at))
  const curTide = cursor === null || table?.model === true ? null : (tideFt[cursor] ?? null)
  const curLight = cursor === null ? null : (lit[cursor] ?? null)
  const curHour = cur === null ? '' : formatShortHour(new Date(cur.at.getTime() - HOUR / 2), timeZone)
  return (
    <div className="sglass__dayview" data-day-view={picked.date}>
      <SurfWeekStrip strip={strip} onDay={onDay} picked={picked.date} />
      <p className="sglass__dayhead" data-day-head>
        {/* SIMPLE-8d-2h, 4: today's rating is the home chip's (todayRating), the hour now's call. */}
        {dayHeader(dayIndex === 0 ? 'Today' : name, picked.call?.words ?? null, hours, dayIndex === 0 ? todayRating(week) : null)}
      </p>
      {/* POLISH-3 1: the NWS's own name for each water alert in force that day; none seen, nothing said (never "clear"). */}
      {dayNws === null ? null : (
        <p className="sglass__dnws" data-day-nws role="note">
          {dayNws}
        </p>
      )}
      <div className="sglass__dparts">
        {partCards(hours, isToday ? (wallClock(now, timeZone)?.hour ?? null) : null).map((p) => (
          <div key={p.name} className="sglass__dpart" data-part-card={p.name} data-part-passed={p.word === PART_PASSED ? '' : undefined}>
            <span className="sglass__dpname">{p.name}</span>
            <b className="sglass__dpword" data-sq={p.step ?? undefined}>
              {p.word}
            </b>
            <span className="sglass__dpsize num">{p.size}</span>
          </div>
        ))}
      </div>
      {hours.length === 0 ? (
        <p className="sglass__none">The forecast did not say for this day's hours.</p>
      ) : (
        <>
          <p className="sglass__dcursor num" data-day-cursor aria-live="polite">
            {cur === null ? `Each hour's size, and its wind in ${units.wind} under it · tap or drag across` : [`${formatShortHour(new Date(cur.at.getTime() - HOUR / 2), timeZone)} · ${cur.call?.words ?? '—'} · ${cur.call?.quality ?? 'not called'} · wind ${wind(cur.windKt)}${cur.windKt === null ? '' : ` ${units.wind}`}`, curTide === null ? null : `tide ${curTide.toFixed(1)} ft`, curLight?.words ?? null].filter((x) => x !== null).join(' · ')}
          </p>
          <div
            className="sglass__dbars"
            ref={barsRef}
            data-day-bars
            role="img"
            aria-label={`${name}'s hours, 5 AM to 8 PM, each bar its size in its quality colour, its wind under it`}
            onPointerDown={(e) => pickAt(e.clientX)}
            onPointerMove={(e) => {
              if (e.buttons !== 0 || e.pointerType !== 'mouse') pickAt(e.clientX)
            }}
          >
            {hours.map((h, i) => (
              <span key={h.at.getTime()} className="sglass__dcol" data-on={i === cursor ? 'true' : undefined}>
                <span className="sglass__dbarbox">
                  <i className="sglass__dbar" data-sq={h.call === null ? undefined : (surfQualityStep(h.call.quality) ?? undefined)} style={{ height: `${Math.max(6, Math.min(100, (h.centerFt / top) * 100)).toFixed(0)}%` }} />
                </span>
                <span className="sglass__dwind num" data-wind-cell>{wind(h.windKt)}</span>
                {curve.length === 0 ? null : <TideCell ft={tideFt[i] ?? null} lo={tLo} hi={tHi} />}
                <span className="sglass__dlight" data-light-cell={(lit[i]?.words ?? '').replace(/ /g, '-')} />
                <span className="sglass__dhour">{h.hour % 3 === 0 ? formatShortHour(new Date(h.at.getTime() - HOUR / 2), timeZone) : ''}</span>
              </span>
            ))}
          </div>
        </>
      )}
      <div className="sglass__dtiles" data-day-tiles={picked.date}>
        <div className="sglass__dtile" data-day-tile="swell">
          <span className="sglass__dtname">Swell</span>
          {dayLead === null ? (
            <>
              <b className="num">—</b>
              <span className="sglass__dtsmall">the forecast did not say</span>
            </>
          ) : (
            <>
              <b className="num">{dayLead.ft.toFixed(1)} ft</b>
              <span className="sglass__dtsmall">{[dayLead.periodS === null ? null : `${Math.round(dayLead.periodS)} s`, dayLead.fromDeg === null ? null : compass(dayLead.fromDeg)].filter((x) => x !== null).join(' ') || '—'}</span>
            </>
          )}
        </div>
        <div className="sglass__dtile" data-day-tile="tide">
          <span className="sglass__dtname">Tide</span>
          {table === null ? (
            <span className="sglass__dtsmall">{tideNoneWords(tide, { waiting: 'Asking for the tide…', reason: false })}</span>
          ) : turns.length === 0 ? (
            <span className="sglass__dtsmall">past NOAA’s table for this day</span>
          ) : (
            turns.map((t) => (
              <span key={t.at.getTime()} className="sglass__dtsmall num" data-tide-turn={t.kind}>
                {`${t.kind === 'high' ? 'High' : 'Low'} ${clock(t.at)}${table.model ? '' : ` · ${t.feet.toFixed(1)} ft`}`}
              </span>
            ))
          )}
          {table?.model === true ? <span className="sglass__dtsmall" data-tide-model>{MODEL_TIDE_SHORT}</span> : null}
          {curTide === null ? null : (
            <span className="sglass__dtsmall sglass__dtat num" data-tide-at>
              {`${curHour}: ${curTide.toFixed(1)} ft`}
            </span>
          )}
        </div>
        <div className="sglass__dtile" data-day-tile="water">
          <span className="sglass__dtname">Water</span>
          <b className="num">{wat.c === null ? '—' : formatTemperature(wat.c, units.temperature).replace(/°[FC]$/, '°')}</b>
          <span className="sglass__dtsmall">{wat.c === null ? wat.words : (wetsuitWords(wat.c) ?? '')}</span>
        </div>
        <div className="sglass__dtile" data-day-tile="light">
          <span className="sglass__dtname">Light</span>
          {/* POLISH-3 3 ("sunrise / 7:14a" wrapped): one line per event, its word and its time held together. */}
          {lightRows(light).map((r) => (
            <span key={r.word} className="sglass__dtsmall sglass__dtrow num" data-light-row={r.word}>
              {`${r.word} ${clock(r.at)}`}
            </span>
          ))}
          {curLight === null ? null : (
            <span className="sglass__dtlight" role="img" aria-label={`${curHour}, ${curLight.words}`} data-light-at={curLight.share.toFixed(2)}>
              <i style={{ left: `${(curLight.share * 100).toFixed(0)}%` }} />
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

/* SIMPLE-8d-2, 4: the week card opens with the day view (the strip on top, then the day); SIMPLE-8d-2c 1: the range chart under it only with SURF_WEEK_RANGE_CHART. */
const WEEK_AS_DAY_VIEW = true

/* The week's pick (bestWeekDay), as an index. */
const summaryPick = (week: SurfRead['week']): number | null => weekPick(week)?.index ?? null

/* The coastline and the wind's arrow (SIMPLE-8, 4.12: the Wind page's At the beach card draws the same). */
export function WindArt({ facing, fromDeg, calm = false }: { facing: number | null; fromDeg: number | null; calm?: boolean }) {
  const clip = useId().replace(/:/g, '')
  const to = fromDeg === null ? null : blowsTo(fromDeg)
  const dir = (deg: number, r: number) => ({ x: 50 + Math.sin((deg * Math.PI) / 180) * r, y: 40 - Math.cos((deg * Math.PI) / 180) * r })
  const sea = facing === null ? null : dir(facing, 26)
  const land = facing === null ? null : dir(facing + 180, 26)
  return (
    <svg className="sglass__windart" viewBox="0 0 100 80" role="img" aria-label={`${facing === null ? 'The beach’s facing is not known: no coastline drawn' : `Land and sea at this beach, the sea to the ${compass(facing)}`}${to === null ? (calm ? '; calm' : '') : `; the wind blows toward the ${compass(to)}`}`} data-wind-to={to === null ? '' : Math.round(to)} data-facing={facing === null ? '' : Math.round(facing)}>
      <defs>
        <clipPath id={clip}>
          <rect x="0" y="0" width="100" height="80" rx="8" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect className={facing === null ? 'sglass__seaplain' : 'sglass__land'} x="0" y="0" width="100" height="80" />
        {/* The sea: the half beyond the shore line, the way the beach faces (the rectangle drawn for a beach facing east, turned). */}
        {facing === null ? null : <rect className="sglass__sea" x="50" y="-60" width="120" height="200" transform={`rotate(${facing - 90} 50 40)`} data-sea />}
      </g>
      {land === null || sea === null ? null : (
        <>
          <text className="sglass__lslabel" x={Math.min(88, Math.max(12, land.x))} y={Math.min(74, Math.max(10, land.y + 22))} textAnchor="middle">
            land
          </text>
          <text className="sglass__lslabel" x={Math.min(88, Math.max(12, sea.x))} y={Math.min(74, Math.max(10, sea.y + 22))} textAnchor="middle">
            sea
          </text>
        </>
      )}
      <text className="sglass__n" x="50" y="10" textAnchor="middle">
        N
      </text>
      {/* SIMPLE-8, 1.2: calm with no direction (under 3 kt): the calm circle, never an arrow pointing nowhere. */}
      {to === null && calm ? <circle className="sglass__calm" cx="50" cy="40" r="7" data-calm /> : null}
      {to === null ? null : (
        <g transform={`rotate(${to} 50 40)`} data-arrow>
          <line className="sglass__arrow" x1="50" y1="62" x2="50" y2="22" />
          <path className="sglass__arrowhead" d="M50 16 L44 27 L56 27 Z" />
        </g>
      )}
    </svg>
  )
}

/* A part's arrow: the way it goes. */
function PartArrow({ fromDeg }: { fromDeg: number }) {
  return (
    <svg className="sglass__parrow" viewBox="-8 -8 16 16" aria-label={`from ${compass(fromDeg)}`}>
      <path d="M0 6 L0 -6 M-3.5 -2.5 L0 -6 L3.5 -2.5" transform={`rotate(${blowsTo(fromDeg)})`} data-to={Math.round(blowsTo(fromDeg))} />
    </svg>
  )
}

export function SurfGlass({ now, timeZone, spot, placeName, sea, stats, units, station, tide, how, onBack, onMore = null, read: given, windStation = null }: SurfGlassProps) {
  const [view, setView] = useState<'main' | 'buoys' | 'report'>('main')
  /* SIMPLE-8d-2, 3: the day a tap on the home's "This week" strip asked for (src/lib/surfDayAsk.ts); null: today. */
  const [askedDay] = useState(() => peekSurfDay())
  const [tab, setTab] = useState<Tab>(askedDay === null ? 'Surf' : 'Week')
  /* SIMPLE-8d-2, 4: the day the page shows below the week; today until one is picked. */
  const [day, setDay] = useState<string | null>(askedDay)
  /* SIMPLE-8d-2b, 4: the forecast's fetch time, the sea's own freshness track (src/lib/useSurfSea.ts watchSurfSea dataAt). */
  useFreshnessClock()
  const seaAt = freshTrack(surfSeaFresh(spot))?.dataAt ?? null
  const worked = useMemo(() => (given === undefined ? surfNowFrom(sea, stats, now, timeZone, station) : null), [given, sea, stats, now, timeZone, station])
  const read = given ?? (worked as SurfRead)
  /* POLISH-3 3: the detail page's Today chart, its hours from the one worker (src/lib/useTodayHours.ts), the dots this phone's checks here today and the buoy now. */
  const todayHours = useTodayHours(sea, stats, now, timeZone, station)
  const kept = readSkillBook()[spotKey(spot)]?.samples ?? []
  const miles = units.distance === 'ft'
  const water = useWaterTemp(spot)
  /* SIMPLE-8, 1.3: the cams' distances from the spot the page reads, never the phone's place (8 Dec, Sandbridge: its own cam said "11 mi"). */
  const cams = useSurfCams(spot, true)
  /*
   * SIMPLE-8, 4.13: the Buoys tab reads the surf spot the header calls (`spot`, its listed facing), not the
   * venue: 9 Dec 8:32 the header said North End's 1–2 ft (facing 100°) while this tab worked the same 44099
   * reading at the venue's map-tile facing, about 345° (the bay side), to "≈ 0.2 ft at this beach". Two beaches.
   */
  const buoyPage = useBuoyPage(spot, view === 'buoys')
  const weekRef = useRef<HTMLElement | null>(null)
  const camsRef = useRef<HTMLElement | null>(null)
  const topRef = useRef<HTMLElement | null>(null)

  /* ------------------------------------------------ the sky behind (the one engine, ocean tones by day) */
  const [wx, setWx] = useState<Hourly | null>(null)
  useEffect(() => {
    let live = true
    void fetchBriefWind(spot).then((w) => live && setWx(w), () => undefined)
    return () => {
      live = false
    }
  }, [spot.lat, spot.lon]) // eslint-disable-line react-hooks/exhaustive-deps
  const minute = Math.floor(now.getTime() / 60_000)
  const windFrom = windFromNow(sea, now, station)
  const scene = useMemo(() => {
    const forced = readForcedGlass()
    if (forced !== null && forced in SKY_GLASS_STATES) return skyGlassScene({ ...SKY_GLASS_STATES[forced as keyof typeof SKY_GLASS_STATES], ocean: true })
    const t = new Date(minute * 60_000)
    const sun = getPosition(t, spot.lat, spot.lon)
    const m = getMoonPosition(t, spot.lat, spot.lon)
    const ill = getMoonIllumination(t)
    const at = (n: string) => (wx === null ? null : hourlyAt(wx, n, t))
    const layers = [at('cloud_cover_low'), at('cloud_cover_mid'), at('cloud_cover_high')].filter((v): v is number => v !== null)
    return skyGlassScene({
      sun: { alt: sun.altitude, az: sun.azimuth },
      moon: { alt: m.altitude, az: m.azimuth, fraction: ill.fraction },
      code: at('weather_code'),
      cover: layers.length === 0 ? null : Math.max(...layers),
      fallingNow: null,
      fogSeen: false,
      wind: windFrom === null ? null : { fromDeg: windFrom, mps: (read.now?.windKt ?? 0) * 0.514444 },
      ocean: true,
    })
  }, [minute, spot.lat, spot.lon, wx, windFrom, read.now?.windKt]) // eslint-disable-line react-hooks/exhaustive-deps

  /* ------------------------------------------------ the answer */
  const head = read.now
  const call = read.week[0]?.call ?? null
  const sizeSaid = surfSizeWords(read.week[0]?.hour?.centerFt, call?.words)
  const step = surfQualityStep(call?.quality ?? null)
  /*
   * SIMPLE-8b, 1.4: the quality word says why, size and surface (src/core/surfWhy.ts, the pill's own inputs):
   * "Poor · too small, but glassy"; then the body word from the header's own centre (surfBodyWords), left out
   * when the header already says the size in words ("Ankle to knee").
   */
  const hour0 = read.week[0]?.hour ?? null
  const whyWords = hour0 === null ? null : surfWhy({ centerFt: hour0.centerFt, chop: hour0.chop, shape: hour0.shape, windKt: hour0.windKt, side: sideWord(hour0), periodS: hour0.periodS, drivingS: hour0.drivingS }).words
  /* SIMPLE-8d-1, 1.8: who the size is for; "small" said once when the why already says it. */
  const note = surfSizeNote(hour0?.centerFt)
  const noteSaid = note === LEARNING_NOTE && whyWords !== null && whyWords.includes('small') ? 'good for learning' : note
  const heroWords =
    call === null
      ? ''
      : [step === null ? call.quality : stepWord(step), whyWords ?? (call.choppy ? 'choppy' : null), sizeSaid !== null && !sizeHasFeet(sizeSaid) ? null : surfBodyWords(hour0?.centerFt, call.lowFt, call.highFt), noteSaid].filter((x) => x !== null).join(' · ')
  const sea0 = seaNow(sea, now, head?.periodS ?? null)
  const parts = swellRows(sea0.parts, sea.facing)
  const lead = parts[0] ?? null
  const swellLine = lead === null ? null : [lead.fromDeg === null ? null : compass(lead.fromDeg), /* POLISH-3 3: a wind sea is chop, by the tile's own rule (partKindWord). */ partKindWord(lead) === 'wind chop' ? 'wind chop' : 'swell', lead.periodS === null ? null : `${Math.round(lead.periodS)} s`].filter((x) => x !== null).join(' ')
  const windLine = head === null ? null : surfSub(head, sideWord(head), windFrom, units)
  const noForecast = sea.marine === null
  const why = sea.status === 'loading' ? 'Asking for the sea forecast…' : sea.facingState === 'inland' ? 'No sea here: no surf to forecast.' : "The sea forecast didn't load · retrying"

  /* ------------------------------------------------ the summary */
  const daylight = daylightAt(spot)
  const best = surfWindow(read.series, now, daylight)
  const sum = summaryWords(best, best === null ? null : windowHour(read.series, best, now), read.week, now, timeZone, read.watch?.date ?? null)
  const { from: hFrom, to: hTo } = glassHours(read.series, now)
  const table = tideTable(tide)
  const marks =
    table !== null
      ? table.extremes.filter((e) => e.at.getTime() >= hFrom.getTime() && e.at.getTime() <= hTo.getTime()).map((e) => ({ at: e.at, kind: e.kind, label: `${e.kind} ${formatShortClock(e.at, timeZone)}` }))
      : []
  const turn = table === null ? null : nextTurns(table.extremes, now).next

  /* ------------------------------------------------ the tiles */
  const wt = windTurn(read.series, now, timeZone)
  /* SIMPLE-8, 1.2: under 5 kt "Calm", never "the side not known" (src/lib/surfGlass.ts windTileWords). */
  const windSpeed = head === null || head.windKt === null ? null : `${formatWind(head.windKt * 0.514444, units.wind)}${windFrom === null ? '' : ` ${compass(windFrom)}`}`
  /* SIMPLE-8b, 1.12: and calm claims no side, "Calm · light W" (windTileWords' `side` is null under 5 kt). */
  const windWords = windTileWords(head?.windKt ?? null, windSpeed, wt.side, wt.turn, sea.facing, windFrom, windStation, wt.allDay)
  const buoy = sea.buoy?.status === 'ok' ? sea.buoy : null
  /* SIMPLE-8d-2h, 5: the one buoy-against-forecast answer the Buoys page prints too (src/lib/surfGlass.ts buoyVsForecastNow). */
  const verdict = buoyVsForecastNow({ week: read.week, series: read.series, sea }, now)
  const face = verdict?.faceFt ?? null
  const vsForecast = verdict?.word ?? null
  /* POLISH-3 0: the card leads with the sea heading for this beach; a wind sea blowing out to sea is its own line (src/core/buoyCard.ts). */
  const card = buoy === null ? null : (verdict?.card ?? buoyCard(buoy, sea.facing))
  const buoyName = buoy === null ? null : buoy.buoy.name.replace(/\s*\(\d+\)\s*$/, '').replace(/,\s*[A-Z]{2}$/, '').trim()
  const rows = cams.list === null ? [] : camRows(cams.list, cams.picked, now, miles, heldHomeLine())

  /* SIMPLE-8, 3.2: the Buoy tile's tap: the Buoys view, at the tile's buoy. */
  const [buoyFocus, setBuoyFocus] = useState<string | null>(null)
  const openBuoys = () => {
    setBuoyFocus(buoy?.buoy.id ?? null)
    setTab('Buoys')
    setView('buoys')
  }
  const go = (t: Tab) => {
    if (t === 'Buoys') setBuoyFocus(null)
    setTab(t)
    if (t === 'Buoys') setView('buoys')
    else {
      setView('main')
      const el = t === 'Week' ? weekRef.current : t === 'Cams' ? camsRef.current : topRef.current
      el?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
    }
  }

  /* SIMPLE-8d-2, 3: opened on a day from the home: the week, at once. */
  useEffect(() => {
    clearSurfDay()
    if (askedDay !== null) weekRef.current?.scrollIntoView?.({ block: 'start' })
  }, [askedDay])

  /* SIMPLE-8, 1.3: the lit tab follows the scroll (src/lib/surfGlass.ts tabAtScroll), not only the last tap. */
  useEffect(() => {
    if (view !== 'main') return
    const scroller = topRef.current?.closest('.dpage__body') ?? null
    if (!(scroller instanceof HTMLElement)) return
    let frame = 0
    const read = () => {
      frame = 0
      const viewTop = scroller.getBoundingClientRect().top
      const places = ([['Surf', topRef.current], ['Week', weekRef.current], ['Cams', camsRef.current]] as const).flatMap(([t, el]) => (el === null ? [] : [{ tab: t as Tab, top: el.getBoundingClientRect().top - viewTop }]))
      const atEnd = scroller.scrollTop > 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2
      const lit = tabAtScroll(places, scroller.clientHeight, atEnd)
      if (lit !== null) setTab(lit)
    }
    const onScroll = () => {
      if (frame === 0) frame = requestAnimationFrame(read)
    }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    read()
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      if (frame !== 0) cancelAnimationFrame(frame)
    }
  }, [view])

  const tabs = (
    <div className="sglass__tabs" role="tablist" aria-label="Surf views">
      {TABS.map((t) => (
        <button key={t} type="button" role="tab" aria-selected={tab === t} className={`sglass__tab${tab === t ? ' sglass__tab--on' : ''}`} onClick={() => go(t)}>
          {t}
        </button>
      ))}
    </div>
  )

  const body = (
    <>
      <section className="sglass__hero" ref={topRef} data-surf-hero>
        <p className="sglass__spot">{placeName}</p>
        {/* SIMPLE-8, 4.13: under a foot of face, "Flat" / "Ankle high" with no unit, the home tile's words (src/core/surfSizeWords.ts). */}
        <p className="sglass__size num" data-shared="surf" data-value={sizeSaid ?? ''}>
          {sizeSaid === null ? '—' : sizeSaid.replace(/ ft$/, '')}
          {sizeSaid === null || !sizeHasFeet(sizeSaid) ? null : <span className="sglass__unit"> ft</span>}
        </p>
        <span className="sglass__steps" role="img" aria-label={step === null ? 'Quality not known' : `Quality ${step} of 5, ${stepWord(step)}`} data-step={step ?? ''}>
          {SURF_QUALITY_STEPS.map((s) => (
            <i key={s.step} className="sglass__step" data-sq={step !== null && s.step <= step ? step : undefined} />
          ))}
        </span>
        <p className="sglass__word" data-quality={call?.quality ?? ''}>
          {noForecast ? why : call === null ? 'The forecast did not say for this hour' : heroWords}
        </p>
        {noForecast || head === null ? null : <p className="sglass__line">{[swellLine, windLine].filter((x) => x !== null).join(' · ')}</p>}
      </section>

      <section className="wglass__card sglass__card" data-sg-card="summary">
        <p className="sglass__words" data-summary>
          {noForecast ? why : sum.lead}
          {sum.pick === null || noForecast ? null : <b> {sum.pick}</b>}
          {/* SIMPLE-8c, 6: the big-swell watch said in the summary, not in small type under the week ("Big swell possible Tue · models disagree"). */}
          {read.watch === null || noForecast ? null : (
            <b className="sglass__watch" data-swell-watch={read.watch.date}>
              {read.watch.words}
            </b>
          )}
          {/* SIMPLE-8d-2c, 6.1: the marine zones' alerts within 40 km, in plain words (src/components/MarineAlertLines.tsx). */}
          <MarineAlertLines at={spot} now={now} timeZone={timeZone} units={units} className="sglass__watch" />
        </p>
        <p className="wglass__label sglass__label">Next 24 h · height and quality</p>
        <HourBars series={read.series} now={now} timeZone={timeZone} spot={spot} />
        <p className="wglass__label sglass__label">Tide</p>
        {table !== null ? (
          <TideCurve variant="chart" curve={table.curve} from={hFrom} to={hTo} timeZone={timeZone} now={now} marks={marks} label="The water level over the same 24 hours, high and low marked." />
        ) : (
          <p className="sglass__none">{tideNoneWords(tide, { waiting: 'Not in NOAA’s table yet.', reason: false })}</p>
        )}
        <ul className="sglass__legend" aria-label="The colours">
          {SURF_QUALITY_STEPS.map((s) => (
            <li key={s.step} className="sglass__key" data-sq={s.step}>
              {s.word}
            </li>
          ))}
        </ul>
      </section>

      {/* POLISH-3 3: moved from the blue detail page, the same component: today as a range, the buoy as dots on it. */}
      {noForecast ? null : (
        <section className="wglass__card sglass__card" data-sg-card="range" data-surf-range>
          <p className="wglass__label sglass__label">Today · range, not a promise</p>
          <TodayChart hours={todayHours} kept={kept} buoy={sea.buoy} facing={sea.facing} factor={sea.factor} now={now} today={venueToday(now, timeZone)} timeZone={timeZone} />
        </section>
      )}

      <section className="wglass__card sglass__card" ref={weekRef} data-sg-card="week">
        <p className="wglass__label sglass__label">7 days</p>
        {noForecast || !WEEK_AS_DAY_VIEW || read.week.length === 0 ? null : <DayView week={read.week} series={read.series} day={day ?? read.week[0].date} onDay={setDay} timeZone={timeZone} units={units} now={now} sea={sea} tide={tide} water={water} spot={spot} />}
        {/* SIMPLE-8d-2c 1: the strip replaces the range chart; kept behind src/config/flags.ts SURF_WEEK_RANGE_CHART (off). */}
        {noForecast ? <p className="sglass__none">{why}</p> : SURF_WEEK_RANGE_CHART || !WEEK_AS_DAY_VIEW || read.week.length === 0 ? <WeekRange week={read.week} picked={day ?? askedDay} /> : null}
      </section>

      <div className="sglass__tiles">
        <section className="wglass__card sglass__tile" data-sg-card="wind">
          <p className="wglass__label sglass__label sglass__tlabel">
            <LineIcon id="wind" />
            Wind
          </p>
          <WindArt facing={sea.facing} fromDeg={windFrom} calm={windWords.lead !== null} />
          <p className="sglass__tline" data-wind-lead={windWords.lead ?? ''}>
            <b>{windWords.lead ?? windSpeed ?? '—'}</b>
            {windWords.side === null ? null : <b>{` · ${windWords.side}`}</b>}
          </p>
          {/* SIMPLE-8c, 6: calm says its speed once, in the lead ("Calm · 4 kt N"); the small line only when it has more to say. */}
          {windWords.small === '' ? null : (
            <p className="sglass__small" data-wind-small>
              {windWords.small}
            </p>
          )}
        </section>

        {/* SIMPLE-8, 1.2: no parts, no Swell tile (src/config/flags.ts SURF_EMPTY_TILES): never an empty card beside the wind. */}
        {parts.length === 0 && !SURF_EMPTY_TILES ? null : (
        <section className="wglass__card sglass__tile" data-sg-card="swell">
          <p className="wglass__label sglass__label sglass__tlabel">
            <LineIcon id="wave" />
            Swell
          </p>
          {/*
           * SIMPLE-8b, 1.12 (10 Dec: the Swell tile's bottom half empty beside the Wind tile's drawing): the part
           * that drives the call leads as the tile's big number, the Buoy and Water tiles' shape, its period and
           * direction under it; the other parts follow as rows ("top line drives the call" said it before).
           */}
          {parts.length === 0 || lead === null ? (
            <p className="sglass__small">the forecast did not say</p>
          ) : (
            <>
              {/*
               * SIMPLE-8c, 6: which kind of sea leads ("groundswell", "wind chop": src/core/surfReads.ts partKindWord).
               * POLISH-3 3: the lead is the swell that matters (leadSwell), so "· drives the forecast" goes; a lead
               * that blows out to sea (no part heads for the beach) says so, as its row would.
               */}
              <p className="sglass__small" data-swell-kind={partKindWord(lead)}>
                {partRowWords(lead, sea.facing)}
              </p>
              <p className="sglass__big num" data-swell-lead>
                {lead.ft.toFixed(1)} ft
              </p>
              <p className="sglass__small sglass__plead">
                {lead.fromDeg === null ? null : <PartArrow fromDeg={lead.fromDeg} />}
                <span>{[lead.periodS === null ? null : `${Math.round(lead.periodS)} s`, lead.fromDeg === null ? null : compass(lead.fromDeg)].filter((x) => x !== null).join(' ') || '—'}</span>
              </p>
              {parts.length < 2 ? null : (
                <ul className="sglass__parts" data-swell-parts>
                  {parts.slice(1).map((p) => (
                    <li key={p.name} className="sglass__part">
                      {p.fromDeg === null ? <span className="sglass__parrow" /> : <PartArrow fromDeg={p.fromDeg} />}
                      <b className="num">{p.ft.toFixed(1)} ft</b>
                      {/* SIMPLE-8c, 6: each row says what it is: "wind chop · 4 s NE"; SIMPLE-8d-1, 1.9: from the land side, "wind chop · blowing out to sea" (src/core/surfReads.ts partRowWords). */}
                      <span data-part-kind={partKindWord(p)}>{partRowWords(p, sea.facing) !== partKindWord(p) ? partRowWords(p, sea.facing) : [partKindWord(p), [p.periodS === null ? null : `${Math.round(p.periodS)} s`, p.fromDeg === null ? null : compass(p.fromDeg)].filter((x) => x !== null).join(' ') || null].filter((x) => x !== null).join(' · ')}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
        )}

        {/* SIMPLE-8, 3.2 and 4.6: the whole Buoy tile opens Surf › Buoys at that buoy, a chevron says so. */}
        <section
          className="wglass__card sglass__tile sglass__tap"
          data-sg-card="buoy"
          role="button"
          tabIndex={0}
          aria-label={`Buoys${buoyName === null ? '' : `, at ${buoyName}`}`}
          onClick={() => openBuoys()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              openBuoys()
            }
          }}
        >
          <span className="sglass__chev" aria-hidden="true">
            ›
          </span>
          {/* SIMPLE-8b, 1.12 (10 Dec: "BUOY · CAPE HENRY" on two lines): the buoy's place is the title, the icon says buoy; no place, "Buoy". */}
          <p className="wglass__label sglass__label sglass__tlabel" data-buoy-title>
            <LineIcon id="buoy" />
            <span className="sglass__tname">{buoyName === null || buoyName === '' ? 'Buoy' : buoyName}</span>
          </p>
          {buoy === null ? (
            <p className="sglass__small">{sea.buoy === null ? 'Asking the nearest buoy…' : sea.buoy.status === 'ok' ? '' : sea.buoy.reason}</p>
          ) : (
            <>
              <p className="sglass__big num" data-buoy-raw={metresToFeet(buoy.waveM).toFixed(1)} data-buoy-lead={card === null ? '' : card.lead.ft.toFixed(1)}>
                {(card === null ? metresToFeet(buoy.waveM) : card.lead.ft).toFixed(1)} ft
              </p>
              <p className="sglass__small">{[card?.lead.periodS == null ? null : `${Math.round(card.lead.periodS)} s`, card?.lead.fromDeg == null ? null : compass(card.lead.fromDeg)].filter((x) => x !== null).join(' ')}{` · ${readingAge(buoy.at, now)}`}</p>
              {card?.chop == null ? null : (
                <p className="sglass__small" data-buoy-chop>
                  {chopLine(card.chop)}
                </p>
              )}
              <p className="sglass__small" data-buoy-faces>
                {face === null ? 'no period or direction: not set against the beach' : `≈ ${face.toFixed(1)} ft at this beach`}
              </p>
              {vsForecast === null ? null : (
                <p className={`sglass__small sglass__vs${vsForecast === 'matches the forecast' ? ' sglass__vs--ok' : ''}`} data-buoy-vs={vsForecast} data-buoy-forecast={verdict?.forecast ?? ''}>
                  {vsForecast}
                </p>
              )}
            </>
          )}
        </section>

        {/* SIMPLE-7b, item 4: no reading, no Water tile (never a lone "—"); the buoy's tile takes the row. */}
        {water.status === 'none' ? null : (
          <section className="wglass__card sglass__tile" data-sg-card="water">
            <p className="wglass__label sglass__label sglass__tlabel">
              <LineIcon id="water" />
              Water
            </p>
            {water.status === 'ok' ? <p className="sglass__big num">{formatTemperature(water.reading.c, units.temperature).replace(/°[FC]$/, '°')}</p> : null}
            <p className="sglass__small">{water.status === 'ok' ? (wetsuitWords(water.reading.c) ?? '') : 'asking…'}</p>
            {turn === null ? null : <p className="sglass__small">{`${turn.kind === 'high' ? 'High' : 'Low'} tide ${formatShortClock(turn.at, timeZone)}`}</p>}
          </section>
        )}
      </div>

      <section className="wglass__card sglass__card" ref={camsRef} data-sg-card="cams" data-surf-cams>
        <p className="wglass__label sglass__label">Cams nearby · open on owner’s site</p>
        {rows.length === 0 ? (
          <p className="sglass__none">{cams.list === null ? 'Looking for cams near this spot…' : 'No surf cam within 30 mi.'}</p>
        ) : (
          <ul className="sglass__cams">
            {rows.map((r) => (
              <li key={r.id}>
                <a className="sglass__cam" href={r.url} target="_blank" rel="noreferrer noopener" data-cam-row={r.id} onClick={() => cams.pick(r.id)}>
                  <span className="sglass__camtext">
                    <b>
                      {r.star ? <span className="scams__star" aria-label="your cam">★ </span> : null}
                      {r.name}
                    </b>
                    <span>{[r.owner.replace(/ · paid$/, ''), r.access, r.faces].filter((x) => x !== null).join(' · ')}</span>
                  </span>
                  <span className="sglass__camgo num">{r.distance} ↗</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="wglass__card sglass__card sglass__howwas" data-sg-card="report">
        <span>
          <b>How was it?</b>
          <span className="sglass__small">Tap a colour · stays on this phone</span>
        </span>
        <span className="sglass__dots">
          {SURF_QUALITY_STEPS.map((s) => (
            <button key={s.step} type="button" className="sglass__how" data-sq={s.step} aria-label={`It was ${s.word}`} onClick={() => setView('report')} />
          ))}
        </span>
      </section>

      {/* POLISH-3 3: the blue detail page is hidden (src/config/flags.ts SURF_DETAIL_PAGE); its chart is the Today card above and its buoys the Buoys tab, so no button to it. */}
      {onMore == null ? null : (
        <button type="button" className="sglass__more tipage__more" onClick={onMore}>
          More details ›
        </button>
      )}
      {/*
        SIMPLE-8d-2b, 4 (Jwilly, 21 Dec) said "Updated 9:12 AM" here (src/core/surfDayView.ts updatedLine); SIMPLE-8d-2c, 6.3
        (22 Dec): every forecast page says the one freshness line instead, PageShell's `fresh` below ("Updated 40 min ago · …").
      */}
      {/* POLISH-3 3: one disclaimer, the foot's ("Forecasts can be wrong · look first"); this line is the Weather page's promise, no second warning. */}
      <p className="wglass__promise">{SURF_PROMISE}</p>
    </>
  )

  return (
    <PageShell
      kind="dpage--surf tipage--surf wglass sglass"
      title="Surf"
      sub={`${placeName} · now`}
      ground={scene.band === 'golden' ? 'golden' : scene.band === 'day' ? 'day' : 'night'}
      backdrop={<SkyGlass scene={scene} />}
      onBack={onBack}
      inner={{
        open: view !== 'main',
        close: () => {
          setView('main')
          setTab('Surf')
        },
      }}
      how={how}
      footNote={SAFETY}
      /* SIMPLE-8d-2c, 6.3: the sea's fetch time (the older of the marine and the wind answers); SIMPLE-8d-2e: said as the wave model and the buoy whose reading this page shows. */
      fresh={{ fetchedAt: seaAt, models: [], words: surfWords(sea.marine !== null, buoyName), now, timeZone }}
    >
      {tabs}
      {view === 'buoys' ? (
        <section className="wglass__card sglass__card" data-surf-buoys>
          <BuoysBody venue={spot} placeName={placeName} timeZone={timeZone} units={units} board={buoyPage.board} onRetry={buoyPage.retry} marine={buoyPage.marine} marineFailed={buoyPage.marineFailed} facing={sea.facing ?? buoyPage.facing} focusId={buoyFocus} now={now} surf={{ week: read.week, series: read.series, sea }} />
        </section>
      ) : view === 'report' ? (
        <FieldReportCard spot={spotKey(spot)} at={spot} name={placeName} timeZone={timeZone} buoyFt={buoy !== null && now.getTime() - buoy.at.getTime() <= LEAN_BUOY_MAX_AGE_MS ? buoyFaceFt(buoy, sea.facing, BEACH_CAP) : null} now={() => Date.now()} startOpen
          onClose={() => {
            setView('main')
            setTab('Surf')
          }}
        />
      ) : (
        body
      )}
    </PageShell>
  )
}
