import { useMemo, useState, type ReactNode } from 'react'
import type { LatLon } from '../core/geo.ts'
import type { StationObs } from '../core/nowcast.ts'
import type { SpotStats } from '../core/spotSkill.ts'
import { chartTopFt, runsAhead } from '../core/surfRange.ts'
import { drivingPartLabel, swellOf } from '../core/surfReads.ts'
import { nextTurns } from '../core/tideWindow.ts'
import { formatShortClock, formatShortHour } from '../core/timezone.ts'
import { waterHead, wetsuitWords } from '../core/waterTemp.ts'
import { bigCam, camLine } from '../lib/surfCam.ts'
import { barRuns, daylightAt, stretchWords, surfBars, surfHero, surfRuns, surfWindow, windFromNow, BARS_HOURS } from '../lib/surfTapIn.ts'
import { metresToFeet, compass } from '../lib/tideWords.ts'
import { formatTemperature, formatWind, type Units } from '../lib/units.ts'
import { surfWeekRows } from '../core/surfWeekRows.ts'
import { KT_PER_MPS } from '../core/windViewport.ts'
import { seaNow, sideWord, surfNowFrom, type SurfRead } from '../lib/useSurfNow.ts'
import type { SurfSea } from '../lib/useSurfSea.ts'
import { tideNoneWords, tideTable, type TideInfo } from '../lib/useTide.ts'
import { useBuoyPage, type BuoyPageData } from '../lib/useBuoyPage.ts'
import { useSurfCams } from '../lib/useSurfCams.ts'
import { useWaterTemp } from '../lib/waterTemp.ts'
import { BuoysBody } from './BuoysPageV2.tsx'
import { boardReadings, boardWords, shortBuoyName } from '../lib/buoyPageWords.ts'
import { CamBig, CamList, CamRows } from './SurfCams.tsx'
import { SURF_CAM_PREVIEW } from '../config/flags.ts'
import { camRows } from '../core/camRows.ts'
import { heldHomeLine } from '../lib/homeLine.ts'
import { WeekBars } from './SurfWeekBars.tsx'
import { TapInPage, type TapInRow } from './TapInPage.tsx'
import { TideCurve } from './TideCurve.tsx'
import '../styles/surf.css'
import '../styles/tapin-surf.css'

/*
 * THE SURF PAGE AS THE TAP-IN SKELETON (Batch SIMPLE-2, Section 4; boards
 * Surf_Now, Surf_Cams). Tabs Now · Week · Cams · Buoys, opening on Now.
 *
 *   Now    "NOW · POOR", the size range, "Choppy · NNE 8 kt cross-shore"; the
 *          next 24 hours as bars with the clean stretches lit, the one tide
 *          curve thin under them; rows Best · Tide · Swell · Water
 *   Week   the existing seven days
 *   Cams   src/components/SurfCams.tsx
 *   Buoys  the existing Buoys page's body (BuoysBody)
 *
 * "More details ›" opens the old Surf page, unchanged. "Clean" is the word
 * the surf code gives (src/core/surf.ts surfShape: glassy light wind, or
 * offshore, or cross-offshore under 8 kt); the page does not call it glassy.
 */

export interface SurfTapInProps {
  now: Date
  timeZone: string
  venue: LatLon
  spot: LatLon
  placeName: string
  sea: SurfSea
  stats: SpotStats
  units: Units
  ground: string
  station: StationObs | null
  tide: TideInfo
  how: ReactNode
  onBack: () => void
  /** POLISH-3 3: absent with the detail page hidden (src/config/flags.ts SURF_DETAIL_PAGE): no "More details ›". */
  onMore?: () => void
  /** SIMPLE-7, S2.5: the one surf read (useSurfNow), the home's own; absent (tests), worked here from the same inputs. */
  read?: SurfRead
}

const SURF_SAFETY_LINE = 'Forecasts can be wrong · look first'
const TABS = [
  { id: 'now', label: 'Now' },
  { id: 'week', label: 'Week' },
  { id: 'cams', label: 'Cams' },
  { id: 'buoys', label: 'Buoys' },
] as const

const W = 330
const H = 96
const LABEL_ROOM = 22
const AXIS_ROOM = 16
const CHAR_PX = 6.6

