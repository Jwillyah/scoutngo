import { disagreeLine } from '../core/stationWind.ts'
import { stationLine } from '../core/markerReadout.ts'
import { agoWords, MAX_AGE_MS } from '../lib/nearWind.ts'
import { useEffect, useState } from 'react'
import type { LatLon } from '../core/geo.ts'
import { squareThumb, type GroundPicture } from '../lib/thumb.ts'
import { CIRCLE_M, windSide, type WindSide } from '../core/coastFacing.ts'
import { compassPoint } from '../core/field.ts'
import { STABILITY_WORD } from '../core/localWind.ts'
import { formatClock, formatHour, formatShortHour } from '../core/timezone.ts'
import { overRated, windTo } from '../core/windModels.ts'
import { AGREE_MPS, beachLine, hourIndexOf, cardinalBoxes, DIAL_C, DIAL_SIZE, dialLabels, dialSectors, dialShown, modelsAgreeing, RING_R, sectorPath, windFlip } from '../core/windDial.ts'
import { WIND_DIAL_INLAND, WIND_ONE_PAGE } from '../config/flags.ts'
import { WindPageBody } from './WindChartsBody.tsx'
import { useWindPage } from '../lib/useWindPage.ts'
import { coastFacing } from '../lib/coast.ts'
import { retrying } from '../lib/retrying.ts'
import { useBriefWind } from '../lib/useBriefWind.ts'
import { calmDirection, droneWindAt, isCalm, windAt, windHours, windWords, type WindNow } from '../lib/windNow.ts'
import type { WindHour } from '../core/layerTimeline.ts'
import { hoursSaid } from '../core/windCharts.ts'
import { saneAloft } from '../core/windProfile.ts'
import { useStationObs, type StationNow } from '../lib/useStationObs.ts'
import type { DetailId } from '../lib/detailTabs.ts'
import { formatRange, formatWind, windIn, windUnitLabel, type Units } from '../lib/units.ts'
import { fetchMeasuredWind, fetchWindModels, MODEL_NAME, WIND_MODELS, type Measured, type WindModels } from '../lib/windModelsData.ts'
import { DCard, DetailShell } from './DetailShell.tsx'

/*
 * WIND, v2 (Batch N, Section 3; board "DETAIL v2 · Wind"). The new home's
 * look: speed, direction, onshore or offshore and the gusts in one headline;
 * a compass with THIS beach drawn at its real angle, tinted by what a wind
 * from each side does to it, and an arrow where the wind goes; the
 * next 12 hours as arrows coloured the same way, with the hour it turns;
 * tiles for 400 ft (when a drone is in play), the nearest station now and
 * how far apart the five models are.
 *
 * ONE ONSHORE / OFFSHORE: windToBeach (src/core/coastFacing.ts) for the tag,
 * the dial's tint (src/core/windDial.ts asks it per degree) and the hours.
 * The facing is the map tiles' (src/lib/coast.ts coastFacing).
 */
export interface WindPageV2Props {
  venue: LatLon
  placeName: string
  timeZone: string
  units: Units
  ground: string
  onBack: () => void
  onSwitch: (id: DetailId) => void
  onMap: () => void
  /** Shown as the 400 ft tile only when given: the lead passes it when showsDrone (src/lib/activities.ts) holds. */
  drone?: { name: string; maxWindMps: number | null } | null
  /** Batch Flow, Section 6: Map, the map's moving wind at the spot. */
  onWindMap?: () => void
}

/** null while asking; 'inland' with no sea in reach; 'unavailable' when the tiles did not load. */
export type FacingState = number | 'inland' | 'unavailable' | null

export interface WindData {
  models: WindModels | null
  measured: Measured[]
}

function useMinute(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  return now
}

/*
 * Batch FIX, Section 1.3 (17 Nov, 7:06: "the now arrow pointed E while the
 * wind was from NE"). The bearing was right (where the wind goes, tested per
 * octant in src/components/arrowBearings.test.tsx): the glyph was a notched
 * arrowhead whose long back edge, at 22 px and turned toward the SW, read as
 * a flag pointing sideways. Now a block arrow, a shaft and a head, that
 * reads one way only.
 */
