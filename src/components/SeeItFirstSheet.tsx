import { useEffect, useMemo, useState } from 'react'
import { airspaceCard, airspaceLead, type AirspaceAtPoint } from '../core/airspaceCard.ts'
import { TFR_URL } from '../core/airspaceLookup.ts'
import { compassPoint } from '../core/field.ts'
import type { LatLon } from '../core/geo.ts'
import { goodToKnowLinks, liveCams, lookAroundLinks, trafficCams, type CamRow, type OutLink } from '../core/seeItFirst.ts'
import { COAST_CAMS } from '../data/coastCams.ts'
import { VDOT_CAMS } from '../data/vdotCams.ts'
import { airspaceAtPoint } from '../lib/airspaceAtPoint.ts'

/*
 * SEE IT FIRST (PLAN A SHOOT v2, section 6, board PS_Scout; patch plan2-56).
 * A sheet over Pick the shot. Look around: Street View and Look Around. Live
 * cams, the ones facing the shot first, free before paid (paid marked).
 * Traffic cams near here. Good to know: hours, photos people took, and the
 * air over the spot, worked out in the app from the data it already holds.
 *
 * LINKS ONLY. Every row is an anchor to the owner's own page, opened in a
 * new tab with no referrer, carrying the spot rounded to 2 decimals
 * (src/core/seeItFirst.ts roundedSpot). Nothing here fetches, embeds or
 * reads a frame (tests/seeItFirst.test.ts).
 */
interface Props {
  spot: { name: string } & LatLon
  /** The shot's bearing (the picked moment's sun or moon), or the beach's facing; null when neither is known. */
  aim: number | null
  onClose: () => void
  /** For tests: the air over the spot, in place of reading the baked data. */
  air?: AirspaceAtPoint | null
}

/* What a drone would be judged at with nothing planned: the most Part 107 allows (src/components/AirspacePanel.tsx). */
const PART_107_FEET = 400

export function SeeItFirstSheet({ spot, aim, onClose, air: airIn }: Props) {
  const at = useMemo(() => ({ lat: spot.lat, lon: spot.lon }), [spot.lat, spot.lon])
  const look = useMemo(() => lookAroundLinks(at, aim), [at, aim])
  const live = useMemo(() => liveCams(at, aim, COAST_CAMS), [at, aim])
  const traffic = useMemo(() => trafficCams(at, VDOT_CAMS), [at])
  const know = useMemo(() => goodToKnowLinks(at), [at])
  const [got, setGot] = useState<{ key: string; air: AirspaceAtPoint | null } | null>(null)
  const key = `${at.lat},${at.lon}`
  useEffect(() => {
    if (airIn !== undefined) return
    let on = true
    airspaceAtPoint(at, PART_107_FEET).then(
      (air) => {
        if (on) setGot({ key: `${at.lat},${at.lon}`, air })
      },
      () => {
        if (on) setGot({ key: `${at.lat},${at.lon}`, air: null })
      },
    )
    return () => {
      on = false
    }
  }, [at, airIn])
  const air = airIn !== undefined ? airIn : got !== null && got.key === key ? got.air : undefined
  const airLines = air === undefined || air === null ? null : airspaceCard(air)

  return (
    <div className="kitsheet" role="dialog" aria-label="See it first" data-scout-sheet>
      <div className="kitsheet__panel">
        <div className="kitsheet__head">
          <p className="kitsheet__title">See it first</p>
          <button type="button" className="kitsheet__done" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="kitsheet__body">
          <p className="kitsheet__intro">Each opens on its owner's site, with the spot to about 1 km. Nothing about you goes with it.</p>

          <section className="kitsheet__group" aria-label="Look around">
            <p className="kitsheet__fl">Look around{aim === null ? '' : `, facing ${compassPoint(aim)}`}</p>
            <ul className="scout__list">{look.map((l) => <LinkRow key={l.id} link={l} />)}</ul>
          </section>

          <section className="kitsheet__group" aria-label="Live cams" data-scout-live={live.length}>
            <p className="kitsheet__fl">Live cams{aim === null ? '' : ', facing the shot first'}</p>
            {live.length === 0 ? <p className="kitsheet__small">No public cam is listed within 15 km.</p> : <ul className="scout__list">{live.map((c) => <CamLink key={c.cam.id} row={c} />)}</ul>}
          </section>

          <section className="kitsheet__group" aria-label="Traffic cams" data-scout-traffic={traffic.length}>
            <p className="kitsheet__fl">Traffic cams near here</p>
            {traffic.length === 0 ? <p className="kitsheet__small">No traffic cam is listed within 5 km.</p> : <ul className="scout__list">{traffic.map((c) => <CamLink key={c.cam.id} row={c} traffic />)}</ul>}
          </section>

          <section className="kitsheet__group" aria-label="Good to know">
            <p className="kitsheet__fl">Good to know</p>
            <ul className="scout__list">{know.map((l) => <LinkRow key={l.id} link={l} />)}</ul>
            <div className="scout__air" data-scout-air={airLines === null ? (air === undefined ? 'loading' : 'none') : 'ok'}>
              <p className="kitsheet__name">Airspace</p>
              {airLines === null ? (
                <p className="kitsheet__small">{air === undefined ? 'Reading the airspace…' : 'The airspace data could not be read on this phone.'}</p>
              ) : (
                <>
                  <p className="kitsheet__small">{airspaceLead(airLines, air?.gridCeilingFeet ?? null)}. That is not permission to fly.</p>
                  <p className="kitsheet__small">
                    Today's restrictions:{' '}
                    <a className="scout__a" href={TFR_URL} target="_blank" rel="noopener noreferrer">
                      tfr.faa.gov
                    </a>
                  </p>
                </>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

function LinkRow({ link }: { link: OutLink }) {
  return (
    <li>
      <a className="scout__row" href={link.url} target="_blank" rel="noopener noreferrer" data-scout-link={link.id}>
        <span className="kitsheet__name">{link.label} ›</span>
        <span className="kitsheet__meta">{link.owner}{link.note === undefined ? '' : `. ${link.note}`}</span>
      </a>
    </li>
  )
}

function CamLink({ row, traffic = false }: { row: CamRow; traffic?: boolean }) {
  const c = row.cam
  return (
    <li>
      <a className="scout__row" href={c.url} target="_blank" rel="noopener noreferrer" data-scout-cam={c.id} data-access={c.access} data-faces={row.facesShot ? 'shot' : ''}>
        <span className="kitsheet__name">
          {c.name} ›{c.access === 'paid' ? <span className="scout__paid"> Paid</span> : null}
        </span>
        <span className="kitsheet__meta">
          {c.operator} · {row.where}
          {traffic ? '' : row.facesShot ? ' · faces the shot' : c.facing === null ? '' : ` · faces ${compassPoint(c.facing)}`}
        </span>
      </a>
    </li>
  )
}