export function SurfBars({ bars, from, to, now, timeZone, runs: lit = null }: { bars: ReturnType<typeof surfBars>['bars']; from: Date; to: Date; now: Date; timeZone: string; runs?: readonly { from: Date; to: Date; dark?: boolean }[] | null }) {
  const span = to.getTime() - from.getTime()
  const x = (t: number) => ((t - from.getTime()) / span) * W
  const slot = W / BARS_HOURS
  const top = chartTopFt(bars.map((b) => b.ft))
  const plot = H - LABEL_ROOM - AXIS_ROOM
  /* Batch SIMPLE-3, Section 0.3: the stretches lit are the one surf window's runs (src/lib/surfTapIn.ts surfRuns), when the page passes them. */
  const runs = (lit ?? barRuns(bars)).filter((r) => r.to.getTime() > from.getTime() && r.from.getTime() < to.getTime())
  const ticks = [1, 7, 13, 19].map((k) => new Date(from.getTime() + k * 3_600_000))
  const nowX = x(now.getTime())
  return (
    <svg className="sbars" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="The next 24 hours of surf, one bar an hour; the clean stretches are lit." data-surf-bars>
      {runs.map((r, k) => {
        const x0 = Math.max(0, x(r.from.getTime()))
        const x1 = Math.min(W, x(r.to.getTime()))
        const words = `clean ${formatShortHour(r.from, timeZone)}–${'dark' in r && r.dark === true ? 'dark' : formatShortHour(r.to, timeZone)}`
        /* The words may be wider than a short stretch: centred on it, kept inside the picture, and left out when the stretch before already wrote over that spot. */
        const half = (words.length * CHAR_PX) / 2
        const mid = Math.min(W - half, Math.max(half, (x0 + x1) / 2))
        const before = runs.slice(0, k).map((p) => Math.min(W, Math.max(0, x(p.from.getTime()) + x(p.to.getTime()))) / 2)
        const crowded = before.some((m) => Math.abs(m - mid) < half * 2)
        return (
          <g key={r.from.getTime()} data-surf-clean>
            <rect className="sbars__band" x={x0} y={LABEL_ROOM - 4} width={Math.max(0, x1 - x0)} height={plot + 4} rx={4} />
            {crowded ? null : (
              <text className="sbars__bandt" x={mid} y={12} textAnchor="middle">
                {words}
              </text>
            )}
          </g>
        )
      })}
      {bars.map((b) => {
        const h = Math.max(2, (Math.min(b.ft, top) / top) * plot)
        return <rect key={b.at.getTime()} className={`sbars__bar${b.clean ? ' sbars__bar--clean' : ''}`} x={x(b.at.getTime() - 1_800_000) + 1} y={LABEL_ROOM + plot - h} width={slot - 2} height={h} rx={2} data-bar={b.ft.toFixed(1)} />
      })}
      <line className="sbars__now" x1={nowX} x2={nowX} y1={LABEL_ROOM - 4} y2={LABEL_ROOM + plot} />
      <text className="sbars__tick" x={Math.max(10, nowX)} y={H - 3} textAnchor="start">
        now
      </text>
      {ticks.slice(1).map((t) => (
        <text key={t.getTime()} className="sbars__tick" x={x(t.getTime())} y={H - 3} textAnchor="middle">
          {formatShortHour(t, timeZone)}
        </text>
      ))}
    </svg>
  )
}

function BuoysTab({ venue, placeName, timeZone, units, data }: { venue: LatLon; placeName: string; timeZone: string; units: Units; data: BuoyPageData }) {
  return (
    <section className="tipage__card tipage__chart" data-surf-buoys>
      <BuoysBody venue={venue} placeName={placeName} timeZone={timeZone} units={units} board={data.board} onRetry={data.retry} marine={data.marine} marineFailed={data.marineFailed} facing={data.facing} />
    </section>
  )
}

