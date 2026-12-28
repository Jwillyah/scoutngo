import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { compassPoint } from '../core/field.ts'
import { packedLenses, type KitState } from '../core/kitPick.ts'
import type { PlanGround } from '../core/planGround.ts'
import { shootLayout, storedPositions, type PlanSpot, type ShootLayout } from '../core/planPositions.ts'
import {
  conditionChip,
  LIGHT_SAY,
  LIGHT_WORDS,
  moonFramePct,
  planDay,
  planIcs,
  planIcsFilename,
  planSteps,
  shotLine,
  spotSettings,
  standWords,
  support,
  weatherRisk,
  windowWords,
  type PlanWx,
} from '../core/planSteps.ts'
import { momentChips } from '../core/shotMoments.ts'
import { droneIcs, droneIcsFilename, droneSpot, shadowWords, spanWords, type DroneCard } from '../core/droneSpot.ts'
import type { AirspaceRead } from '../core/droneAirRead.ts'
import { TFR_URL } from '../core/airspaceLookup.ts'
import { useAirspaceRead } from '../lib/useAirspaceRead.ts'
import { keptFlightMinutes } from '../lib/preflight/kept.ts'
import { formatTemperature } from '../lib/units.ts'
import { sensorLabel } from '../core/fov.ts'
import type { MomentKind, PlanMoment, PlanPosition } from '../core/shootPlan.ts'
import { bodyPosition } from '../core/sun.ts'
import { formatShortClock } from '../core/timezone.ts'
import { coastFacing } from '../lib/coast.ts'
import { fetchDayForecast, type DayForecast } from '../lib/daySheetData.ts'
import { loadPlanGround } from '../lib/planGroundData.ts'
import { saveText } from '../lib/saveText.ts'
import { hourlyAt } from '../lib/tideSheetData.ts'
import { formatWind, type Units } from '../lib/units.ts'
import { useSkyGlassNow } from '../lib/useSkyGlassNow.ts'
import { oceanFacing } from '../lib/waterNear.ts'
import { PageShell } from './PageShell.tsx'
import { SkyGlass } from './SkyGlass.tsx'
import '../styles/weather-glass.css'
import '../styles/surf-glass.css'
import '../styles/shoot-plan.css'

const PlanMiniMap = lazy(() => import('./PlanMiniMap.tsx').then((m) => ({ default: m.PlanMiniMap })))

/*
 * THE PLAN (PLAN A SHOOT v2, 3, board PS_Plan) AND ONE SPOT (4, PS_Shot);
 * patch plan2-34. "Plan this ›" on Pick the shot opens it on the plan's
 * moment, never now.
 *
 *   header   the shot and its day; the spot, how many positions, the window
 *   chips    the moment's moon and sun (src/core/shotMoments.ts momentChips),
 *            and one condition chip from the forecast
 *   map      the numbered positions, each lens's cone (on by default), the
 *            sun and moon lines at the time on the bar
 *   cards    one per position: the shot, the best time, where to stand, the
 *            body and lens at its focal length, settings, support; "Steps,
 *            settings and the line-up ›" opens that position's page
 *
 * Everything is worked out on the phone (src/core/planPositions.ts,
 * src/core/planSteps.ts). The positions are saved with the plan on this
 * phone (onPositions); the map tiles are the only thing asked of the network
 * here besides the forecast already on the home.
 */
const PLAN_TITLE: Record<MomentKind, string> = { 'full-moonrise': 'Full moonrise', 'full-moonset': 'Full moonset', sunset: 'Sunset', sunrise: 'Sunrise', golden: 'Golden hour', custom: 'Your time' }

interface Props {
  spot: { name: string; lat: number; lon: number }
  moment: PlanMoment
  kit: KitState
  units: Units
  onBack: () => void
  /** "Open on the big map ›": the planner map on the moment (the plan2-12 handoff), with these positions. */
  onMap: (positions: PlanPosition[]) => void
  /** The positions worked out, saved with the plan on this phone. */
  onPositions: (positions: PlanPosition[]) => void
  onViewfinder: () => void
  /** The drone card's "Preflight": the Drone page on its Preflight tab. Absent: no button. */
  onPreflight?: () => void
  /** For tests: the airspace read and the battery's rated minutes in place of asking for them. */
  air?: AirspaceRead | 'outside-us' | null
  ratedMin?: number
  /** For tests: the clock, the forecast, the ground and the facing in place of asking for them. */
  clock?: () => Date
  wx?: PlanWx | null
  ground?: PlanGround | 'unavailable'
  facing?: number | null
  /** For tests: open on one position's page. */
  openSpot?: number | null
}

