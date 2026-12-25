import { useEffect, useMemo, useRef, useState } from 'react'
import type { TideExtreme, TideSample } from '../core/tide.ts'
import { addDays, dayMoment, dayTurns, dayWindow, goodWindows, lightWords, sunEventsIn, turnsAhead } from '../core/tideDay.ts'
import { nightSpans } from '../core/tideCurve.ts'
import { GoodWindowsCard, DayCard, TurnsList } from './TideDayParts.tsx'
import { PageShell } from './PageShell.tsx'
import { useTideWeek, WEEK_DAYS } from '../lib/useTideWeek.ts'
import { useSurfNow } from '../lib/useSurfNow.ts'
import { daylightAt, surfRuns } from '../lib/surfTapIn.ts'
import type { LatLon } from '../core/geo.ts'
import { GLASSY_MPS } from '../core/coastFacing.ts'
import { LOW_NEAR_SUNRISE_MIN, type Morning } from '../core/glassMornings.ts'
import { localDate } from '../core/moonTimes.ts'
import { SPRING_WITHIN, tideWeek } from '../core/moonTides.ts'
import { directionAt, levelAt, STATION_LOCAL_KM } from '../core/tide.ts'
import { formatClock, formatShortClock, formatShortHour, formatShortSpan } from '../core/timezone.ts'
import { WaterTile } from './WaterLine.tsx'
import { dayRangeFeet, moonLitPercent, NOW_DOT_R, nextTurns, SCRUB_RETURN_MS, springOrNeap, SPRING_OVER, typicalRangeFeet, tideDayWindow, tideHeight, timeAtShare, untilWords } from '../core/tideWindow.ts'
import type { DetailId } from '../lib/detailTabs.ts'
import { fullDay, mirrorMornings, mirrorWords, tidePageModel } from '../lib/tidePage.ts'
import { TIDE_MORE_DETAILS, TIDE_PAGE_OLD_FIRST, TIDE_PAGE_ROWS } from '../config/flags.ts'
import { useWaterTemp } from '../lib/waterTemp.ts'
import { TapInPage } from './TapInPage.tsx'
import { TideCurve } from './TideCurve.tsx'
import { tideNoneWords, tideTable, useTide, type TideInfo } from '../lib/useTide.ts'
import { useTideSheet, type TideSheetData } from '../lib/useTideSheet.ts'
import { formatRange, formatWind, type Units } from '../lib/units.ts'
import { DCard, DetailShell } from './DetailShell.tsx'
import { saneTide } from '../core/sanity.ts'
import { stationLabel, waterOf } from '../core/tideWater.ts'
import { MODEL_TIDE_KM, MODEL_TIDE_LABEL, modelTideWords } from '../core/modelTide.ts'
import type { Provenance } from '../lib/savedForecast.ts'

/** When this phone fetched a tide table, ms; null when its answer did not say. */
const tideFetchedAt = (p: Provenance): number | null => {
  const t = p.fetchedAt === undefined ? NaN : Date.parse(p.fetchedAt)
  return Number.isNaN(t) ? null : t
}

/*
 * TIDE, v2 (Batch N, Section 2; board docs/mockups/Detail2T.png). The new
 * home's look: "<spot> · now", which way the water is going in big type, the
 * height and the next turn with its countdown; today's curve (night shaded,
 * now a dot, each turn's time and height); four tiles (next low, next high,
 * today's range with the moon, the water's temperature with the wetsuit
 * convention); the mirror mornings, a tap away as a list; the station and
 * its datum under "How we got this".
 *
 * Same tide as the map: useTide (the nearest NOAA station that publishes),
 * and for the month and the sea, useTideSheet. Every number is NOAA's or
 * worked out in src/core; a dash where nothing was said.
 */
export interface TidePageV2Props {
  venue: LatLon
  placeName: string
  timeZone: string
  units: Units
  ground: string
  onBack: () => void
  onSwitch: (id: DetailId) => void
  onMap: () => void
  drone?: { name: string; maxWindMps: number | null } | null
}

/** The time, a minute at a time: the countdown and the now dot move with it. */
function useMinute(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  return now
}

