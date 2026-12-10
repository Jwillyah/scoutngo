import { useMemo } from 'react'
import type { LatLon } from '../core/geo.ts'
import { compassPoint } from '../core/field.ts'
import type { WindHour } from '../core/layerTimeline.ts'
import { hoursSaid } from '../core/windCharts.ts'
import { AGREE_MPS } from '../core/windDial.ts'
import { afterRows, afterRowsWords, beachWords, calmDetail, heightGrid, hourRows, hourWord, nextWind, nextWords, nowWord, stationSaid, waterWords, windLine, type HeightGrid } from '../core/windPage.ts'
import { formatShortHour } from '../core/timezone.ts'
import { agoWords } from '../lib/nearWind.ts'
import { daylightAt } from '../lib/surfTapIn.ts'
import { windIn, windUnitLabel, type Units } from '../lib/units.ts'
import type { WindPageData } from '../lib/useWindPage.ts'
import { calmDirection, windWords } from '../lib/windNow.ts'
import { LineIcon } from './LineIcons.tsx'
import { WindArt } from './SurfGlass.tsx'
import '../styles/windone.css'

/*
 * THE ONE WIND PAGE'S BODY (SIMPLE-8, 4.12; mockups docs/mockups/wind_A.png,
 * wind_A2.png). Wind › Charts (src/components/WindCharts.tsx, over the map)
 * and Surf › Wind (src/components/WindPageV2.tsx, in the Surf · Tide · Wind ·
 * Buoys pages) draw this, top to bottom:
 *
 *   now       the big word: "Calm" under 5 kt, else "8 kt"
 *   next      "Building to 8 kt from the NW by noon"; under it, small, the
 *             gusts now and the station the wind now leans to, with its age
 *   chart     the next 24 hours: the wind a thin line, the gusts a band over it
 *             with a dashed top, the scale, the nights shaded, now a dot, an
 *             arrow every 3 h pointing where the wind goes
 *   hours     now and every 2 h: time · speed · "NW → SE" · gusts
 *   beach     At the beach (an ocean beach) or On the water (a bay, a lake, a
 *             river); nowhere near water, no card. Surf › Wind puts it first.
 *   height    By height · next 12 h, the numbers in the cells, amber over 10 kt
 *             or the drone's rating
 *   sources   the station and how many of the five forecasts agree, with line
 *             icons; the models are named only under How we got this
 *
 * Every number is the one wind (src/lib/windNow.ts windHours / windAt /
 * droneWindAt, the home's), leaned to the same station; the five models'
 * median only while the briefing's forecast has said nothing. The words and
 * the geometry are src/core/windPage.ts.
 */

/* The 24 h chart's box. */
const W = 330
const H = 150
const PL = 26
const PT = 24
const PB = 126