export function PlanPage({ spot, moment, kit, units, onBack, onMap, onPositions, onViewfinder, onPreflight, air: airIn, ratedMin: ratedIn, clock, wx: wxIn, ground: groundIn, facing: facingIn, openSpot = null }: Props) {
  const [now] = useState<Date>(() => (clock === undefined ? new Date() : clock()))
  const [open, setOpen] = useState<number | null>(openSpot)
  const [cones, setCones] = useState(true)
  const [got, setGot] = useState<DayForecast | null>(null)
  const [groundGot, setGroundGot] = useState<{ key: string; ground: PlanGround | 'unavailable' } | null>(null)
  const [facingGot, setFacingGot] = useState<{ key: string; facing: number | null } | null>(null)
  const key = `${spot.lat},${spot.lon}`
  useEffect(() => {
    if (wxIn !== undefined) return
    let live = true
    void fetchDayForecast({ lat: spot.lat, lon: spot.lon }).then((f) => {
      if (live) setGot(f)
    })
    return () => {
      live = false
    }
  }, [spot.lat, spot.lon, wxIn])
  useEffect(() => {
    if (groundIn !== undefined) return
    let live = true
    void loadPlanGround({ lat: spot.lat, lon: spot.lon })
      .catch(() => 'unavailable' as const)
      .then((g) => {
        if (live) setGroundGot({ key: `${spot.lat},${spot.lon}`, ground: g })
      })
    return () => {
      live = false
    }
  }, [spot.lat, spot.lon, groundIn])
  useEffect(() => {
    if (facingIn !== undefined) return
    let live = true
    void coastFacing({ lat: spot.lat, lon: spot.lon }).then((c) => {
      if (live) setFacingGot({ key: `${spot.lat},${spot.lon}`, facing: oceanFacing(c) })
    })
    return () => {
      live = false
    }
  }, [spot.lat, spot.lon, facingIn])

  const ground = groundIn !== undefined ? groundIn : groundGot !== null && groundGot.key === key ? groundGot.ground : null
  const facing = facingIn !== undefined ? facingIn : facingGot !== null && facingGot.key === key ? facingGot.facing : null
  const facingKnown = facingIn !== undefined || (facingGot !== null && facingGot.key === key)
  const wx: PlanWx | null = useMemo(() => (wxIn !== undefined ? wxIn : got === null ? null : (name, at) => hourlyAt(got.hourly, name, at)), [wxIn, got])
  const lenses = useMemo(() => packedLenses(kit), [kit])
  const bodies = useMemo(() => kit.profile.bodies.filter((b) => kit.bag.bodyIds.includes(b.id)), [kit])
  /* PLAN A SHOOT v2, 7 (plan2-78): the first packed drone is the drone card's. */
  const drone = useMemo(() => kit.bag.droneIds.map((id) => kit.profile.drones.find((d) => d.id === id)).find((d) => d !== undefined) ?? null, [kit])
  const airLive = useAirspaceRead(airIn === undefined && drone !== null ? spot : null)
  const air = airIn !== undefined ? airIn : airLive
  const [ratedMin] = useState(() => ratedIn ?? keptFlightMinutes())

  const layout = useMemo(() => {
    if (ground === null || !facingKnown) return null
    return shootLayout({ moment, spot, ground: ground === 'unavailable' ? null : ground, facing, lenses, bodies })
  }, [moment, spot, ground, facing, facingKnown, lenses, bodies])
  const stored = useMemo(() => (layout === null ? null : storedPositions(layout)), [layout])
  const fly = useMemo(() => (layout === null ? null : droneSpot({ layout, moment, spot, drone, wx, air, ratedMin })), [layout, moment, spot, drone, wx, air, ratedMin])
  const storedKey = stored === null ? '' : JSON.stringify(stored)
  useEffect(() => {
    if (stored !== null) onPositions(stored)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storedKey])

  const scene = useSkyGlassNow(spot, now, null, null, null)
  const skyGround = scene.band === 'golden' ? 'golden' : scene.band === 'day' ? 'day' : 'night'
  const wind = (mps: number) => formatWind(mps, units.wind)
  const tz = moment.timeZone
  const clockOf = (d: Date) => formatShortClock(d, tz)
  const title = `${PLAN_TITLE[moment.kind]} · ${layout === null ? '' : planDay(layout)}`.replace(/ · $/, '')

  if (layout !== null && open !== null) {
    const s = layout.spots.find((x) => x.n === open)
    if (s !== undefined) {
      return (
        <PageShell kind="pplan wglass" title={`Position ${s.n}`} sub={`${spot.name} · ${shotLine(s, layout)}`} ground={skyGround} backdrop={<SkyGlass scene={scene} />} onBack={() => setOpen(null)} how={<HowWePlace />} footNote="Saved on this phone">
          <OneSpot s={s} layout={layout} moment={moment} spot={spot} units={units} wx={wx} now={now} title={PLAN_TITLE[moment.kind]} onViewfinder={onViewfinder} wind={wind} />
        </PageShell>
      )
    }
  }

  const chips = momentChips(moment, spot.lat, spot.lon).filter((c) => c.kind !== 'when')
  const cond = layout === null ? null : conditionChip(wx, layout, fly?.kind === 'grounded' ? fly : null, wind)
  const sub = layout === null ? `${spot.name} · placing the positions` : `${spot.name} · ${layout.spots.length} ${layout.spots.length === 1 ? 'spot' : 'spots'} · ${windowWords(layout)}`

  return (
    <PageShell kind="pplan wglass" title={title} sub={sub} ground={skyGround} backdrop={<SkyGlass scene={scene} />} onBack={onBack} how={<HowWePlace />} footNote="Saved on this phone">
      <div className="pplan" data-plan-page data-plan-day={layout?.date ?? ''} data-spots={layout?.spots.length ?? ''}>
        <ul className="pshot__chips" aria-label="The plan's moment" data-chips>
          {chips.map((c) => (
            <li key={c.kind + c.at} className="pshot__chip num" data-chip={c.kind} data-chip-day={layout?.date ?? ''}>
              {c.text}
            </li>
          ))}
          {cond === null ? null : (
            <li className="pshot__chip" data-chip="condition" aria-label={cond.spoken}>
              {cond.text}
            </li>
          )}
        </ul>

        {layout === null ? (
          <section className="wglass__card sglass__card" aria-label="Positions">
            <p className="sglass__small">Placing the positions on the map…</p>
          </section>
        ) : (
          <>
            <PlanMapCard layout={layout} spot={spot} cones={cones} onCones={() => setCones(!cones)} clockOf={clockOf} />
            {layout.notes.map((n) => (
              <p key={n} className="sglass__small pplan__note" data-plan-note>
                {n}
              </p>
            ))}
            {layout.spots.map((s) => (
              <SpotCard key={s.n} s={s} layout={layout} units={units} clockOf={clockOf} onOpen={() => setOpen(s.n)} />
            ))}
            {fly?.kind === 'card' ? <DroneSpotCard c={fly} layout={layout} spotName={spot.name} units={units} wind={wind} onPreflight={onPreflight} /> : null}
            {fly?.kind === 'none' ? (
              <p className="sglass__small pplan__note" data-drone-none>
                {fly.why}
              </p>
            ) : null}
            <button type="button" className="pshot__btn" data-plan-map onClick={() => onMap(stored ?? [])}>
              Open on the big map ›
            </button>
          </>
        )}
      </div>
    </PageShell>
  )
}