export function TidePageV2(props: TidePageV2Props) {
  const { venue, placeName, timeZone, units, ground, onBack, onSwitch, onMap } = props
  /* Batch SIMPLE-2, Section 1: the skeleton page first; "More details ›" opens the old page, unchanged (src/config/flags.ts TIDE_PAGE_OLD_FIRST). */
  const [more, setMore] = useState(TIDE_PAGE_OLD_FIRST)
  const now = useMinute()
  const tide = useTide(venue, now)
  /* 'off': the surf row is the Surf page's now, so no buoys are asked for here. */
  const data = useTideSheet(true, venue, tide.status === 'ok' ? tide.station.id : null, 'off')
  if (more) {
    return (
      <DetailShell id="tide" ground={ground} onBack={TIDE_PAGE_OLD_FIRST ? onBack : () => setMore(false)} onSwitch={onSwitch} onMap={onMap} how={<TideHow tide={tide} data={data} units={units} />}>
        <TideContent now={now} tide={tide} data={data} venue={venue} placeName={placeName} timeZone={timeZone} units={units} />
      </DetailShell>
    )
  }
  return <TideTapIn now={now} tide={tide} data={data} venue={venue} placeName={placeName} timeZone={timeZone} units={units} ground={ground} onBack={onBack} onMore={() => setMore(true)} onMap={onMap} />
}

