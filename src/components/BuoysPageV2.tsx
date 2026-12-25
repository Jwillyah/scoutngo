import { useEffect, useRef, useState } from 'react'
import { buoyCard, chopLine } from '../core/buoyCard.ts'
import '../styles/surf.css'
import type { LatLon } from '../core/geo.ts'
import { factorHere } from '../lib/beachFactorHere.ts'
import { buoyFaceFt } from '../core/spotSkill.ts'
import { blowingOut, type BuoyVerdict } from '../core/buoyHeadline.ts'
import { buoyParts, partWords } from '../core/surfReads.ts'
import { placePills } from '../core/pillPlace.ts'
import { feetToMeters } from '../core/reachScale.ts'
import { AIMED_TOLERANCE_DEG, FORECAST_TOLERANCE_FRACTION, FORECAST_TOLERANCE_M, G, versusForecast } from '../core/swellTravel.ts'
import { fitView, inView, viewTiles } from '../core/tileView.ts'
import { formatClock } from '../core/timezone.ts'
import type { BuoyBoard } from '../core/buoyBoard.ts'
import { BUOY_WITHIN_KM, BUOYS_SHOWN, SAME_WATER_DEG } from '../lib/buoy.ts'
import { boardReadings, boardWords, buoyPillText, buoyRows, headlineRow, readingLine, readingWhen, shortBuoyName, travelWords, waveHeight, type BuoyRow, type OkBuoy } from '../lib/buoyPageWords.ts'
import { buoySplit } from '../lib/buoyWords.ts'
import type { DetailId } from '../lib/detailTabs.ts'
import { IMAGERY_TEMPLATE } from '../lib/offlineSources.ts'
import { hourlyAt, type Hourly } from '../lib/tideSheetData.ts'
import { tileUrl } from '../lib/tileRange.ts'
import { compass } from '../lib/tideWords.ts'
import { formatRange, type Units } from '../lib/units.ts'
import { useBuoyPage } from '../lib/useBuoyPage.ts'
import { buoyVsForecastNow } from '../lib/surfGlass.ts'
import { useStationObs } from '../lib/useStationObs.ts'
import { useSurfNow, type SurfNow } from '../lib/useSurfNow.ts'
import { DCard, DetailShell } from './DetailShell.tsx'

/*
 * BUOYS, v2 (Batch N, Section 4; board docs/mockups/Detail2B.png). The 2-3
 * nearest NDBC buoys on the water the beach faces (src/lib/buoy.ts), in the
 * new home's look:
 *
 *   headline   "Near <spot>", the buoy the forecast uses (Batch TRUTH), its period and direction,
 *              and the nearest buoy against the spot's own wave forecast
 *   map        Esri imagery, dimmed, a few tiles (src/core/tileView.ts): a pin
 *              per buoy with "id · height · period", a dotted line to the spot
 *   list       each buoy's latest reading and its time, and the open-water
 *              travel time to the spot, only when its waves are headed for the
 *              spot (src/core/swellTravel.ts)
 *
 * Only what the buoys sent: a missing period, direction or water temperature
 * is a dash, never filled or zero (SIMPLE-5 F2). The panel has one state at a
 * time (src/core/buoyBoard.ts): asking, the readings, why none, or "Buoys
 * didn’t answer · Retry" after 8 s.
 */

export interface BuoysPageV2Props {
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

export function BuoysPageV2({ venue, placeName, timeZone, units, ground, onBack, onSwitch, onMap }: BuoysPageV2Props) {
  const data = useBuoyPage(venue)
  /* SIMPLE-8d-2h, 5: the Surf page's own read (the hook the home and the Surf page read), so the buoy against the forecast is its one answer. */
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(t)
  }, [])
  const station = useStationObs(venue)
  const surf = useSurfNow(venue, now, timeZone, units.distance === 'ft', placeName, station)
  return (
    <DetailShell id="buoys" ground={ground} onBack={onBack} onSwitch={onSwitch} onMap={onMap} how={<BuoysHow venue={venue} buoys={boardReadings(data.board)} units={units} />}>
      <BuoysBody venue={venue} placeName={placeName} timeZone={timeZone} units={units} board={data.board} onRetry={data.retry} marine={data.marine} marineFailed={data.marineFailed} facing={data.facing} now={now} surf={surf} />
    </DetailShell>
  )
}