function PlanMapCard({ layout, spot, cones, onCones, clockOf }: { layout: ShootLayout; spot: { lat: number; lon: number }; cones: boolean; onCones: () => void; clockOf: (d: Date) => string }) {
  const span = Math.max(1, Math.round((layout.window.to.getTime() - layout.window.from.getTime()) / 60_000))
  const firstBest = layout.spots[0]?.bestAt ?? layout.window.from
  const [minute, setMinute] = useState(() => Math.max(0, Math.min(span, Math.round((firstBest.getTime() - layout.window.from.getTime()) / 60_000))))
  const at = new Date(layout.window.from.getTime() + minute * 60_000)
  const body = (b: 'sun' | 'moon') => {
    const p = bodyPosition(b, at, spot.lat, spot.lon)
    return `${b === 'sun' ? 'Sun' : 'Moon'} ${p.altitude >= 0 ? `${Math.round(p.altitude)}° up` : 'down'}, ${Math.round(p.azimuth)}° ${compassPoint(p.azimuth)}`
  }
  return (
    <section className="wglass__card sglass__card pplan__mapcard" aria-label="The plan on the map">
      <div className="pplan__mapbox">
        <Suspense fallback={<div className="pplan__map" />}>
          <PlanMiniMap layout={layout} spot={spot} at={at} cones={cones} />
        </Suspense>
      </div>
      <div className="pplan__bar">
        <input
          type="range"
          className="pplan__range"
          min={0}
          max={span}
          step={1}
          value={minute}
          aria-label="Time over the window"
          aria-valuetext={clockOf(at)}
          data-plan-time
          onChange={(e) => setMinute(Number(e.target.value))}
        />
        <div className="pplan__barline">
          <span className="num">{clockOf(layout.window.from)}</span>
          <b className="num" data-plan-time-at>
            {clockOf(at)}
          </b>
          <span className="num">{clockOf(layout.window.to)}</span>
        </div>
        <p className="sglass__small num pplan__bodies">
          {body('moon')} · {body('sun')}
        </p>
      </div>
      <button type="button" className="pshot__edit pplan__cones" aria-pressed={cones} data-plan-cones onClick={onCones}>
        {cones ? 'Cones on' : 'Cones off'}
      </button>
    </section>
  )
}