/** The Tide page as the tap-in skeleton (board Page_Tide; SIMPLE-8, 4.10 its C layout): the Now line, the curve, Good windows, the next turns, Next 7 days, the source. */
function TideTapIn({ now, tide, data, venue, placeName, timeZone, units, ground, onBack, onMore, onMap }: { now: Date; tide: TideInfo; data: TideSheetData; venue: LatLon; placeName: string; timeZone: string; units: Units; ground: string; onBack: () => void; onMore: () => void; onMap: () => void }) {
  const [scrub, setScrub] = useState<Date | null>(null)
  /* SIMPLE-8, 4.10: the Next 7 days page and a day tapped on it are views of this page; each one's ‹ (and the edge swipe, which presses it) goes back one. */
  const [view, setView] = useState<{ kind: 'today' } | { kind: 'week' } | { kind: 'day'; date: string }>({ kind: 'today' })
  const back = useRef<number | null>(null)
  useEffect(() => () => (back.current === null ? undefined : window.clearTimeout(back.current)), [])
  /* Addendum 3, D3: the water's temperature is a row only when a station measured it (src/lib/tidePage.ts). */
  const water = useWaterTemp(venue)
  const model = useMemo(() => (tide.status === 'ok' ? tidePageModel({ now, tide, data, venue, timeZone, units, water }) : null), [now, tide, data, venue, timeZone, units, water])
  /* SIMPLE-8, 4.10: the surf engine's one clean window (the home's and the Surf page's: src/lib/surfTapIn.ts surfRuns over the one series). */
  const surf = useSurfNow(venue, now, timeZone, units.distance === 'ft', placeName)
  const surfLat = surf.spot?.lat ?? venue.lat
  const surfLon = surf.spot?.lon ?? venue.lon
  const surfWindows = useMemo(() => surfRuns(surf.series, daylightAt({ lat: surfLat, lon: surfLon })), [surf.series, surfLat, surfLon])
  /* The week: the windows the one NOAA request kept (src/lib/useTideWeek.ts); asked when the page opens, so Next 7 days opens full. */
  const week = useTideWeek(tide.status === 'ok' ? tide.station.id : null, tide.status === 'ok' ? now : null)
  const today = localDate(now, timeZone)
  const ok = tide.status === 'ok' ? tide : null
  /* One list of turns (the day's table, the kept week, NOAA's month) and the longest curve: every view reads these. */
  const extremes = useMemo(() => (ok === null ? [] : [...ok.predictions.extremes, ...(week?.extremes ?? []), ...(data.month.value ?? [])]), [ok, week, data.month.value])
  const curve = useMemo(() => (ok === null ? [] : week !== null && week.curve.length > 0 ? week.curve : ok.predictions.curve), [ok, week])
  /* The sun's rises and sets from yesterday to the day after tomorrow, once a day: the chart ticks the ones in its window. */
  const suns = useMemo(() => {
    const a = dayWindow(addDays(today, -1), timeZone)
    const b = dayWindow(addDays(today, 2), timeZone)
    return a === null || b === null ? [] : sunEventsIn(a.from, b.to, venue.lat, venue.lon, timeZone)
  }, [today, timeZone, venue.lat, venue.lon])
  const height = useMemo(() => (feet: number | null) => tideHeight(feet, units.distance), [units.distance])
  /* Good windows today: worked out once a minute, not on every move of a finger along the curve. */
  const windows = useMemo(() => (ok === null ? [] : goodWindows({ date: today, now, extremes, levelAt: (t) => levelAt(curve, t), surf: surfWindows, lat: venue.lat, lon: venue.lon, timeZone, height })), [ok, today, now, extremes, curve, surfWindows, venue.lat, venue.lon, timeZone, height])
  const mirrors = useMemo(() => mirrorMornings({ today, data, venue, timeZone }).filter((m) => (m.mark === 'glass' || m.mark === 'surf-glass') && m.low !== null), [today, data, venue, timeZone])
  const howNode = <TideHow tide={tide} data={data} units={units} />
  /* TIDES-1 4: the one selector (src/lib/useTide.ts tideTable); the model's turns and curve where no NOAA station is near. */
  const modelTable = tide.status === 'model' ? tideTable(tide) : null
  const modelNext = modelTable === null ? null : (modelTable.extremes.find((e) => e.at.getTime() > now.getTime()) ?? null)
  if (tide.status !== 'ok' || model === null) {
    return (
      <TapInPage
        title="Tide"
        /* E3: with "More details" gone (D3), the map icon sits on the one page. */
        {...(TIDE_MORE_DETAILS ? {} : { onMap })}
        spot={placeName}
        ground={ground}
        kind="tipage--tide dpage--tide"
        onBack={onBack}
        how={howNode}
        safety={WATER_SAFETY_LINE}
        hero={{
          eyebrow: 'Tide',
          /* TIDES-1 4: the model's next turn, its time only (never a height: the model's zero is mean sea level, not a chart datum). */
          value: modelNext === null ? '—' : `${modelNext.kind === 'high' ? 'High' : 'Low'} ${formatShortClock(modelNext.at, timeZone)}`,
          sub:
            tide.status === 'model'
              ? modelTideWords(tide.extremes, now, (d) => formatClock(d, timeZone))
              : tideNoneWords(tide, { waiting: 'Waiting for NOAA.', away: (km) => formatRange(km * 1000, units.distance) }),
        }}
        chart={
          modelTable === null || modelTable.curve.length < 2 ? undefined : (
            <TideCurve
              variant="chart"
              curve={modelTable.curve}
              from={new Date(now.getTime() - 2 * 3_600_000)}
              to={new Date(now.getTime() + 12 * 3_600_000)}
              timeZone={timeZone}
              now={now}
              marks={modelTable.extremes.filter((e) => e.at.getTime() > now.getTime() - 2 * 3_600_000 && e.at.getTime() < now.getTime() + 12 * 3_600_000).map((e) => ({ at: e.at, kind: e.kind, label: `${e.kind} ${formatShortClock(e.at, timeZone)}` }))}
              label="The model's water level from two hours ago to twelve ahead, each turn marked."
            />
          )
        }
      />
    )
  }
  const letGo = () => {
    if (back.current !== null) window.clearTimeout(back.current)
    back.current = window.setTimeout(() => setScrub(null), SCRUB_RETURN_MS)
  }
  const station = stationLabel(tide.station)
  const source = <TideSource station={station} saved={tide.predictions.provenance.kind === 'saved' || week?.saved === true} />

  if (view.kind === 'week') {
    return (
      <TideWeekPage
        today={today}
        now={now}
        extremes={extremes}
        curve={curve}
        mirrors={mirrors}
        venue={venue}
        timeZone={timeZone}
        station={station}
        ground={ground}
        loading={week === null}
        how={howNode}
        onBack={() => setView({ kind: 'today' })}
        onDay={(date) => setView(date === today ? { kind: 'today' } : { kind: 'day', date })}
        onMap={onMap}
      />
    )
  }
  if (view.kind === 'day') {
    return <TideDayPage date={view.date} now={now} extremes={extremes} curve={curve} mirrors={mirrors} surfWindows={surfWindows} venue={venue} placeName={placeName} timeZone={timeZone} height={height} ground={ground} how={howNode} source={source} onBack={() => setView({ kind: 'week' })} onMap={onMap} />
  }

  const surfBand = windows.find((w) => w.kind === 'surf')
  return (
    <TapInPage
      {...(TIDE_MORE_DETAILS ? {} : { onMap })}
      title="Tide"
      spot={placeName}
      ground={ground}
      kind="tipage--tide dpage--tide"
      onBack={onBack}
      how={howNode}
      safety={WATER_SAFETY_LINE}
      /* SIMPLE-8d-2d, 6.3: NOAA's table for the day, and when this phone fetched it (a live answer's or a saved one's own time); the week and a day from it are other asks, so the line is on this page only. */
      fresh={{ fetchedAt: tideFetchedAt(tide.predictions.provenance), models: ['noaa_tides'], now }}
      hero={{
        eyebrow: model.eyebrow,
        value: model.value,
        sub: scrub === null ? model.line : model.subAt(scrub),
        subData: { 'data-tide-headline': '' },
        ...(model.shared === null || scrub !== null ? {} : { shared: model.shared }),
      }}
      chart={
        <>
          <TideCurve
            variant="page"
            curve={tide.predictions.curve}
            from={model.window.from}
            to={model.window.to}
            timeZone={timeZone}
            now={now}
            marks={model.marks}
            nights={model.nights}
            ticksInside
            scale
            suns={suns}
            band={surfBand === undefined ? null : { from: surfBand.from, to: surfBand.to, label: `clean surf ${formatShortSpan(surfBand.from, surfBand.to, timeZone)}` }}
            scrubAt={scrub}
            onScrub={(t) => {
              if (back.current !== null) window.clearTimeout(back.current)
              setScrub(t)
            }}
            onRelease={letGo}
            label="The water level from six hours ago to eighteen ahead, in feet, night shaded, sunrise and sunset ticked, with now, each high and low, and the clean surf window marked. Drag along it to read any time."
          />
          <TideLegend surf={surfBand !== undefined} />
        </>
      }
      /* SIMPLE-8, 4.10: the old rows (Range, Station and the rest) are off; the station is the source line (src/config/flags.ts TIDE_PAGE_ROWS). */
      rows={TIDE_PAGE_ROWS ? model.rows : []}
      maxRows={6}
      /* Addendum 3, D3: one Tide page; the old body behind "More details ›" was a second one (src/config/flags.ts TIDE_MORE_DETAILS). */
      {...(TIDE_MORE_DETAILS ? { onMore } : {})}
      after={
        <>
          <GoodWindowsCard windows={windows} timeZone={timeZone} title="Good windows today" />
          <TurnsList turns={turnsAhead(extremes, now, 3)} timeZone={timeZone} height={(f) => height(f)} />
          <button type="button" className="tday__weekbtn" onClick={() => setView({ kind: 'week' })} data-tide-week-open>
            <span>Next 7 days</span>
            <span aria-hidden="true">›</span>
          </button>
          {source}
        </>
      }
    />
  )
}