export const HOUR_ARROW = 'M-1.3 7 L-1.3 -1 L-4.8 -1 L0 -7.5 L4.8 -1 L1.3 -1 L1.3 7 Z'

/*
 * SIMPLE-8, 4.12: Surf › Wind is the one Wind page's Charts (src/components/
 * WindChartsBody.tsx), the beach (or water) card first, in the Surf · Tide ·
 * Wind · Buoys shell; no Data | Map toggle, and the map icon at the top right
 * is the Wind map (onWindMap). The v2 page below stays behind
 * src/config/flags.ts WIND_ONE_PAGE.
 */
export function WindPageV2(props: WindPageV2Props) {
  return WIND_ONE_PAGE ? <WindPageOne {...props} /> : <WindPageV2Old {...props} />
}

function WindPageOne({ venue, timeZone, units, ground, onBack, onSwitch, onMap, drone = null, onWindMap }: WindPageV2Props) {
  const d = useWindPage(venue)
  return (
    <DetailShell id="wind" ground={ground} onBack={onBack} onSwitch={onSwitch} onMap={onWindMap ?? onMap} how={<WindHow now={d.now} data={d.loaded} facing={d.facing} unit={units.wind} lean={d.stationObs} timeZone={timeZone} />}>
      <WindPageBody d={d} venue={venue} timeZone={timeZone} units={units} droneMps={drone?.maxWindMps ?? null} droneName={drone?.name ?? null} beachFirst />
    </DetailShell>
  )
}

function WindPageV2Old({ venue, placeName, timeZone, units, ground, onBack, onSwitch, onMap, drone = null, onWindMap }: WindPageV2Props) {
  const now = useMinute()
  const key = `${venue.lat},${venue.lon}`
  const [data, setData] = useState<{ key: string; value: WindData } | null>(null)
  const [facing, setFacing] = useState<{ key: string; value: FacingState } | null>(null)
  useEffect(() => {
    let live = true
    const at = { lat: venue.lat, lon: venue.lon }
    /* Batch Map A3/A4: the models are asked again (5 s, 20 s, 60 s, and when the network comes back) until they arrive; the page shows the one wind now meanwhile. */
    const stop = retrying(async () => {
      const [models, measured] = await Promise.all([fetchWindModels(at).catch(() => null), fetchMeasuredWind(at).catch(() => [])])
      if (live) setData({ key, value: { models, measured } })
      return models !== null
    })
    void coastFacing(at)
      .then((f) => {
        if (live) setFacing({ key, value: typeof f === 'string' ? f : f.facing })
      })
      .catch(() => {
        if (live) setFacing({ key, value: 'unavailable' })
      })
    return () => {
      live = false
      stop()
    }
  }, [key, venue.lat, venue.lon])
  /* The one wind now (src/lib/windNow.ts): the briefing's wind through the forecast cache, as the home reads it (src/lib/useBriefWind.ts). */
  const wx = useBriefWind(venue) ?? null
  const loaded = data !== null && data.key === key ? data.value : null
  const face = facing !== null && facing.key === key ? facing.value : null
  /* Batch MAP2, Section 2: leaned toward a station within 15 km that reported in the last hour, as the home. */
  const stationObs = useStationObs(venue)
  const shared = windAt(wx, now, stationObs)
  /* Batch SIMPLE-4, 3.4: "At 400 ft" is the one wind at 400 ft (droneWindAt), the home's Drone tile's, never under 0.9 of the headline. */
  const aloft = droneWindAt(wx, now, stationObs, now)
  /* SIMPLE-8, 4.13: the hour strip's hours are the one wind by the hour (windHours), the home Wind tile's and Charts'. */
  const hourFrom = new Date(Math.floor(now.getTime() / 3_600_000) * 3_600_000)
  const hourly = { from: hourFrom, hours: windHours(wx, { from: hourFrom, hours: STRIP_HOURS }, stationObs, now) }
  return (
    <DetailShell id="wind" ground={ground} onBack={onBack} onSwitch={onSwitch} onMap={onMap} how={<WindHow now={now} data={loaded} facing={face} unit={units.wind} lean={stationObs} timeZone={timeZone} />}>
      {onWindMap === undefined ? null : (
        /* Batch Flow, Section 6 (boards D_Wind, D_WindMap): Data here; Map is the map's moving wind at the spot. */
        <div className="ui-seg dwind__mode" role="tablist" aria-label="Data or map">
          <button type="button" role="tab" aria-selected className="ui-seg__opt ui-seg__opt--on">
            Data
          </button>
          <button type="button" role="tab" aria-selected={false} className="ui-seg__opt" onClick={onWindMap}>
            Map
          </button>
        </div>
      )}
      <WindContent now={now} data={loaded} facing={face} placeName={placeName} timeZone={timeZone} units={units} drone={drone} shared={shared} aloftMps={aloft?.mps ?? null} photo={squareThumb(venue)} near={stationObs} hourly={hourly} />
    </DetailShell>
  )
}