const lengthIn = (m: number, unit: 'ft' | 'm') => {
  const v = unit === 'ft' ? m / 0.3048 : m
  return Math.round(v / 10) * 10
}

const vsWords = { under: 'under', at: 'at the limit', over: 'over the limit', unknown: '' } as const

/** PLAN A SHOOT v2, 7 (board PS_Drone; plan2-78): the drone card. Every number is src/core/droneSpot.ts's. */
function DroneSpotCard({ c, layout, spotName, units, wind, onPreflight }: { c: DroneCard; layout: ShootLayout; spotName: string; units: Units; wind: (mps: number) => string; onPreflight?: () => void }) {
  const [saved, setSaved] = useState(false)
  const unit = units.distance === 'm' ? 'm' : 'ft'
  const span = spanWords(c.window, layout.timeZone)
  const shadow = shadowWords(c.shadow)
  const frame = `${lengthIn(c.frame.longM, unit).toLocaleString('en-US')} × ${lengthIn(c.frame.shortM, unit).toLocaleString('en-US')} ${unit}`
  const b = c.battery
  const battery = `~${b.usableMin} min a battery (${b.ratedMin} min rated${b.tempC === null ? ', no temperature' : `, ${formatTemperature(b.tempC, units.temperature)}`}) · ${b.batteries} for the ${b.windowMin} min window`
  const lines = [`Frame ${frame} on the ground, ${c.camera.name} ${c.camera.equiv35}mm straight down.`, c.airspace.words, `Battery: ${battery}.`]
  return (
    <section className="wglass__card sglass__card pplan__card pplan__drone" aria-label="Drone spot" data-drone-spot data-drone-shot={c.shot}>
      <div className="pplan__cardhead">
        <span className="pplan__n pplan__n--drone" aria-hidden="true">
          D
        </span>
        <b className="pplan__shot">{c.shotWords}</b>
      </div>
      <dl className="pplan__facts">
        <dt>When</dt>
        <dd className="num" data-drone-window>
          {span} · {c.battery.windowMin} min
        </dd>
        <dt>Height</dt>
        <dd>
          <span className="num" data-drone-height>
            {c.heightFt} ft
          </span>
          , {c.heightWhy}
        </dd>
        <dt>Frame</dt>
        <dd data-drone-frame>
          <span className="num">{frame}</span> on the ground, {c.camera.name} {c.camera.equiv35}mm straight down{c.alongDeg === null ? '' : `, the long side along the pier (${Math.round(c.alongDeg)}°)`}
          {shadow === null ? '' : `; ${shadow}`}
        </dd>
        <dt>Wind</dt>
        <dd>
          <ul className="pplan__wind" data-drone-wind>
            {[...c.wind].reverse().map((r) => (
              <li key={r.ft} className={`pplan__windrow pplan__windrow--${r.vsLimit}`} data-wind-ft={r.ft}>
                <span className="num">{r.ft === 0 ? 'Ground' : `${r.ft} ft`}</span>
                <span className="num">
                  {r.mps === null ? '–' : wind(r.mps)} · gusts {r.gustMps === null ? '–' : wind(r.gustMps)}
                </span>
                <span>{vsWords[r.vsLimit]}</span>
              </li>
            ))}
          </ul>
          <span className="sglass__small">{c.limitMps === null ? `No wind limit recorded for the ${c.droneName}` : `${c.droneName} limit ${wind(c.limitMps)}, the maker's`}</span>
        </dd>
        <dt>Airspace</dt>
        <dd data-drone-airspace={c.airspace.laanc}>{c.airspace.words}</dd>
        <dt>TFRs</dt>
        <dd>
          <a className="pplan__link" href={TFR_URL} target="_blank" rel="noopener noreferrer" data-drone-tfr>
            Check tfr.faa.gov ›
          </a>{' '}
          <span className="sglass__small">for the day; other NOTAMs are not checked here</span>
        </dd>
        <dt>Battery</dt>
        <dd className="num" data-drone-battery>
          {battery}
        </dd>
      </dl>
      <div className="pshot__buttons">
        <button
          type="button"
          className="pshot__btn"
          data-drone-calendar
          onClick={() => {
            saveText(droneIcs(c, spotName, layout.date, layout.timeZone, lines, new Date()), 'text/calendar;charset=utf-8', droneIcsFilename(layout.date))
            setSaved(true)
          }}
        >
          {saved ? 'Calendar file made' : 'Add to calendar'}
        </button>
        {onPreflight === undefined ? null : (
          <button type="button" className="pshot__btn" data-drone-preflight onClick={onPreflight}>
            Preflight
          </button>
        )}
      </div>
    </section>
  )
}