/** Under the chart: what the line, the band and the shading are. */
function TideLegend({ surf }: { surf: boolean }) {
  return (
    <p className="tday__legend">
      <span className="tday__legtide">— tide</span>
      {surf ? <span className="tday__legsurf">clean surf</span> : null}
      <span>shaded = night</span>
    </p>
  )
}

/** The source line (4.10, 4.11): the station by name, and that it is a prediction. */
function TideSource({ station, saved }: { station: string; saved: boolean }) {
  return (
    <p className="tday__source" data-tide-source>
      NOAA {station} · predicted, not measured{saved ? ' · saved on this phone' : ''}
    </p>
  )
}

/** "Thu", "Dec 10": a venue day's two words on its card (the day is a date, so UTC noon names it). */
const weekdayOf = (date: string) => new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))
const monthDayOf = (date: string) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))

/** NEXT 7 DAYS (SIMPLE-8, 4.10; board tide_7day.png): a card a day, today first with its now line; a tap opens the day. */
function TideWeekPage(p: { today: string; now: Date; extremes: TideExtreme[]; curve: TideSample[]; mirrors: Morning[]; venue: LatLon; timeZone: string; station: string; ground: string; loading: boolean; how: React.ReactNode; onBack: () => void; onDay: (date: string) => void; onMap: () => void }) {
  const { today, now, extremes, curve, mirrors, venue, timeZone } = p
  const days = useMemo(
    () =>
      Array.from({ length: WEEK_DAYS }, (_, k) => addDays(today, k)).flatMap((date) => {
        const w = dayWindow(date, timeZone)
        if (w === null) return []
        const mirror = mirrors.find((m) => m.date === date)?.low ?? null
        return [{ date, w, moment: dayMoment({ date, extremes, mirrorLow: mirror, lat: venue.lat, lon: venue.lon, timeZone }) }]
      }),
    [today, timeZone, mirrors, extremes, venue.lat, venue.lon],
  )
  const later = mirrors.find((m) => m.date > addDays(today, WEEK_DAYS - 1))
  return (
    <PageShell kind="tipage tipage--tideweek" title="Tide · next 7 days" sub={`${p.station} · daylight lows marked`} ground={p.ground} onBack={p.onBack} how={p.how} footNote={WATER_SAFETY_LINE} onMap={p.onMap}>
      <div className="tipage__swipe tday__week" data-tide-week>
        <p className="tday__key">
          <span className="tday__keydot" aria-hidden="true" /> low in daylight <span className="tday__keygap">shaded = night</span>
        </p>
        {p.loading && curve.length === 0 ? <p className="tday__none">Reading NOAA’s week…</p> : null}
        {days.map((d) => (
          <DayCard
            key={d.date}
            date={d.date}
            dayWord={d.date === today ? 'Today' : weekdayOf(d.date)}
            dateWord={d.date === today ? `${weekdayOf(d.date)} ${monthDayOf(d.date).split(' ')[1]}` : monthDayOf(d.date)}
            extremes={extremes}
            curve={curve}
            from={d.w.from}
            to={d.w.to}
            now={d.date === today ? now : null}
            moment={d.moment}
            lat={venue.lat}
            lon={venue.lon}
            timeZone={timeZone}
            onOpen={() => p.onDay(d.date)}
          />
        ))}
        <p className="tday__foot">Tap a day for its full tide and light chart.</p>
        {/* SIMPLE-8, 4.10: the mirror morning is a day's pick here; one past the week is said once, in its one format. */}
        {later === undefined ? null : <p className="tday__foot">Next mirror morning after this week: {mirrorWords(later, timeZone).words}</p>}
      </div>
    </PageShell>
  )
}