const KIND_WORD: Record<WindSide, string> = { offshore: 'Offshore', 'cross-offshore': 'Cross-offshore', 'cross-shore': 'Cross-shore', 'cross-onshore': 'Cross-onshore', onshore: 'Onshore' }
const STRIP_HOURS = 12
/** One arrow every this many hours across the twelve: six, as on the board. */
const STRIP_STEP = 2

export function WindContent({ now, data, facing, placeName, timeZone, units, drone, shared = null, aloftMps = null, photo = null, near = null, hourly = null }: { now: Date; data: WindData | null; facing: FacingState; placeName: string; timeZone: string; units: Units; drone: { name: string; maxWindMps: number | null } | null; shared?: WindNow | null; aloftMps?: number | null; photo?: GroundPicture | null; near?: StationNow | null; /** SIMPLE-8, 4.13: the one wind by the hour from the hour holding now (src/lib/windNow.ts windHours); the models' median only while it has said nothing. */ hourly?: { from: Date; hours: readonly WindHour[] } | null }) {
  const unit = units.wind
  const say = (mps: number | null) => {
    const v = windIn(mps, unit)
    return v === null ? '—' : `${Math.round(v)} ${windUnitLabel(unit)}`
  }
  const face = typeof facing === 'number' ? facing : null
  const models = data?.models ?? null
  const i = models === null ? -1 : hourIndexOf(models.hours, now)
  /* Calm has no direction (src/lib/windNow.ts calmDirection; Batch QA, Section 0B): no arrow, no side, under 3 kt. */
  const hour0 = models === null || i < 0 ? null : models.byLevel.ground[i]
  const hour = hour0 === null || hour0 === undefined ? hour0 : { ...hour0, from: calmDirection(hour0.median, hour0.from) }
  const kicker = <p className="dwind__kick">{placeName === '' ? 'Now' : `${placeName} · now`}</p>

  if (data === null || models === null || hour === null) {
    /* Batch Map A4: never a dash and a blank page. The one wind now (the home's) when it is here, the beach on the dial, and that the models are still being asked. */
    const sKind = shared === null || shared.fromDeg === null || face === null ? null : windSide(shared.fromDeg, face)
    return (
      <>
        <div className="dhead">
          {kicker}
          <p className="dhead__big" data-shared="wind" data-value={windWords(shared, unit) ?? ''}>
            {shared === null ? '—' : say(shared.mps)}
          </p>
          <p className="dhead__line" data-wind-headline>
            {shared === null ? '' : `${shared.fromDeg === null ? (isCalm(shared.mps) ? 'Light and variable' : 'No one direction') : `from the ${compassPoint(shared.fromDeg)}`}${sKind === null ? '' : ` · ${KIND_WORD[sKind].toLowerCase()}`}${shared.gustMps === null ? '' : ` · gusts ${say(shared.gustMps)}`}`}
          </p>
          <p className="dhead__line dwind__wait" role="status">
            {data === null ? 'Reading five forecasts…' : 'Models still loading · retrying'}
          </p>
        </div>
        {shared === null || !dialShown(face, WIND_DIAL_INLAND) ? null : (
          <div className="dwind__dialbox">
            <Dial facing={face} fromDeg={shared.fromDeg} />
          </div>
        )}
      </>
    )
  }

  const kind = hour.from === null || face === null ? null : windSide(hour.from, face)
  /* Batch Map A2: the headline is the one wind now (the home's); the models draw the rest. */
  const headFrom = shared === null ? hour.from : shared.fromDeg
  const headGust = shared === null ? hour.gust : shared.gustMps
  const headKind = headFrom === null || face === null ? null : windSide(headFrom, face)
  /*
   * SIMPLE-8, 4.13: 9 Dec 8:32 the strip said 4 at 11a, 5 at 1p, 3 at 3p while the home said 10a / 12p / 2p:
   * the five models' median, and from the NEAREST hour (hourIndexOf rounds at half past, so at 8:32 "now" was
   * 9 AM's and every label an hour off the home's). Now the one wind by the hour, from the hour holding now,
   * the home tile's hours; the models' median only while that has said nothing.
   */
  const one = hourly !== null && hoursSaid(hourly.hours) > 0 ? hourly : null
  const rows: { at: Date; r0: { median: number | null; from: number | null; gust: number | null } }[] = one === null
    ? models.byLevel.ground.slice(i, i + STRIP_HOURS).map((m0, k) => ({ at: models.hours[i + k], r0: m0 }))
    : one.hours.map((o, k) => ({ at: new Date(one.from.getTime() + k * 3_600_000), r0: { median: o.mps, from: o.fromDeg, gust: o.gustMps } }))
  const hours = rows.map(({ at, r0 }, k) => {
    const r = { ...r0, from: calmDirection(r0.median, r0.from) }
    /* Batch NOW, Section 2.1: the first hour is now, the headline's wind and side, so the strip's words agree with it. */
    if (k === 0 && shared !== null) return { at, r, kind: headKind }
    return { at, r, kind: r.from === null || face === null ? null : windSide(r.from, face) }
  })
  const flip = windFlip(hours)
  const shown = hours.filter((_, k) => k % STRIP_STEP === 0)
  /*
   * Batch SIMPLE-4, 3.4: the one wind at 400 ft (droneWindAt, the home's). Without the
   * briefing's series yet, the models' 120 m median under the same floor (saneAloft), so
   * 400 ft is never under 0.9 of the headline. It read the raw median: 8 kt under 18 kt.
   */
  const at400 = aloftMps ?? saneAloft(shared?.mps ?? hour.median, models.byLevel['120m'][i]?.median ?? null)?.mps ?? null
  /* The page's own measured list, only when fresh; the nearest-freshest station first. */
  const listed = data.measured.find((m) => !m.source.startsWith('buoy')) ?? null
  const station = listed !== null && now.getTime() - listed.at.getTime() <= MAX_AGE_MS ? listed : null
  const nearNow = near !== null && now.getTime() - near.at.getTime() <= MAX_AGE_MS ? near : null
  const tileObs = nearNow ?? station
  const agree = modelsAgreeing(
    Object.values(models.perModel).map((s) => s[i] ?? null),
    hour.median,
  )
  const rated = drone?.maxWindMps ?? null
  /* Batch NOW, Section 2.2: the headline and the nearest coastal station, carried to 10 m here, more than DISAGREE_KT apart: both said. */
  const disagree = disagreeLine(shared === null ? null : shared.mps * 1.943844, nearNow?.coast ?? null)

  return (
    <>
      <div className="dhead">
        {kicker}
        <p className="dhead__big" data-shared="wind" data-value={windWords(shared ?? { mps: hour.median ?? 0, fromDeg: hour.from, gustMps: hour.gust }, unit) ?? ''}>
          {say(shared?.mps ?? hour.median)}
          {/* Batch TRUTH, Section 3: the tag is the headline wind's side (the one wind now), the same as the line under it; it read "cross-onshore" over "offshore". */}
          {headKind === null ? null : <span className={`dwind__tag dwind__tag--${headKind}`}>{KIND_WORD[headKind]}</span>}
        </p>
        <p className="dhead__line" data-wind-headline>
          {headFrom === null ? (isCalm(shared?.mps ?? hour.median) ? 'Light and variable' : 'No one direction') : `from the ${compassPoint(headFrom)}`}
          {headKind === null ? '' : ` · ${KIND_WORD[headKind].toLowerCase()}`}
          {headGust === null ? '' : ` · gusts ${say(headGust)}`}
        </p>
        {/* Batch FIX, Section 1: the station the headline leans to, under it (the one pick, src/lib/useStationObs.ts); when the two are far apart, both said. */}
        {disagree !== null ? (
          <p className="dhead__line dwind__disagree" data-wind-disagree data-wind-station={nearNow?.id ?? ''}>
            {disagree}
          </p>
        ) : nearNow === null ? null : (
          <p className="dhead__line dwind__station" data-wind-station={nearNow.id}>
            {stationLine(nearNow.label, windIn(nearNow.rawMps, unit), nearNow.fromDeg, windUnitLabel(unit), agoWords(nearNow.at, now))}
          </p>
        )}
      </div>

      {/* Addendum 4, E2: the circle only at a real beach, the coastline under it (src/core/windDial.ts dialShown). */}
      {dialShown(face, WIND_DIAL_INLAND) ? (
        <div className="dwind__dialbox">
          <Dial facing={face} fromDeg={headFrom} photo={photo} />
          <p className="dwind__note">
            {face === null
              ? facing === 'inland'
                ? `No beach within ${formatRange(CIRCLE_M, units.distance)} to draw · arrow points where the wind goes`
                : facing === 'unavailable'
                  ? 'The map tiles for the beach didn\'t load · arrow points where the wind goes'
                  : 'Finding the beach… · arrow points where the wind goes'
              : 'dashed line = the beach · arrow points where the wind goes'}
          </p>
        </div>
      ) : null}

      <DCard label="Next 12 hours" className="dwind__hours">
        <div className="dwind__strip">
          {shown.map(({ at, r, kind: k }, n) => (
            <div key={at.getTime()} className={`dwind__h${k === null ? '' : ` dwind__h--${k}`}`} data-kind={k ?? 'none'}>
              <span className="dwind__ht">{n === 0 ? 'now' : formatShortHour(at, timeZone)}</span>
              <svg viewBox="-8 -8 16 16" className="dwind__ha" aria-hidden="true">
                {(n === 0 && shared !== null ? shared.fromDeg : r.from) === null ? <circle r={2} /> : <path d={HOUR_ARROW} transform={`rotate(${windTo((n === 0 && shared !== null ? shared.fromDeg : r.from) as number).toFixed(0)})`} data-to={Math.round(windTo((n === 0 && shared !== null ? shared.fromDeg : r.from) as number))} />}
              </svg>
              {/* Batch NOW, Section 2.1: "now" is the headline's one value, not the models' median. */}
              <span className="dwind__hs" {...(n === 0 ? { 'data-wind-now': '' } : {})}>{n === 0 && shared !== null ? Math.round(windIn(shared.mps, unit) ?? 0) : r.median === null ? '—' : Math.round(windIn(r.median, unit) ?? 0)}</span>
            </div>
          ))}
        </div>
        {face === null ? null : (
          <p className="dwind__flip" data-flip={flip?.to ?? 'none'}>
            {flip === null ? (kind === null ? '' : `${KIND_WORD[kind]} all 12 hours`) : `Turns ${KIND_WORD[flip.to].toLowerCase()} around ${formatHour(flip.at, timeZone)}`}
          </p>
        )}
      </DCard>

      <DCard className="dwind__tiles">
        {drone === null ? null : (
          <div className="dwind__tile">
            <p className="dcard__label">At 400 ft</p>
            <p className="dwind__big" data-at400>{say(at400)}</p>
            {rated !== null && overRated(at400, rated) ? <p className="dwind__line">over rated {say(rated)}</p> : null}
          </div>
        )}
        <div className="dwind__tile dwind__tile--near">
          {/* Batch TRUTH, Section 3: the freshest of the nearest three (src/lib/nearWind.ts), its age, none past 75 minutes. */}
          <p className="dcard__label dwind__nearlabel">Nearest station</p>
          {/* What the station itself reads, and how high (Batch NOW, Section 2: the headline leans to it carried to 10 m over the beach). */}
          <p className="dwind__big" data-near={nearNow?.label ?? station?.source ?? ''}>{tileObs === null ? '—' : `${say(nearNow?.rawMps ?? tileObs.mps)}${tileObs.fromDeg === null ? '' : ` ${compassPoint(tileObs.fromDeg)}`}`}</p>
          <p className="dwind__line">{nearNow === null ? (station === null ? 'none answered' : `${station.source} · ${agoWords(station.at, now)}`) : `${nearNow.label} · ${agoWords(nearNow.at, now)} · ${nearNow.norm.heightKnown ? `${Math.round(nearNow.norm.sensorM)} m up` : 'height not published'}`}</p>
        </div>
        <div className="dwind__tile">
          <p className="dcard__label">Models</p>
          <p className="dwind__big">{agree === null ? '—' : agree.agree === agree.of ? `${agree.of} agree` : `${agree.agree} of ${agree.of}`}</p>
          <p className="dwind__line">{agree === null ? 'no speed said' : `within ${say(AGREE_MPS)}`}</p>
        </div>
      </DCard>
    </>
  )
}