function LineChart({ d, venue, timeZone, unit }: { d: WindPageData; venue: LatLon; timeZone: string; unit: Units['wind'] }) {
  const toUnit = (m: number) => windIn(m, unit) ?? 0
  const plot = useMemo(() => windLine(d.hours, d.span, d.now, d.shared?.mps ?? null, toUnit, daylightAt(venue)), [d.hours, d.span, d.now, d.shared?.mps, unit, venue.lat, venue.lon]) // eslint-disable-line react-hooks/exhaustive-deps
  if (hoursSaid(d.hours) === 0) return <p className="wone__none">{d.asking ? 'Asking the forecast…' : 'The wind forecast has not said yet.'}</p>
  const x = (f: number) => PL + f * (W - PL)
  const y = (v: number) => PB - (Math.min(v, plot.top) / plot.top) * (PB - PT)
  /* A line through the said hours; a gap where an hour was not said. */
  const path = (pts: readonly ({ x: number; v: number } | null)[]) => {
    let s = ''
    let pen = false
    for (const p of pts) {
      if (p === null) {
        pen = false
        continue
      }
      s += `${pen ? 'L' : 'M'}${x(p.x).toFixed(1)} ${y(p.v).toFixed(1)} `
      pen = true
    }
    return s.trim()
  }
  /* The gust band: from the wind line up to the gusts, hour by hour where both were said. */
  const band: string[] = []
  let run: { w: { x: number; v: number }; g: { x: number; v: number } }[] = []
  const flush = () => {
    if (run.length > 1) band.push(`M${run.map((r) => `${x(r.g.x).toFixed(1)} ${y(r.g.v).toFixed(1)}`).join(' L')} L${[...run].reverse().map((r) => `${x(r.w.x).toFixed(1)} ${y(r.w.v).toFixed(1)}`).join(' L')} Z`)
    run = []
  }
  plot.wind.forEach((wp, i) => {
    const gp = plot.gust[i]
    if (wp === null || gp === null) flush()
    else run.push({ w: wp, g: gp })
  })
  flush()
  const ticks = [0, 6, 12, 18].map((k) => d.span.from.getTime() + k * 3_600_000 + 3_600_000 / 2)
  const kts = plot.wind.map((p) => (p === null ? '' : String(Math.round(p.v)))).join(',')
  return (
    <svg className="wone__svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`The next 24 hours of wind in ${windUnitLabel(unit)}: the line is the wind, the band above it the gusts; arrows point where it blows; night shaded.`} data-wind-line={hoursSaid(d.hours)} data-kts={kts}>
      {plot.nights.map((n) => (
        <rect key={n.a} className="wone__night" x={x(n.a)} y={PT - 4} width={x(n.b) - x(n.a)} height={PB - PT + 4} data-night />
      ))}
      {plot.ticks.map((t) => (
        <g key={t}>
          <line className="wone__grid" x1={PL} x2={W} y1={y(t)} y2={y(t)} />
          <text className="wone__scale" x={PL - 4} y={y(t) + 3} textAnchor="end">
            {t === plot.top ? `${t} ${windUnitLabel(unit)}` : t}
          </text>
        </g>
      ))}
      {band.map((b) => (
        <path key={b} className="wone__gustband" d={b} />
      ))}
      <path className="wone__gusttop" d={path(plot.gust)} data-gust-line />
      <path className="wone__wind" d={path(plot.wind)} data-wind-path />
      {plot.arrows.map((a) => (
        <g key={a.at.getTime()} transform={`translate(${x(a.x).toFixed(1)} 10)`} data-wind-arrow-at={formatShortHour(a.at, timeZone)}>
          {a.toDeg === null ? (
            <circle className="wone__calmdot" r={2} data-calm />
          ) : (
            <g transform={`rotate(${a.toDeg.toFixed(0)})`} className="wone__arrow" data-wind-arrow>
              <path d="M0 6V-6M-3.5 -2.5L0 -6L3.5 -2.5" />
            </g>
          )}
        </g>
      ))}
      {plot.now === null ? null : (
        <>
          <line className="wone__nowline" x1={x(plot.now.x)} x2={x(plot.now.x)} y1={PT - 4} y2={PB} />
          {plot.now.v === null ? null : <circle className="wone__nowdot" cx={x(plot.now.x)} cy={y(plot.now.v)} r={4} data-now />}
        </>
      )}
      {ticks.map((t, k) => (
        <text key={t} className="wone__tick" x={x((t - d.span.from.getTime()) / (d.span.hours * 3_600_000))} y={H - 4} textAnchor="middle">
          {k === 0 ? 'now' : hourWord(new Date(t - 3_600_000 / 2), timeZone)}
        </text>
      ))}
    </svg>
  )
}