/** A DAY FROM THE WEEK (SIMPLE-8, 4.10): the same Tide page for that date: its curve midnight to midnight, its windows, its turns. */
function TideDayPage(p: { date: string; now: Date; extremes: TideExtreme[]; curve: TideSample[]; mirrors: Morning[]; surfWindows: readonly { from: Date; to: Date; dark?: boolean }[]; venue: LatLon; placeName: string; timeZone: string; height: (feet: number | null) => string; ground: string; how: React.ReactNode; source: React.ReactNode; onBack: () => void; onMap: () => void }) {
  const { date, now, extremes, curve, venue, timeZone, height } = p
  const w = dayWindow(date, timeZone)
  const turns = dayTurns(extremes, date, timeZone)
  const mirror = p.mirrors.find((m) => m.date === date)?.low ?? null
  const moment = dayMoment({ date, extremes, mirrorLow: mirror, lat: venue.lat, lon: venue.lon, timeZone })
  const windows = goodWindows({ date, now, extremes, levelAt: (t) => levelAt(curve, t), surf: p.surfWindows, lat: venue.lat, lon: venue.lon, timeZone, height })
  const surfBand = windows.find((x) => x.kind === 'surf')
  const pick = moment === null ? null : turns.find((e) => e.at.getTime() === moment.at.getTime()) ?? null
  return (
    <TapInPage
      {...(TIDE_MORE_DETAILS ? {} : { onMap: p.onMap })}
      title="Tide"
      spot={p.placeName}
      when={fullDay(date)}
      ground={p.ground}
      kind="tipage--tideday"
      onBack={p.onBack}
      how={p.how}
      safety={WATER_SAFETY_LINE}
      hero={{
        eyebrow: moment === null ? fullDay(date) : `${fullDay(date)} · ${moment.before.toLowerCase()}`,
        value: moment === null ? '—' : formatClock(moment.at, timeZone),
        sub: moment === null ? 'No turn in daylight this day.' : `${pick === null ? '' : `${height(pick.feet)}, `}${lightWords(moment.at, venue.lat, venue.lon)}`,
      }}
      chart={
        w === null ? undefined : (
          <>
            <TideCurve
              variant="page"
              curve={curve}
              from={w.from}
              to={w.to}
              timeZone={timeZone}
              marks={turns.map((e) => ({ at: e.at, kind: e.kind, label: `${formatShortClock(e.at, timeZone)} · ${height(e.feet)}` }))}
              nights={nightSpans(w.from, w.to, venue.lat, venue.lon)}
              ticksInside
              scale
              suns={sunEventsIn(w.from, w.to, venue.lat, venue.lon, timeZone)}
              band={surfBand === undefined ? null : { from: surfBand.from, to: surfBand.to, label: `clean surf ${formatShortSpan(surfBand.from, surfBand.to, timeZone)}` }}
              label={`The water level on ${fullDay(date)}, midnight to midnight, in feet, night shaded, sunrise and sunset ticked, each high and low marked.`}
            />
            <TideLegend surf={surfBand !== undefined} />
          </>
        )
      }
      after={
        <>
          <GoodWindowsCard windows={windows} timeZone={timeZone} title="Good windows" />
          <TurnsList turns={turns} timeZone={timeZone} height={(f) => height(f)} />
          {p.source}
        </>
      }
    />
  )
}

/** The footer's right: the page's one safety line (Section 1; board Page_Tide). */
const WATER_SAFETY_LINE = 'Forecasts can be wrong · look first'

const DIRECTION_WORD = { rising: 'Rising', falling: 'Falling', slack: 'Turning' } as const
const CURVE_W = 330
const CURVE_H = 150

/* SIMPLE-7b, item 4: one format for a mirror morning ("Sat Dec 12 · low 6:23 AM", src/lib/tidePage.ts mirrorWords), on the old page too. */
const dayWords = (date: string) => fullDay(date)