function opticLine(s: PlanSpot): string {
  if (s.optic === null) return 'No lens in the kit: add one to plan a focal length'
  const body = s.optic.bodyName === null ? `no body in the kit, worked out for ${sensorLabel(s.optic.sensor).toLowerCase()}` : s.optic.bodyName
  return `${body} · ${s.optic.lensName} at ${s.optic.focalMm}mm`
}

function SpotCard({ s, layout, units, clockOf, onOpen }: { s: PlanSpot; layout: ShootLayout; units: Units; clockOf: (d: Date) => string; onOpen: () => void }) {
  const settings = spotSettings(s, layout)
  return (
    <section className="wglass__card sglass__card pplan__card" aria-label={`Position ${s.n}`} data-plan-spot={s.n} data-role={s.role} data-light={s.light}>
      <div className="pplan__cardhead">
        <span className="pplan__n num" aria-hidden="true">
          {s.n}
        </span>
        <b className="pplan__shot">{shotLine(s, layout)}</b>
      </div>
      <dl className="pplan__facts">
        <dt>Best</dt>
        <dd className="num">{clockOf(s.bestAt)}</dd>
        <dt>Stand</dt>
        <dd>{standWords(s, layout, units.distance)}</dd>
        <dt>Kit</dt>
        <dd>{opticLine(s)}</dd>
        <dt>Settings</dt>
        <dd className="num">{settings.words}</dd>
        <dt>Support</dt>
        <dd>{support(s, layout)}</dd>
        <dt>Light</dt>
        <dd>
          {LIGHT_WORDS[s.light]}: {LIGHT_SAY[s.light]}
        </dd>
      </dl>
      <button type="button" className="pshot__btn pplan__open" data-open-spot={s.n} onClick={onOpen}>
        Steps, settings and the line-up ›
      </button>
    </section>
  )
}