/* ------------------------------------------------------------------ body */

/** What the forecast line needs of the Surf page's read. */
export type SurfAgainst = Pick<SurfNow, 'week' | 'series' | 'sea'>

interface BodyProps {
  venue: LatLon
  placeName: string
  timeZone: string
  units: Units
  /** The panel's one state (src/core/buoyBoard.ts, src/lib/useBuoyPage.ts). */
  board: BuoyBoard<OkBuoy>
  onRetry?: () => void
  marine: Hourly | 'inland' | null
  marineFailed: boolean
  /** The beach's facing (src/lib/useBuoyPage.ts); null while asking or not known. */
  facing?: number | null
  now?: Date
  /** SIMPLE-8d-2h, 5: the Surf page's read (src/lib/useSurfNow.ts); the forecast line is its answer (src/lib/surfGlass.ts buoyVsForecastNow). */
  surf?: SurfAgainst | null
  /** SIMPLE-8, 3.2: the buoy the Surf page's tile was tapped for: its row is scrolled into view and marked. */
  focusId?: string | null
}

export function BuoysBody({ venue, placeName, timeZone, units, board, onRetry, marine, marineFailed, facing = null, now = new Date(), focusId = null, surf = null }: BodyProps) {
  const rows = buoyRows(boardReadings(board), venue)
  /* SIMPLE-8, 3.2 and 4.6: opened from the Buoy tile, scrolled to that buoy once its row is drawn. */
  const listRef = useRef<HTMLUListElement | null>(null)
  const hasFocusRow = focusId !== null && rows.some((r) => r.b.buoy.id === focusId)
  useEffect(() => {
    if (!hasFocusRow || focusId === null) return
    const row = listRef.current?.querySelector(`[data-buoy-row="${CSS.escape(focusId)}"]`) ?? null
    row?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  }, [hasFocusRow, focusId])
  const near = <p className="dhead__line dbuoy__near">{placeName === '' ? 'Near the spot' : `Near ${placeName}`}</p>
  const top = headlineRow(rows)
  if (board.kind !== 'data' || top === null) {
    return (
      <div className="dbuoy__head" data-buoy-state={board.kind}>
        {near}
        {board.kind === 'loading' ? null : <p className="dhead__big">—</p>}
        <p className="dhead__line">
          {boardWords(board)}
          {board.kind === 'timeout' && onRetry !== undefined ? (
            <>
              {' · '}
              <button type="button" className="btn btn--small" data-buoy-retry onClick={onRetry}>
                Retry
              </button>
            </>
          ) : null}
        </p>
      </div>
    )
  }
  /* Batch NOW, Section 2.3: chop from behind the beach is said as such; its height is still the buoy's. */
  const out = blowingOut(top.b.fromDeg, facing)
  /* POLISH-3 0: the header leads with the sea heading for this beach, a wind sea blowing out to sea its own words (src/core/buoyCard.ts). */
  const card = buoyCard(top.b, facing)
  const how = [card.lead.periodS === null ? null : `${Math.round(card.lead.periodS)} s`, card.lead.fromDeg === null ? null : `from the ${compass(card.lead.fromDeg)}`].filter((x) => x !== null).join(' ')
  /*
   * Batch SIMPLE-7, S2.4 (7 Dec: the big number and the card under it both said
   * 4.9 ft): the header says it once, "Cape Henry 4.9 ft · ≈ 2.3 ft at this
   * beach", then the map and the list. The beach's number is the Surf page's
   * own buoy→beach function at the beach's facing (buoyFaceFt, Batch Beach,
   * Section 2); no facing, no beach number, never one made up.
   */
  /* SIMPLE-8d-2h, 5: the nearest buoy against the forecast by the Surf page's own selector, its beach number the header's too. */
  const verdict = surf === null ? null : buoyVsForecastNow({ week: surf.week, series: surf.series, sea: { buoy: rows[0].b, facing: surf.sea.facing ?? facing, factor: surf.sea.factor } }, now)
  const faceHere = verdict !== null && top.b.buoy.id === rows[0].b.buoy.id ? verdict.faceFt : facing === null ? null : buoyFaceFt(top.b, facing, factorHere(venue))
  return (
    <>
      <div className="dbuoy__head" data-buoy-state="data">
        {near}
        <p className="dbuoy__headline" data-buoy-head={faceHere === null ? 'raw' : 'faces'}>
          <span className="dbuoy__hname">{shortBuoyName(top.b)}</span> <span className="dbuoy__hft" data-buoy-lead>{waveHeight(card.lead.ft / 3.28084, units)}</span>
          {faceHere === null ? null : (
            <span className="dbuoy__hbeach" data-buoy-faces>
              {' · '}≈ {beachHeight(faceHere, units)} at this beach
            </span>
          )}
        </p>
        <p className="dhead__line" data-buoy-out={out ? '' : undefined}>
          {card.chop !== null ? `${chopLine(card.chop)} · ` : out ? 'Wind chop blowing out to sea · ' : ''}
          {/* SIMPLE-8, 3.4: the name above already says which buoy; its number only in the rows and How we got this, never "44099" here. */}
          {how === '' ? "The forecast's buoy" : `The forecast's buoy · ${how}`}
        </p>
        <ForecastLine nearest={rows[0].b} marine={marine} marineFailed={marineFailed} facing={facing} timeZone={timeZone} units={units} verdict={verdict} hasRead={surf !== null} asking={surf !== null && surf.week.length === 0} />
      </div>
      <section className="dbuoy__mapcard" aria-label="Where the buoys are">
        <BuoyMap venue={venue} rows={rows} units={units} />
      </section>
      <DCard className="dbuoy__listcard">
        <ul className="dbuoy__list" ref={listRef}>
          {rows.map(({ b, leg }) => (
            <li key={b.buoy.id} className={`dbuoy__row${b.buoy.id === focusId ? ' dbuoy__row--focus' : ''}`} data-buoy-row={b.buoy.id} data-buoy-focus={b.buoy.id === focusId ? '' : undefined}>
              <span className={`dbuoy__dot${leg.aimed ? '' : ' dbuoy__dot--off'}`} aria-hidden="true" />
              <span className="dbuoy__what">
                <span className="dbuoy__name">
                  <b>{shortBuoyName(b)}</b> <span className="dbuoy__dim">{b.buoy.id}</span>
                </span>
                <span className="dbuoy__read" data-buoy-read>
                  {readingLine(b, units)}
                </span>
                <span className="dbuoy__parts" data-buoy-when>
                  {readingWhen(b, units, timeZone, now)}
                </span>
                {/* Batch MAP2, Section 1: the parts its .spec file reports (swell, wind waves), never invented. */}
                {buoyParts(b.split).length === 0 ? null : (
                  <span className="dbuoy__parts" data-buoy-parts>
                    {buoyParts(b.split)
                      .map((p) => `${p.name.toLowerCase()} ${partWords(p)}${p.fromDeg === null ? '' : ` ${compass(p.fromDeg)}`}`)
                      .join(' · ')}
                  </span>
                )}
              </span>
              {leg.minutes === null ? null : (
                <span className="dbuoy__eta">
                  <b>{travelWords(leg.minutes)}</b>
                  <span> to reach you</span>
                </span>
              )}
            </li>
          ))}
        </ul>
        <p className="dbuoy__foot">Travel time from swell period and distance · National Data Buoy Center</p>
      </DCard>
    </>
  )
}