/** The compass: the tint from windToBeach, the letters, the beach (dashed), offshore and onshore, and the arrow where the wind goes. */
export function Dial({ facing, fromDeg, photo = null }: { facing: number | null; fromDeg: number | null; photo?: GroundPicture | null }) {
  const labels = facing === null ? [] : dialLabels(facing)
  const line = facing === null ? null : beachLine(facing)
  /* The picture shows once every tile has loaded; a failed one is never drawn (WebKit draws a broken-image mark in its place). SIMPLE-8d-1e: map tiles composed here, not one export round the spot. */
  const [shown, setShown] = useState<{ key: string; loaded: number; failed: boolean } | null>(null)
  const mine = photo !== null && shown !== null && shown.key === photo.key ? shown : null
  const state = photo === null || mine === null ? null : mine.failed ? false : mine.loaded >= photo.tiles.length ? true : null
  const onTile = (key: string, ok: boolean) =>
    setShown((s) => {
      const was = s !== null && s.key === key ? s : { key, loaded: 0, failed: false }
      return ok ? { ...was, loaded: was.loaded + 1 } : { ...was, failed: true }
    })
  return (
    <svg className="dwind__dial" viewBox={`0 0 ${DIAL_SIZE} ${DIAL_SIZE}`} role="img" aria-label={fromDeg === null ? 'Compass' : `Compass: the wind comes from the ${compassPoint(fromDeg)} and goes toward the ${compassPoint(windTo(fromDeg))}`}>
      <circle className="dwind__face" cx={DIAL_C} cy={DIAL_C} r={RING_R} />
      {photo === null || state === false ? null : (
        /* Batch Flow, Section 6 (board D_Wind): the spot from above, faded, under the dial: the real coastline under the beach line. */
        <>
          <clipPath id="dialClip">
            <circle cx={DIAL_C} cy={DIAL_C} r={RING_R} />
          </clipPath>
          <g clipPath="url(#dialClip)" className={`dwind__photo${state === true ? ' dwind__photo--on' : ''}`}>
            {photo.tiles.map((t) => (
              /* A hair over the tile's size, so no seam shows between neighbours. */
              <image key={t.href} href={t.href} x={DIAL_C - RING_R + t.left * RING_R * 2} y={DIAL_C - RING_R + t.top * RING_R * 2} width={t.size * RING_R * 2 + 0.3} height={t.size * RING_R * 2 + 0.3} preserveAspectRatio="none" onLoad={() => onTile(photo.key, true)} onError={() => onTile(photo.key, false)} />
            ))}
          </g>
        </>
      )}
      {facing === null
        ? null
        : dialSectors(facing).map((s) => (
            <path key={s.start} className={`dwind__sector dwind__sector--${s.kind}`} d={sectorPath(s)} data-kind={s.kind} />
          ))}
      <circle className="dwind__ring" cx={DIAL_C} cy={DIAL_C} r={RING_R} />
      {line === null ? null : <line className="dwind__beach" {...line} data-beach />}
      {cardinalBoxes().map((c) => (
        <text key={c.text} className="dwind__card" x={c.x} y={c.y} textAnchor="middle" dominantBaseline="central">
          {c.text}
        </text>
      ))}
      {labels.map((l) => (
        <text key={l.text} className={`dwind__lab dwind__lab--${l.text}`} x={l.x} y={l.y} textAnchor="middle" dominantBaseline="central" data-label={l.text}>
          {l.text}
        </text>
      ))}
      {fromDeg === null ? null : (
        /* Where the wind GOES: from the rim it comes from, through the middle, to the rim it blows toward. */
        <g transform={`rotate(${windTo(fromDeg).toFixed(1)} ${DIAL_C} ${DIAL_C})`} className="dwind__arrow" data-to={Math.round(windTo(fromDeg))}>
          <line x1={DIAL_C} y1={DIAL_C + RING_R - 6} x2={DIAL_C} y2={DIAL_C - RING_R + 22} />
          <path d={`M${DIAL_C} ${DIAL_C - RING_R + 6} L${DIAL_C + 9} ${DIAL_C - RING_R + 24} L${DIAL_C - 9} ${DIAL_C - RING_R + 24} Z`} />
          <circle cx={DIAL_C} cy={DIAL_C} r={6} />
        </g>
      )}
    </svg>
  )
}