function OneSpot({ s, layout, moment, spot, units, wx, now, title, onViewfinder, wind }: { s: PlanSpot; layout: ShootLayout; moment: PlanMoment; spot: { name: string; lat: number; lon: number }; units: Units; wx: PlanWx | null; now: Date; title: string; onViewfinder: () => void; wind: (mps: number) => string }) {
  const clockOf = (d: Date) => formatShortClock(d, layout.timeZone)
  const steps = planSteps(layout, moment, spot)
  const settings = spotSettings(s, layout)
  const pct = moonFramePct(s, layout, spot)
  const risk = weatherRisk(wx, layout, now)
  const [saved, setSaved] = useState(false)
  const lines = layout.spots.map((x) => `${x.n}. ${shotLine(x, layout)}, ${clockOf(x.bestAt)}. ${standWords(x, layout, units.distance)} ${opticLine(x)}. ${spotSettings(x, layout).words}.`)
  const pctWords = (v: number) => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10)
  return (
    <div className="pplan" data-one-spot={s.n}>
      <section className="wglass__card sglass__card" aria-label="Where to stand">
        <p className="wglass__label sglass__label">Where to stand</p>
        <p className="pplan__lead" data-stand-words>
          {standWords(s, layout, units.distance)}
        </p>
        <p className="sglass__small">
          {s.ground === 'sand' ? 'On the sand the map has here, not in the water or a building.' : 'Just up from the water the map has here; the map has no sand mapped on this stretch.'} Best at <span className="num">{clockOf(s.bestAt)}</span>.
        </p>
      </section>
      <section className="wglass__card sglass__card" aria-label="Kit and settings">
        <p className="wglass__label sglass__label">Kit and settings</p>
        <p className="pplan__lead">{opticLine(s)}</p>
        <p className="num" data-spot-settings>
          {settings.words}
        </p>
        {pct === null || s.optic === null ? null : (
          <p className="sglass__small num" data-moon-size>
            The moon is {pctWords(pct)}% of the frame’s height at {s.optic.focalMm}mm on {sensorLabel(s.optic.sensor).toLowerCase()}.
          </p>
        )}
        <p className="sglass__small">
          {support(s, layout)}. {LIGHT_WORDS[s.light]}: {LIGHT_SAY[s.light]}.
        </p>
      </section>
      <section className="wglass__card sglass__card" aria-label="Steps">
        <p className="wglass__label sglass__label">Steps</p>
        <ol className="pplan__steps" data-steps>
          {steps.map((st) => (
            <li key={st.title + st.at.getTime()} className="pplan__step" data-step={st.title}>
              <span className="pplan__stepat num">{clockOf(st.at)}</span>
              <span className="pplan__stepbody">
                <b>{st.title}</b> {st.what}
                {st.settings === null ? null : <span className="pplan__stepset num">{st.settings}</span>}
              </span>
            </li>
          ))}
        </ol>
      </section>
      <section className="wglass__card sglass__card" aria-label="Weather is the risk" data-weather-risk>
        <p className="wglass__label sglass__label">Weather is the risk</p>
        <p className="pplan__lead">{risk.risk.tone === 'unknown' ? 'The forecast did not say for this time yet.' : `${risk.risk.word} at ${clockOf(s.bestAt)}.`}</p>
        <p className="sglass__small num">
          Cloud {risk.cloudPct === null ? '–' : `${Math.round(risk.cloudPct)}%`} · rain chance {risk.rainPct === null ? '–' : `${Math.round(risk.rainPct)}%`} · gusts to {risk.gustMps === null ? '–' : wind(risk.gustMps)}
        </p>
        <p className="sglass__small" data-check-again>
          We check again when you open this; look again {planDayOf(risk.checkAgain, layout)} at <span className="num">{clockOf(risk.checkAgain)}</span>.
        </p>
      </section>
      <div className="pshot__buttons">
        <button
          type="button"
          className="pshot__btn"
          data-add-calendar
          onClick={() => {
            saveText(planIcs(layout, moment, spot.name, title, lines, new Date(), spot), 'text/calendar;charset=utf-8', planIcsFilename(layout))
            setSaved(true)
          }}
        >
          {saved ? 'Calendar file made' : 'Add to calendar'}
        </button>
        <button type="button" className="pshot__btn" data-viewfinder onClick={onViewfinder}>
          Viewfinder
        </button>
      </div>
    </div>
  )
}

const planDayOf = (d: Date, l: ShootLayout) => {
  const day = new Intl.DateTimeFormat('en-US', { weekday: 'short', day: 'numeric', timeZone: l.timeZone }).formatToParts(d)
  const wd = day.find((p) => p.type === 'weekday')?.value ?? ''
  const dd = day.find((p) => p.type === 'day')?.value ?? ''
  return `${wd} ${dd}`
}

function HowWePlace() {
  return (
    <>
      <p>Every position is worked out on this phone. The pier is the one the map draws (OpenStreetMap through the map tiles), and its end out over the water is the target.</p>
      <p>Position 1 stands on the one beach point from which the pier end sits on the moon or the sun when it is 2° up, clear of the haze; it slides along the beach as the moon moves. Position 2 fits the whole pier and the moon in the widest lens. Position 3, with a second lens, stands on the far side of the pier.</p>
      <p>Every stand point is on the map's sand, not in the water and not in a building. The light is front, side, back or silhouette from where the sun is at the best time. Settings are a starting point, not an answer; where there is no table row the page says to meter it.</p>
      <p>With a drone packed, its card is a top-down: golden hour, landed 10 minutes before position 1. The height is the lowest 50 ft step whose frame spans the pier, never over 400 ft or the FAA grid's ceiling here; the frame is the drone camera's field of view straight down from it. The wind by height is the forecast's 10 m and 120 m, the gust carried up; gusts over the drone's published limit leave the card out and the chip says so. Airspace is the app's own copy of the FAA data, which never says the air is open; TFRs are on the FAA's site.</p>
      <p>Times are on the spot's own clock.</p>
    </>
  )
}