/** The beach's faces as the Surf page prints them, to a tenth of a foot from the feet themselves (never a round trip through metres, which put 0.4 here beside the Surf page's 0.5); metres for metric. */
const beachHeight = (ft: number, units: Units): string => (units.distance === 'ft' ? `${ft.toFixed(1)} ft` : waveHeight(feetToMeters(ft), units))

/** "Running smaller than forecast", from the nearest buoy against the spot's own wave forecast at the hour it read. */
function ForecastLine({ nearest, marine, marineFailed, facing, timeZone, units, verdict, hasRead, asking }: { nearest: OkBuoy; marine: Hourly | 'inland' | null; marineFailed: boolean; facing: number | null; timeZone: string; units: Units; verdict: BuoyVerdict | null; hasRead: boolean; asking: boolean }) {
  let line: string
  let said: { word: string; forecast: string } | null = null
  if (marine === 'inland') line = 'No sea forecast here to compare'
  else if (verdict !== null || facing !== null) {
    /*
     * SIMPLE-8d-2h, 5 (23 Dec 12:24: "Bigger than forecast · forecast ≈ 1.4 ft at this beach" here while the Surf
     * page's tile said "matches the forecast" under 2–3 ft): this line set the buoy against the raw model's hour,
     * by a centre. Now it is the Surf page's one answer (src/lib/surfGlass.ts buoyVsForecastNow): the same word,
     * and the forecast as the Surf header prints it. S2.4: the beach's number is the header's.
     */
    /* Without the Surf page's read (a caller that passes none) the line is left out: no second answer, no false "did not say". */
    if (verdict === null && !hasRead) return null
    /* POLISH-3 0: most of the buoy's sea heads away from this beach, so it is not set against the forecast (src/core/buoyCard.ts speaks). */
    if (verdict !== null && 'card' in verdict && (verdict as { card: { speaks: boolean } }).card.speaks === false) line = 'Mostly wind chop going out to sea here: not set against the forecast'
    else if (verdict === null) line = asking ? 'Asking the sea forecast…' : `The forecast did not say for ${formatClock(nearest.at, timeZone, units.clock)}`
    else if (verdict.word === null || verdict.forecast === null) line = `The forecast did not say for ${formatClock(nearest.at, timeZone, units.clock)}`
    else {
      said = { word: verdict.word, forecast: verdict.forecast }
      line = `${verdict.word.charAt(0).toUpperCase()}${verdict.word.slice(1)} · forecast ${verdict.forecast} at this beach`
    }
  } else if (marine === null) line = marineFailed ? 'The sea forecast didn’t load · retrying' : 'Asking the sea forecast…'
  else {
    const f = hourlyAt(marine, 'wave_height', nearest.at)
    const v = versusForecast(nearest.waveM, f)
    line =
      v === null
        ? `The forecast did not say for ${formatClock(nearest.at, timeZone, units.clock)}`
        : /* Batch Polish, Section 3: under half a foot apart, the numbers and no verdict. */
          `${v === 'smaller' ? 'Smaller than forecast · ' : v === 'bigger' ? 'Bigger than forecast · ' : ''}${shortBuoyName(nearest)} ${waveHeight(nearest.waveM, units)}, forecast ${waveHeight(f, units)}`
  }
  return (
    <p className="dhead__line dbuoy__vs" data-buoy-vs={said?.word} data-buoy-forecast={said?.forecast}>
      {line}
    </p>
  )
}