/** "How we got this": the models, 400 ft and the air's state, the station, the beach. */
export function WindHow({ now, data, facing, unit, lean = null, timeZone = 'UTC' }: { now: Date; data: WindData | null; facing: FacingState; unit: Units['wind']; lean?: StationNow | null; timeZone?: string }) {
  const models = data?.models ?? null
  const i = models === null ? -1 : hourIndexOf(models.hours, now)
  const aloft = models === null || i < 0 ? null : models.aloft[i]
  const stations = data?.measured ?? []
  return (
    <>
      {/* Batch MAP2, Section 2. */}
      <p>
        Now: the forecast's wind{lean === null ? ', none of the three stations nearest (within 30 km, airports and NOAA coastal) reported in the last 75 minutes.' : `, leaned toward ${lean.label}'s report at ${formatClock(lean.at, timeZone)} (${formatWind(lean.mps, unit)} at 10 m here). One station for every screen: of the three nearest, a report under 75 minutes old (under 30 when two or more are), at a beach the coast's station first, kept for 30 minutes once picked. The lean fades back to the forecast over three hours.`}
      </p>
      <p>Models: {WIND_MODELS.map((m) => MODEL_NAME[m]).join(', ')}, through Open-Meteo: the next 12 hours and the spread are their median (the big number is the wind now, above). “Agree”: a model’s ground speed within {formatWind(AGREE_MPS, unit)} of that median.</p>
      <p>Direction: the circular mean of where the models say it comes from. Arrows point where it goes. Gusts: the highest any model gives.</p>
      <p>
        400 ft: the models’ 120 m level.
        {aloft === null ? '' : ` This hour about ${aloft.factor.toFixed(1)}× the ground wind (${STABILITY_WORD[aloft.cls]}, exponent ${aloft.alpha.toFixed(2)}), from the sun’s height, the cloud and the wind.`}
        {models === null || models.filled120.length === 0 ? '' : ` ${models.filled120.join(' and ')} has no 120 m level: the ground wind times that factor.`}
      </p>
      <p>
        Station: {stations.length === 0 ? 'none answered.' : stations.map((s) => `${s.source} (${s.source.startsWith('buoy') ? 'NOAA buoy' : 'METAR via api.weather.gov'})`).join(', ')}
        {stations.length === 0 ? '' : '. Measured, not forecast.'}
      </p>
      <p>
        Beach: {typeof facing === 'number' ? `faces ${compassPoint(facing)} (${Math.round(facing)}°), from the map tiles’ sea around this spot.` : facing === 'inland' ? 'no sea within 1.5 km.' : 'not known.'} Onshore: from within 45° of straight off the sea. Offshore: within 45° of straight off the land. Between: cross-shore.
      </p>
    </>
  )
}