export function SurfTapIn({ now, timeZone, venue, spot, placeName, sea, stats, units, ground, station, tide, how, onBack, onMore, read: given }: SurfTapInProps) {
  const [tab, setTab] = useState<string>('now')
  const miles = units.distance === 'ft'
  const worked = useMemo(() => (given === undefined ? surfNowFrom(sea, stats, now, timeZone, station) : null), [given, sea, stats, now, timeZone, station])
  const read = given ?? (worked as SurfRead)
  const water = useWaterTemp(spot)
  /* SIMPLE-8, 1.3: from the spot the page reads (src/components/SurfGlass.tsx). */
  const cams = useSurfCams(spot, tab === 'cams')
  const buoyPage = useBuoyPage(venue, tab === 'buoys')
  const head = read.now
  const call = read.week[0]?.call ?? null
  const hero = surfHero(call, head, head === null ? null : sideWord(head), windFromNow(sea, now, station), units)
  const sea0 = seaNow(sea, now, head?.periodS ?? null)
  /* SIMPLE-7b: the part that drives the call at this beach, named as what it is (a wind sea is never called a swell). */
  const swell = swellOf(sea0.parts, sea.facing) ?? sea0.parts[0] ?? null
  const { from, to, bars } = surfBars(read.series, now)
  /* Batch SIMPLE-3, Section 0.3: the one surf window, the home's card's too (src/lib/surfTapIn.ts surfWindow). */
  const daylight = daylightAt(spot)
  /* SIMPLE-7, S2.5: only the clean stretches still to come are lit; Best is the first of them (src/core/surfRange.ts runsAhead). */
  const runs = runsAhead(surfRuns(read.series, daylight), now.getTime())
  const best = surfWindow(read.series, now, daylight)
  /* TIDES-1 4: the one selector, NOAA's station or the model. */
  const table = tideTable(tide)
  const turn = table === null ? null : nextTurns(table.extremes, now).next

  const noForecast = sea.marine === null
  /*
   * Batch SIMPLE-4, Section 5.4: under the week's bars, a row a day, its size and quality and its wind
   * (src/core/surfWeekRows.ts), from the same day read the bars draw; the tab was half empty.
   */
  const weekRows: TapInRow[] = surfWeekRows(
    read.week.map((d) => ({ date: d.date, windKt: d.hour?.windKt ?? null, side: d.hour === null ? null : sideWord(d.hour), call: d.call, when: d.bestWhen ?? null })),
    (kt) => formatWind(kt / KT_PER_MPS, units.wind),
  )
  const why = sea.status === 'loading' ? 'Asking for the sea forecast…' : sea.facingState === 'inland' ? 'No sea here: no surf to forecast.' : "The sea forecast didn't load · retrying"
  const rows: TapInRow[] = [
    { label: 'Best', value: best === null ? '—' : stretchWords(best, now, timeZone), detail: best === null ? 'no clean stretch with surf in 2 days' : 'clean' },
    {
      label: 'Tide',
      value: turn === null ? '—' : `${turn.kind === 'high' ? 'High' : 'Low'} ${formatShortClock(turn.at, timeZone)}`,
      detail: turn === null ? tideNoneWords(tide, { waiting: 'not in NOAA’s table yet', reason: false }) : `then ${turn.kind === 'high' ? 'falling' : 'rising'}`,
    },
    {
      label: drivingPartLabel(swell),
      value: swell === null ? '—' : `${swell.ft.toFixed(1)} ft${swell.periodS === null ? '' : ` ${Math.round(swell.periodS)} s`}`,
      detail: swell === null ? 'the forecast did not say' : swell.fromDeg === null ? undefined : compass(swell.fromDeg),
    },
    {
      label: 'Water',
      value: water.status === 'ok' ? waterHead(water.reading.c, units.temperature).replace(/^Water /, '').split(' · ')[0] : '—',
      detail: water.status === 'ok' ? (wetsuitWords(water.reading.c) ?? formatTemperature(water.reading.c, units.temperature)) : water.status === 'loading' ? 'asking…' : 'no reading near here',
    },
  ]

  const shown = cams.list === null ? null : bigCam(cams.list, cams.picked)
  /* SIMPLE-5 addendum 5, F4: the rows, the remembered cam first with a ★ (src/core/camRows.ts). */
  const camRowList = cams.list === null ? [] : camRows(cams.list, cams.picked, now, miles, heldHomeLine())
  const peak = read.week.reduce<(typeof read.week)[number] | null>((p, d) => (d.hour !== null && (p === null || p.hour === null || d.hour.centerFt > p.hour.centerFt) ? d : p), null)
  const heroFor = () => {
    if (tab === 'week')
      return {
        eyebrow: 'THE WEEK',
        value: peak?.call?.words ?? '—',
        sub: peak?.call == null ? 'The forecast did not say' : `Biggest ${new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${peak.date}T12:00:00Z`))} · ${peak.call.wind}`,
      }
    if (tab === 'cams')
      return {
        eyebrow: cams.list === null ? 'CAMS' : `NEAR YOU · ${cams.list.length} ${cams.list.length === 1 ? 'CAM' : 'CAMS'}`,
        value: shown === null ? '—' : shown.cam.cam.name,
        sub:
          cams.list === null
            ? 'Looking for cams near you…'
            : shown === null
              ? 'No surf cam within 30 mi'
              : SURF_CAM_PREVIEW || camRowList[0] === undefined
                ? camLine(shown.cam, miles)
                : `${camRowList[0].star ? 'Your cam' : 'Nearest'} · ${camRowList[0].distance} · ${camRowList[0].owner}`,
      }
    if (tab === 'buoys') {
      /* SIMPLE-5 F2: the heading reads the body's own board, so the two can never say different things. */
      const b = boardReadings(buoyPage.board)[0] ?? null
      return {
        /* SIMPLE-8, 3.4: no "NDBC" and no bare buoy number in the heading: the buoy by its name. */
        eyebrow: 'BUOYS',
        value: b === null ? '—' : `${metresToFeet(b.waveM).toFixed(1)} ft`,
        sub: b === null ? (boardWords(buoyPage.board) ?? '') : `${shortBuoyName(b)}${b.periodS === null ? '' : ` · ${Math.round(b.periodS)} s`} · ${formatShortClock(b.at, timeZone)}`,
      }
    }
    return noForecast ? { eyebrow: 'NOW', value: '—', sub: why } : { eyebrow: hero.eyebrow, value: hero.value, sub: hero.sub, ...(hero.shared === null ? {} : { shared: { key: 'surf', value: hero.shared } }) }
  }

  return (
    <TapInPage
      title="Surf"
      spot={placeName}
      ground={ground}
      kind="tipage--surf dpage--surf"
      onBack={onBack}
      how={how}
      safety={SURF_SAFETY_LINE}
      tabs={TABS}
      initialTab="now"
      onTab={setTab}
      hero={heroFor()}
      chart={
        tab === 'now' && !noForecast ? (
          <>
            {bars.length === 0 ? <p className="tcurve__none">The forecast did not say for the next hours.</p> : <SurfBars bars={bars} from={from} to={to} now={now} timeZone={timeZone} runs={runs} />}
            {table !== null ? (
              <>
                <p className="sbars__tidelabel">{table.model ? 'model tide' : 'tide'}</p>
                <TideCurve variant="strip" curve={table.curve} from={from} to={to} timeZone={timeZone} now={now} label="The water level over the same 24 hours." />
              </>
            ) : null}
          </>
        ) : tab === 'week' && !noForecast ? (
          <WeekBars week={read.week} />
        ) : undefined
      }
      rows={tab === 'now' && !noForecast ? rows : tab === 'week' && !noForecast ? weekRows : []}
      maxRows={tab === 'week' ? 7 : undefined}
      onMore={tab === 'now' ? onMore : undefined}
    >
      {(t: string) =>
        t === 'cams' && !SURF_CAM_PREVIEW ? (
          cams.list === null || cams.list.length === 0 ? (
            <section className="tipage__card tipage__chart" data-surf-cams>
              <p className="tcurve__none">{cams.list === null ? 'Looking for cams near you…' : 'No surf cam within 30 mi.'}</p>
            </section>
          ) : (
            <>
              <p className="scams__note">Tap a cam to open its owner’s page. The last one you opened stays on top, ★.</p>
              <section className="tipage__card tipage__rows" data-surf-cams>
                <CamRows rows={camRowList} onOpen={cams.pick} />
              </section>
            </>
          )
        ) : t === 'cams' ? (
          <>
            <section className="tipage__card tipage__chart" data-surf-cams>
              {shown === null ? <p className="tcurve__none">{cams.list === null ? 'Looking for cams near you…' : 'No surf cam within 30 mi.'}</p> : <CamBig cam={shown.cam} yours={shown.yours} />}
            </section>
            <p className="scams__note">Pick any cam near you. We remember it on this phone.</p>
            {cams.list === null || cams.list.length === 0 ? null : (
              <section className="tipage__card tipage__rows">
                <CamList list={cams.list} picked={cams.picked} onPick={cams.pick} miles={miles} />
              </section>
            )}
          </>
        ) : t === 'buoys' ? (
          <BuoysTab venue={venue} placeName={placeName} timeZone={timeZone} units={units} data={buoyPage} />
        ) : null
      }
    </TapInPage>
  )
}