/* ------------------------------------------------------------------ map */

/* The map box, in SVG units: the card scales it to its width. */
const MAP_W = 360
const MAP_H = 250
const MAP_PAD = 40
/* At most this many 256 px tiles; a 360 x 250 box never needs more than 6. */
export const MAP_TILE_CAP = 6
const MAP_ZOOMS: readonly [number, number] = [5, 12]
/* The pills' text, in SVG units: an approximate advance per character for the width of the pill. */
const PILL_FONT = 11
const PILL_CHAR = 6.4
const PILL_H = 20

interface Pill {
  r: BuoyRow
  p: { x: number; y: number }
  x: number
  y: number
  w: number
  text: string
}

function BuoyMap({ venue, rows, units }: { venue: LatLon; rows: BuoyRow[]; units: Units }) {
  const view = fitView([venue, ...rows.map((r) => r.b.buoy.at)], MAP_W, MAP_H, MAP_PAD, MAP_ZOOMS[0], MAP_ZOOMS[1], MAP_TILE_CAP)
  if (view === null) return null
  const tiles = viewTiles(view).slice(0, MAP_TILE_CAP)
  const spot = inView(view, venue)
  /* Batch MAP2, Section 2: each pill placed clear of every other pill and pin (src/core/pillPlace.ts); one that cannot be is left off. */
  const drafts = rows.map((r) => {
    const p = inView(view, r.b.buoy.at)
    const text = buoyPillText(r.b, units)
    return { r, p, text, w: text.length * PILL_CHAR + 16 }
  })
  const spots = placePills([...drafts.map((d) => ({ x: d.p.x, y: d.p.y, w: d.w, h: PILL_H }))], MAP_W, MAP_H)
  const pills: Pill[] = drafts.flatMap((d, i) => {
    const at = spots[i]
    return at === null ? [] : [{ r: d.r, p: d.p, x: at.x, y: at.y, w: d.w, text: d.text }]
  })
  return (
    <svg className="dbuoy__map" viewBox={`0 0 ${MAP_W} ${MAP_H}`} preserveAspectRatio="xMidYMid slice" role="img" aria-label="Map of the buoys and the spot">
      {tiles.map((t) => (
        <image key={`${t.z}/${t.x}/${t.y}`} href={tileUrl(IMAGERY_TEMPLATE, t)} x={t.dx} y={t.dy} width={256} height={256} />
      ))}
      <rect width={MAP_W} height={MAP_H} className="dbuoy__shade" />
      {pills.map(({ r, p }) => (
        <line key={`l${r.b.buoy.id}`} x1={p.x} y1={p.y} x2={spot.x} y2={spot.y} className={`dbuoy__path${r.leg.aimed ? '' : ' dbuoy__path--off'}`} />
      ))}
      {pills.map(({ r, p }) => (
        <g key={`p${r.b.buoy.id}`}>
          <circle cx={p.x} cy={p.y} r={11} className="dbuoy__halo" />
          <circle cx={p.x} cy={p.y} r={5.5} className={`dbuoy__pin${r.leg.aimed ? '' : ' dbuoy__pin--off'}`} />
        </g>
      ))}
      {pills.map(({ r, x, y, w, text }) => (
        <g key={`t${r.b.buoy.id}`}>
          <rect x={x} y={y} width={w} height={PILL_H} rx={PILL_H / 2} className="dbuoy__pill" />
          <text x={x + w / 2} y={y + PILL_H / 2 + PILL_FONT * 0.36} textAnchor="middle" className="dbuoy__label">
            {text}
          </text>
        </g>
      ))}
      <circle cx={spot.x} cy={spot.y} r={7} className="dbuoy__spot" />
      <text x={MAP_W - 6} y={MAP_H - 6} textAnchor="end" className="dbuoy__attr">
        Imagery: Esri
      </text>
    </svg>
  )
}