function GridCard({ grid, timeZone, unit, droneName }: { grid: HeightGrid; timeZone: string; unit: Units['wind']; droneName: string | null }) {
  const cols = grid.rows[0]?.cells.length ?? 0
  const columns = `3.6em repeat(${Math.max(1, cols)}, minmax(0, 1fr))`
  const said = grid.rows.some((r) => r.cells.some((c) => c.mps !== null))
  const limit = Math.round(windIn(grid.limitMps, unit) ?? 0)
  return (
    <section className="tipage__card wone__card wone__height" aria-label={`Wind by height, the next 12 hours, ${windUnitLabel(unit)}`} data-wind-grid={said ? cols : 0}>
      <div className="wone__cardhead">
        <span className="wone__icon" aria-hidden="true">
          <DroneGlyph />
        </span>
        <span>
          <b className="wone__cardtitle">By height · next 12 h</b>
          <span className="wone__cardsub">{`${windUnitLabel(unit)} · amber is over ${limit}${grid.drone && droneName !== null ? ` (${droneName}’s rating)` : ''}`}</span>
        </span>
      </div>
      {!said ? (
        <p className="wone__none">The forecast has not said yet.</p>
      ) : (
        <div className="wone__table" role="table">
          {grid.rows.map((row) => (
            <div key={row.ft} className="wone__hrow" role="row" style={{ gridTemplateColumns: columns }}>
              <span className="wone__rowk" role="rowheader">
                {row.ft === 0 ? 'ground' : row.ft === 400 ? '400 ft' : row.ft}
              </span>
              {row.cells.map((c) => {
                const v = windIn(c.mps, unit)
                return (
                  <span key={c.at.getTime()} role="cell" className={`wone__cell num${v === null ? ' wone__cell--none' : c.over ? ' wone__cell--over' : ''}`} data-over={c.over ? '' : undefined}>
                    {v === null ? '–' : Math.round(v)}
                  </span>
                )
              })}
            </div>
          ))}
          <div className="wone__hrow wone__hrow--hours" role="row" style={{ gridTemplateColumns: columns }}>
            <span className="wone__rowk" />
            {grid.rows[0].cells.map((c, k) => (
              <span key={c.at.getTime()} className="wone__hour num" role="columnheader">
                {k === 0 ? 'now' : k % 3 === 0 ? formatShortHour(c.at, timeZone) : ''}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

/* A quad from above: the By height card's line icon, drawn in the line icons' hand (src/components/LineIcons.tsx). */
function DroneGlyph() {
  return (
    <svg className="licon" viewBox="0 0 24 24" width={17} height={17} fill="none" stroke="currentColor" strokeWidth={2.26} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" data-line-icon="drone">
      <path d="M9 9l6 6M15 9l-6 6" />
      <circle cx="6" cy="6" r="3" />
      <circle cx="18" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="18" r="3" />
    </svg>
  )
}
/* A mast with the wind's cups: the station row's line icon. */
function StationGlyph() {
  return (
    <svg className="licon" viewBox="0 0 24 24" width={17} height={17} fill="none" stroke="currentColor" strokeWidth={2.26} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" data-line-icon="station">
      <path d="M12 8v13M8 21h8" />
      <path d="M6 4h12l-6 4z" />
    </svg>
  )
}

export interface WindPageBodyProps {
  d: WindPageData
  venue: LatLon
  timeZone: string
  units: Units
  /** The drone's rated wind, m/s, when one is in the bag: the grid's amber. */
  droneMps?: number | null
  droneName?: string | null
  /** Surf › Wind: the beach (or water) card first. */
  beachFirst?: boolean
}

export function WindPageBody({ d, venue, timeZone, units, droneMps = null, droneName = null, beachFirst = false }: WindPageBodyProps) {
  const unit = units.wind
  const say = (mps: number) => `${Math.round(windIn(mps, unit) ?? 0)} ${windUnitLabel(unit)}`
  const num = (mps: number | null) => (mps === null ? null : Math.round(windIn(mps, unit) ?? 0))
  const { shared, hours, span, now } = d
  const nowWind: WindHour | null = shared === null ? null : { mps: shared.mps, gustMps: shared.gustMps, fromDeg: shared.fromDeg }
  const next = nextWind(shared?.mps ?? null, hours, span, now)
  const nextLine = nextWords(next, say, timeZone)
  /* "Gusts 2 now · Cape Henry station, 8 min ago" (3.4: gusts spelled out, the station by its place: "Oceana airport, 8 min ago"). */
  const gust = num(shared?.gustMps ?? null)
  const small = [gust === null ? null : `Gusts ${gust} now`, d.station === null ? null : `${stationSaid(d.station.label)}, ${agoWords(d.station.at, now)}`].filter((x): x is string => x !== null).join(' · ')
  const rows = hourRows(hours, span, now, nowWind)
  const afterLine = afterRowsWords(afterRows(rows, hours, span), say, timeZone)
  const grid = heightGrid(hours, d.aloft, span, now, droneMps)
  const water = d.water
  const beach = water !== null && water.kind === 'ocean' ? beachWords(nowWind, hours, span, now, water.facing, timeZone) : null
  const onWater = water !== null && (water.kind === 'bay' || water.kind === 'lake') ? waterWords(nowWind, hours, span, now, timeZone) : null

  const beachCard =
    beach !== null && water !== null && water.kind === 'ocean' ? (
      <section className="tipage__card wone__card wone__beach" data-wind-card="beach">
        <div className="wone__cardhead">
          <span className="wone__icon" aria-hidden="true">
            <LineIcon id="wave" />
          </span>
          <span>
            <b className="wone__cardtitle">At the beach</b>
            <span className="wone__cardsub">the wind against this beach</span>
          </span>
        </div>
        <div className="wone__beachbody">
          <WindArt facing={water.facing} fromDeg={beach.fromDeg} calm={beach.fromDeg === null} />
          <div>
            <p className="wone__beachtitle" data-beach-title>
              {beach.title}
            </p>
            <p className="wone__beachline" data-beach-line>
              {beach.line}
            </p>
          </div>
        </div>
      </section>
    ) : onWater !== null ? (
      <section className="tipage__card wone__card wone__beach" data-wind-card="water" data-face={onWater.face}>
        <div className="wone__cardhead">
          <span className="wone__icon" aria-hidden="true">
            <LineIcon id="horizon" />
          </span>
          <span>
            <b className="wone__cardtitle">On the water</b>
            <span className="wone__cardsub">{water?.kind === 'bay' ? 'the bay' : 'the lake or river'} · glassy under 3 kt, choppy over 7</span>
          </span>
        </div>
        <p className="wone__beachtitle" data-beach-title>
          {onWater.title}
        </p>
        <p className="wone__beachline" data-beach-line>
          {onWater.line}
        </p>
      </section>
    ) : null

  return (
    <div className="wone" data-wind-page={beachFirst ? 'surf' : 'charts'}>
      {beachFirst ? beachCard : null}
      <div className="wone__head">
        <p className="wone__now" data-shared="wind" data-value={windWords(shared, unit) ?? ''} data-wind-now={shared === null ? '' : String(num(shared.mps))}>
          {shared === null ? (d.asking ? '…' : '—') : nowWord(shared.mps, say)}
        </p>
        {nextLine === null ? null : (
          <p className="wone__next" data-wind-trend={next?.kind ?? 'none'}>
            {nextLine}
          </p>
        )}
        {small === '' ? null : (
          <p className="wone__small" data-wind-station={d.station?.id ?? ''}>
            {small}
          </p>
        )}
      </div>
      <section className="tipage__card wone__card wone__chart" data-wind-chart={d.source} data-hours={hoursSaid(hours)}>
        <p className="wone__k">
          <span className="wone__kcaps">Next 24 hours</span>
          <span className="wone__key">— wind · - - gusts</span>
        </p>
        <LineChart d={d} venue={venue} timeZone={timeZone} unit={unit} />
      </section>
      {rows.length === 0 ? null : (
        <section className="tipage__card wone__card wone__rows" aria-label="The wind now and every 2 hours">
          {rows.map((r) => (
            <div key={r.at.getTime()} className="wone__row" data-at={r.now ? 'now' : hourWord(r.at, timeZone)} data-kt={r.mps === null ? '' : String(num(r.mps))}>
              <span className="wone__rt">{r.now ? 'Now' : formatShortHour(r.at, timeZone)}</span>
              <b className="wone__rs">{r.mps === null ? '—' : r.calm ? 'Calm' : say(r.mps)}</b>
              {/* SIMPLE-8b, 1.12: a calm row keeps its number, small ("Calm" · "3 kt W"). */}
              <span className={`wone__rd${r.calm ? ' wone__rd--calm' : ''}`}>{r.dir ?? (r.calm ? (calmDetail(r.mps, r.fromDeg, say) ?? '—') : '—')}</span>
              <span className="wone__rg">{r.gustMps === null || (r.calm && !r.now) ? '' : `gusts ${num(r.gustMps)}`}</span>
            </div>
          ))}
          {/* SIMPLE-8b, 1.12: the rows stop 10 h out; what the rest of the 24 h does, in one line. */}
          {afterLine === null ? null : (
            <p className="wone__after" data-wind-after>
              {afterLine}
            </p>
          )}
        </section>
      )}
      {beachFirst ? null : beachCard}
      <GridCard grid={grid} timeZone={timeZone} unit={unit} droneName={droneMps === null ? null : droneName} />
      <section className="tipage__card wone__card wone__sources" data-wind-sources>
        <div className="wone__cardhead" data-wind-source="station">
          <span className="wone__icon" aria-hidden="true">
            <StationGlyph />
          </span>
          <span>
            <b className="wone__cardtitle">{d.station === null ? 'Nearest station' : stationSaid(d.station.label)}</b>
            <span className="wone__cardsub">
              {d.station === null
                ? d.loaded === null
                  ? 'asking'
                  : 'none reported in 75 min'
                : /* What the station itself measured: its number, its direction unless calm (under 3 kt, calmDirection). */ [`${say(d.station.mps)}${calmDirection(d.station.mps, d.station.fromDeg) === null ? '' : ` ${compassPoint(d.station.fromDeg as number)}`}`, agoWords(d.station.at, now), d.station.heightM === null ? null : `${Math.round(d.station.heightM)} m up`].filter((x) => x !== null).join(' · ')}
            </span>
          </span>
        </div>
        <div className="wone__cardhead" data-wind-source="forecasts">
          <span className="wone__icon" aria-hidden="true">
            <LineIcon id="wind" />
          </span>
          <span>
            <b className="wone__cardtitle">{d.agree === null ? 'Five forecasts' : d.agree.agree === d.agree.of ? `${d.agree.of} forecasts agree` : `${d.agree.agree} of ${d.agree.of} forecasts agree`}</b>
            <span className="wone__cardsub">{d.agree === null ? (d.loaded === null ? 'asking' : 'no speed said') : `within ${say(AGREE_MPS)} this hour`}</span>
          </span>
        </div>
      </section>
    </div>
  )
}