export function TideContent({ now, tide, data, venue, placeName, timeZone, units }: { now: Date; tide: TideInfo; data: TideSheetData; venue: LatLon; placeName: string; timeZone: string; units: Units }) {
  const [listOpen, setListOpen] = useState(false)
  /*
   * DRAG ALONG THE CURVE (Batch Flow, Section 7): the headline follows the
   * finger; let go and it is back to now SCRUB_RETURN_MS later.
   */
  const [scrub, setScrub] = useState<Date | null>(null)
  const back = useRef<number | null>(null)
  useEffect(() => () => (back.current === null ? undefined : window.clearTimeout(back.current)), [])
  const ok = tide.status === 'ok' ? tide : null
  const today = localDate(now, timeZone)
  const model = useMemo(
    () => (ok === null ? null : tideDayWindow({ now, date: today, timeZone, curve: ok.predictions.curve, extremes: ok.predictions.extremes, lat: venue.lat, lon: venue.lon, width: CURVE_W, height: CURVE_H })),
    [ok, now, today, timeZone, venue.lat, venue.lon],
  )
  const mornings = useMemo((): Morning[] => mirrorMornings({ today, data, venue, timeZone }), [today, data, venue, timeZone])

  const kicker = <p className="dtide__kick">{placeName === '' ? 'Now' : `${placeName} · now`}</p>
  if (ok === null) {
    return (
      <div className="dhead">
        {kicker}
        <p className="dhead__big">—</p>
        <p className="dhead__line">
          {tideNoneWords(tide, { waiting: 'Waiting for NOAA.', away: (km) => formatRange(km * 1000, units.distance) })}
        </p>
      </div>
    )
  }

  const { extremes, curve } = ok.predictions
  const at = scrub ?? now
  /* Sanity (Batch QA, Section 4): a level outside the station's own predicted lows and highs is "—" (src/core/sanity.ts saneTide). */
  const feet0 = levelAt(curve, at)
  const feet = feet0 === null || extremes.length === 0 ? feet0 : saneTide(feet0, Math.min(...extremes.map((e) => e.feet)), Math.max(...extremes.map((e) => e.feet)))
  const direction = directionAt(extremes, at)
  const scrubTo = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const t = timeAtShare(today, timeZone, (e.clientX - r.left) / Math.max(1, r.width))
    if (t !== null) setScrub(t)
  }
  const dayFrom = timeAtShare(today, timeZone, 0)
  const dayTo = timeAtShare(today, timeZone, 1)
  const scrubX = scrub === null || dayFrom === null || dayTo === null ? null : ((scrub.getTime() - dayFrom.getTime()) / Math.max(1, dayTo.getTime() - dayFrom.getTime())) * CURVE_W
  const letGo = () => {
    if (back.current !== null) window.clearTimeout(back.current)
    back.current = window.setTimeout(() => setScrub(null), SCRUB_RETURN_MS)
  }
  /* The month's turns reach further than the day's table: the next high or low is read from both. */
  const turns = nextTurns([...extremes, ...(data.month.value ?? [])], now)
  const range = dayRangeFeet(extremes, today, timeZone)
  const week = tideWeek(now)
  /* Batch Beach, Section 2: spring or neap from the moon AND this station's own typical day. */
  const typical = typicalRangeFeet([...extremes, ...(data.month.value ?? [])], timeZone)
  const kind = springOrNeap(week?.kind ?? null, range, typical)
  const mirror = mornings.filter((m) => (m.mark === 'glass' || m.mark === 'surf-glass') && m.sunrise !== null && m.sunrise.getTime() > now.getTime() - 3_600_000)
  const tideOnly = mornings.filter((m) => m.mark === 'tide-only')
  const next = turns.next
  const until = next === null ? null : untilWords(now, next.at)

  return (
    <>
      <div className="dhead">
        {kicker}
        <p className="dhead__big">{DIRECTION_WORD[direction]}</p>
        <p className="dhead__line" data-tide-headline {...(scrub === null && next !== null ? { 'data-shared': 'tide', 'data-value': `${next.kind} ${formatClock(next.at, timeZone)}`.toLowerCase() } : {})}>
          {tideHeight(feet, units.distance)}
          {scrub !== null ? ` at ${formatClock(scrub, timeZone)}` : next === null ? '' : ` · ${next.kind} ${formatClock(next.at, timeZone)}${until === null ? '' : ` · ${until}`}`}
        </p>
      </div>

      <DCard label="Today" className="dtide__curvecard">
        {model === null ? (
          <p className="dtide__none">NOAA’s curve does not reach today.</p>
        ) : (
          <svg
            className="dtide__curve"
            viewBox={`0 0 ${CURVE_W} ${CURVE_H}`}
            role="img"
            aria-label="Today’s water level, night shaded, with each high and low and now. Drag along it to read any time."
            data-sideways
            style={{ touchAction: 'pan-y' }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              if (back.current !== null) window.clearTimeout(back.current)
              scrubTo(e)
            }}
            onPointerMove={(e) => {
              if (e.buttons > 0 || e.pointerType === 'touch') scrubTo(e)
            }}
            onPointerUp={letGo}
            onPointerCancel={letGo}
          >
            {model.nights.map((n) => (
              <rect key={n.x0} className="dtide__night" x={n.x0} y={0} width={Math.max(0, n.x1 - n.x0)} height={CURVE_H - 14} />
            ))}
            <path className="dtide__area" d={model.area} />
            <path className="dtide__line" d={model.path} />
            {model.marks.map((m) => (
              <g key={m.at.getTime()} className={`dtide__mark dtide__mark--${m.kind}`}>
                <circle cx={m.x} cy={m.y} r={2.5} />
                {/* Batch FIX, Section 5.1: not drawn while the now dot or label is on it (src/core/tideWindow.ts). */}
                {m.hidden === true ? null : (
                  <>
                    <text x={m.labelX} y={m.labelY} textAnchor="middle" className="dtide__t">
                      {formatClock(m.at, timeZone)}
                    </text>
                    <text x={m.labelX} y={m.labelY + 11} textAnchor="middle" className="dtide__h">
                      {tideHeight(m.feet, units.distance)}
                    </text>
                  </>
                )}
              </g>
            ))}
            {model.now === null ? null : (
              <g data-now>
                <circle className="dtide__now" cx={model.now.x} cy={model.now.y} r={NOW_DOT_R} />
                <text className="dtide__nowt" x={model.now.labelX} y={model.now.labelY} textAnchor="middle">
                  now
                </text>
              </g>
            )}
            {scrubX === null ? null : <line className="dtide__scrub" x1={scrubX} x2={scrubX} y1={0} y2={CURVE_H - 14} data-scrub />}
            {model.ticks.map((t, k) => (
              <text key={t.at.getTime()} className="dtide__tick" x={t.x} y={CURVE_H - 2} textAnchor={k === 0 ? 'start' : k === model.ticks.length - 1 ? 'end' : 'middle'}>
                {formatShortHour(t.at, timeZone)}
              </text>
            ))}
          </svg>
        )}
      </DCard>

      <div className="dtide__tiles">
        <DCard label="Next low" className="dtide__tile">
          <p className="dtide__big">{turns.low === null ? '—' : formatClock(turns.low.at, timeZone)}</p>
          <p className="dtide__line">{turns.low === null ? 'not in NOAA’s table yet' : tideHeight(turns.low.feet, units.distance)}</p>
        </DCard>
        <DCard label="Next high" className="dtide__tile">
          <p className="dtide__big">{turns.high === null ? '—' : formatClock(turns.high.at, timeZone)}</p>
          <p className="dtide__line">{turns.high === null ? 'not in NOAA’s table yet' : tideHeight(turns.high.feet, units.distance)}</p>
        </DCard>
        <DCard label="Range today" className="dtide__tile">
          <p className="dtide__big">{tideHeight(range, units.distance)}</p>
          <p className="dtide__line" data-spring={kind ?? 'between'}>
            moon {moonLitPercent(now)}%{kind === null ? '' : kind === 'spring' ? ' · spring tides' : ' · neap tides'}
          </p>
        </DCard>
        <DCard label="Water" className="dtide__tile">
          {/* Batch FIX, Section 4: one reading for every screen (src/lib/waterTemp.ts); Batch 3D, Section 3.3: Open-Meteo's model on the open sea with no station, said as a model. */}
          <WaterTile at={venue} unit={units.temperature} miles={units.distance === 'ft'} bigClass="dtide__big" lineClass="dtide__line" />
        </DCard>
      </div>

      <button type="button" className="dcard dtide__mirror" onClick={() => setListOpen(true)} aria-haspopup="dialog">
        <svg className="dtide__sunicon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 17h18M7 17a5 5 0 0 1 10 0M12 5v3M5.5 9.5l1.8 1.8M18.5 9.5l-1.8 1.8" />
        </svg>
        <span className="dtide__mirrortext">
          <b className="dtide__mirrorhead">
            Mirror mornings
            {data.month.status === 'loading' || data.wind.status === 'loading' ? ' · reading the month…' : mirror.length === 0 ? ' · none forecast' : ` · ${mirrorWords(mirror[0], timeZone).words}${mirror.length > 1 ? ` +${mirror.length - 1}` : ''}`}
          </b>
          <span className="dtide__mirrorline">low tide within {LOW_NEAR_SUNRISE_MIN} min of sunrise, light wind</span>
        </span>
      </button>

      {listOpen ? (
        <div className="dhow" role="dialog" aria-label="Mirror mornings">
          <div className="dhow__panel">
            <div className="dhow__head">
              <p className="dhow__title">Mirror mornings</p>
              <button type="button" className="dhow__x" aria-label="Close" onClick={() => setListOpen(false)}>
                ×
              </button>
            </div>
            <div className="dhow__body">
              <p>Low tide within {LOW_NEAR_SUNRISE_MIN} min of sunrise, and light or offshore wind at sunrise.</p>
              {mirror.length === 0 ? <p>None while the wind is forecast.</p> : null}
              <ul className="dtide__list">
                {mirror.map((m) => (
                  <li key={m.date}>
                    <b>{dayWords(m.date)}</b> · low {m.low === null ? '—' : formatClock(m.low, timeZone)} · sunrise {m.sunrise === null ? '—' : formatClock(m.sunrise, timeZone)}
                    {m.mark === 'surf-glass' ? ' · surf' : ''}
                  </li>
                ))}
              </ul>
              {tideOnly.length === 0 ? null : (
                <>
                  <p>Low tide near sunrise, past the wind forecast:</p>
                  <ul className="dtide__list">
                    {tideOnly.map((m) => (
                      <li key={m.date}>
                        {dayWords(m.date)} · low {m.low === null ? '—' : formatClock(m.low, timeZone)}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}

/** "How we got this": the station, the datum, predictions not observations, the sea's source. Short lines. */
export function TideHow({ tide, units }: { tide: TideInfo; data: TideSheetData; units: Units }) {
  const ok = tide.status === 'ok' ? tide : null
  return (
    <>
      {tide.status === 'model' ? (
        <>
          <p>{MODEL_TIDE_LABEL}. No NOAA tide station is within {MODEL_TIDE_KM} km, so the highs, lows and curve are EOT20's ocean tide (DGFI-TUM, CC BY 4.0), its 17 constituents at the nearest open-sea point, summed on this phone with the astronomical arguments ported from pyTMD (MIT).</p>
          <p>Checked against NOAA's own predictions on the open coast (measurements/2026-12-tides-eot20.md). Heights are about mean sea level, not a chart datum, so none is written as a depth.</p>
          <p>Predictions, not observations: the astronomical tide. Wind and pressure move the real water off it.</p>
        </>
      ) : ok === null ? (
        <p>No NOAA station answered for this spot.</p>
      ) : (
        <>
          <p>
            Station: NOAA {ok.station.id}, {ok.station.name}{waterOf(ok.station) === null ? '' : ` (${waterOf(ok.station)?.name}, ${waterOf(ok.station)?.water})`}, {formatRange(ok.distanceKm * 1000, units.distance)} away.
            {ok.distant ? ` Further than ${STATION_LOCAL_KM} km: times and heights here can differ.` : ''}
          </p>
          <p>Heights above mean lower low water (MLLW): the average of each day’s lower low water.</p>
          <p>{ok.predictions.curveSource === 'published' ? 'The curve is NOAA’s six-minute prediction.' : 'NOAA publishes only highs and lows here; the curve between them is worked out on this phone.'}</p>
          <p>Predictions, not observations: the astronomical tide. Wind and pressure move the real water off it.</p>
          {ok.predictions.provenance.kind === 'live' ? null : <p>Saved on this phone; no signal for a fresh table.</p>}
        </>
      )}
      <p>Spring or neap: from the moon’s phase (suncalc) and this station’s own table. Within {SPRING_WITHIN} of a cycle (about 3 days) of a new or full moon, and today’s range at least {SPRING_OVER} times the station’s typical day (the median day over NOAA’s month), is spring; a half moon and a smaller day than typical, neap. Without a month of the station’s turns, neither is said.</p>
      <p>Water temperature: measured first. The nearest NOAA station or buoy within 15 km (CO-OPS, NDBC); on the open sea with none that close, Open-Meteo Marine’s model for this hour, said as a model, not measured; else a USGS river gauge within 5 km. Never worked out from the air. Each with its source, and a measurement with its distance and age.</p>
      <p>Wetsuit: the thickness chart wetsuit makers print. A convention; brands differ by a few degrees.</p>
      <p>
        Mirror mornings: a low within {LOW_NEAR_SUNRISE_MIN} min of sunrise, and wind at sunrise under {formatWind(GLASSY_MPS, units.wind)} or offshore (Open-Meteo, 16 days).
      </p>
      <p>Night: the sun below the horizon.</p>
    </>
  )
}