/* ------------------------------------------------------------------ how */

export function BuoysHow({ venue, buoys, units }: { venue: LatLon; buoys: OkBuoy[] | null; units: Units }) {
  const rows = buoyRows(buoys, venue)
  return (
    <>
      <p>NOAA NDBC, each buoy’s latest reading, through this app’s /api/buoy (it sends a buoy number, never the spot).</p>
      <p>
        Up to {BUOYS_SHOWN} of the nearest buoys within {BUOY_WITHIN_KM} km on the water the beach faces (within {SAME_WATER_DEG}° of its facing).
      </p>
      {rows.map(({ b, leg }) => (
        <p key={b.buoy.id}>
          {shortBuoyName(b)} ({b.buoy.id}): {formatRange(leg.meters, units.distance)}, bearing {Math.round(leg.bearingToSpot)}° to the spot{buoySplit(b) === null ? '' : `; ${buoySplit(b)}`}.
        </p>
      ))}
      <p>Height is the significant wave height (WVHT), period the dominant period (DPD), direction where those waves come from (MWD). The header is the forecast’s buoy, the nearest, and “≈ at this beach” is its reading as wave faces at the beach’s facing, the Surf page’s own reckoning; with no facing known, the buoy’s reading alone.</p>
      <p>
        Travel time: deep-water group speed cg = g·T / 4π (g = {G} m/s², T the dominant period); 10 s is 7.8 m/s. Open water only: the last shallow stretch is slower.
      </p>
      <p>Shown only when the waves’ heading (MWD + 180°) is within {AIMED_TOLERANCE_DEG}° of the bearing from the buoy to the spot; the other buoys’ pins and lines are grey.</p>
      <p>
        Smaller / bigger: the nearest buoy against the spot’s own Open-Meteo Marine wave height at the hour the buoy read, not the forecast at the buoy. Same within {FORECAST_TOLERANCE_M} m or {Math.round(FORECAST_TOLERANCE_FRACTION * 100)}%, whichever is larger.
      </p>
      <p>Map: Esri World Imagery, dimmed, at most {MAP_TILE_CAP} tiles.</p>
    </>
  )
}
