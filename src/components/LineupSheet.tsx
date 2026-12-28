import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { LatLon } from '../core/geo.ts'
import { parseMapsLink } from '../core/mapsLink.ts'
import { distanceMeters } from '../core/geo.ts'
import { DEFAULT_FILTER, FT, findLineups, FULL_LIT, lineDay, NEAR_SUN_MIN, roundFt, sunWords, type LineBody, type LineEvent, type LineupFilter, type LineupRow } from '../core/pierLineup.ts'
import { groundTests, spotPier, type PlanGround } from '../core/planGround.ts'
import type { MomentKind, PlanMoment } from '../core/shootPlan.ts'
import { formatShortClock } from '../core/timezone.ts'
import { GROUND_RADIUS_M, loadPlanGround } from '../lib/planGroundData.ts'

/*
 * FIND A LINE-UP (PLAN A SHOOT v2, section 5, board PS_Lineup; patch
 * plan2-56). A sheet over Pick the shot: the target (the mapped pier's end
 * by default, the spot, or a point typed or pasted), the moon or the sun,
 * rise or set, full only; the next 12 months of times it comes up (or goes
 * down) behind the target, each with where to stand on the beach. All of it
 * is src/core/pierLineup.ts; the ground is the map tiles'.
 * A row tapped is the plan's moment. The pier and the beach are the plan's
 * own ground (src/lib/planGroundData.ts, the map's vector tiles).
 */
type TargetKind = 'pier' | 'spot' | 'point'

interface Props {
  spot: { name: string } & LatLon
  /** The beach's facing at the spot, for which end of a pier is the sea end; null unknown. */
  facing: number | null
  timeZone: string
  now: Date
  onPick: (m: PlanMoment) => void
  onClose: () => void
  /** For tests: the ground (src/core/planGround.ts), in place of reading the map tiles. */
  ground?: PlanGround | 'unavailable'
}

const kindOf = (body: LineBody, event: LineEvent, row: LineupRow): MomentKind => {
  if (body === 'sun') return event === 'rise' ? 'sunrise' : 'sunset'
  if (row.lit !== null && row.lit > FULL_LIT) return event === 'rise' ? 'full-moonrise' : 'full-moonset'
  return 'custom'
}

export function LineupSheet({ spot, facing, timeZone, now, onPick, onClose, ground: groundIn }: Props) {
  const [chosen, setChosen] = useState<TargetKind>('pier')
  const [typed, setTyped] = useState('')
  const [body, setBody] = useState<LineBody>('moon')
  const [event, setEvent] = useState<LineEvent>('rise')
  const [filter, setFilter] = useState<LineupFilter>(DEFAULT_FILTER)

  const typedAt = useMemo(() => {
    const r = parseMapsLink(typed)
    return r.status === 'ok' ? r.at : null
  }, [typed])
  /* The ground is read round the spot, or round a point typed further off than the spot's ground reaches. */
  const far = chosen === 'point' && typedAt !== null && distanceMeters(spot, typedAt) > GROUND_RADIUS_M / 2
  const cLat = far && typedAt !== null ? typedAt.lat : spot.lat
  const cLon = far && typedAt !== null ? typedAt.lon : spot.lon
  const key = `${cLat},${cLon}`
  const [got, setGot] = useState<{ key: string; ground: PlanGround | 'unavailable' } | null>(null)
  useEffect(() => {
    if (groundIn !== undefined) return
    let live = true
    void loadPlanGround({ lat: cLat, lon: cLon }).then((ground) => {
      if (live) setGot({ key: `${cLat},${cLon}`, ground })
    })
    return () => {
      live = false
    }
  }, [cLat, cLon, groundIn])
  const ground = groundIn !== undefined ? groundIn : got !== null && got.key === key ? got.ground : undefined
  const tests = useMemo(() => (ground === undefined || ground === 'unavailable' ? null : groundTests(ground)), [ground])
  const pier = useMemo(() => (tests === null || ground === undefined || ground === 'unavailable' || far ? null : spotPier({ lat: spot.lat, lon: spot.lon }, ground, tests.sea, facing)), [tests, ground, far, spot.lat, spot.lon, facing])

  const kind: TargetKind = chosen === 'pier' && pier === null ? 'spot' : chosen
  const picked: LatLon | null = kind === 'pier' && pier !== null ? pier.end : kind === 'spot' ? spot : typedAt
  const tLat = picked?.lat ?? null
  const tLon = picked?.lon ?? null
  const target = useMemo<LatLon | null>(() => (tLat === null || tLon === null ? null : { lat: tLat, lon: tLon }), [tLat, tLon])
  const targetName = kind === 'pier' ? 'the pier end' : kind === 'spot' ? spot.name : 'the point'

  const found = useMemo(() => {
    if (target === null || tests === null) return null
    return findLineups({ target, pier: kind === 'pier' ? pier : null, timeZone, body, event, from: now, filter, ground: tests })
  }, [target, tests, kind, pier, timeZone, body, event, now, filter])

  const nearWord = event === 'rise' ? 'sunset' : 'sunrise'
  const pick = (row: LineupRow) => {
    onPick({ kind: kindOf(body, event, row), at: row.at.getTime(), timeZone })
    onClose()
  }

  return (
    <div className="kitsheet" role="dialog" aria-label="Find a line-up" data-lineup-sheet>
      <div className="kitsheet__panel">
        <div className="kitsheet__head">
          <p className="kitsheet__title">Find a line-up</p>
          <button type="button" className="kitsheet__done" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="kitsheet__body">
          <p className="kitsheet__intro">When the {body} {event === 'rise' ? 'rises' : 'sets'} right behind {targetName}, over the next 12 months, and where on the beach to stand.</p>

          <div className="kitsheet__group" role="group" aria-label="Target">
            <span className="kitsheet__fl">Target</span>
            <div className="lineup__seg">
              {pier === null ? null : (
                <Seg on={kind === 'pier'} onClick={() => setChosen('pier')} data="pier">
                  Pier end
                </Seg>
              )}
              <Seg on={kind === 'spot'} onClick={() => setChosen('spot')} data="spot">
                The spot
              </Seg>
              <Seg on={kind === 'point'} onClick={() => setChosen('point')} data="point">
                A point
              </Seg>
            </div>
            {kind === 'point' ? (
              <label className="kitsheet__field">
                <span className="kitsheet__fl">Point (paste a maps link or 36.85, -75.97)</span>
                <input className="kitsheet__input" value={typed} inputMode="text" autoComplete="off" onChange={(e) => setTyped(e.target.value)} data-lineup-point />
              </label>
            ) : null}
          </div>

          <div className="lineup__seg" role="group" aria-label="Body">
            <Seg on={body === 'moon'} onClick={() => setBody('moon')} data="moon">
              Moon
            </Seg>
            <Seg on={body === 'sun'} onClick={() => setBody('sun')} data="sun">
              Sun
            </Seg>
          </div>
          <div className="lineup__seg" role="group" aria-label="Rise or set">
            <Seg on={event === 'rise'} onClick={() => setEvent('rise')} data="rise">
              Rise
            </Seg>
            <Seg on={event === 'set'} onClick={() => setEvent('set')} data="set">
              Set
            </Seg>
          </div>
          {body === 'moon' ? (
            <div className="lineup__seg" role="group" aria-label="Filter">
              <Seg on={filter.fullOnly} onClick={() => setFilter({ ...filter, fullOnly: !filter.fullOnly })} data="full">
                Full only
              </Seg>
              <Seg on={filter.nearSun} onClick={() => setFilter({ ...filter, nearSun: !filter.nearSun })} data="near">
                Within an hour of {nearWord}
              </Seg>
            </div>
          ) : null}

          {target === null ? (
            <p className="kitsheet__small" data-lineup-status="no-target">
              Paste a point to line up on.
            </p>
          ) : ground === undefined ? (
            <p className="kitsheet__small" data-lineup-status="loading">
              Reading the beach from the map…
            </p>
          ) : found === null ? (
            <p className="kitsheet__small" data-lineup-status="no-map">
              The map of the beach is not on this phone and there is no signal, so where to stand is not said. Open the map here once with signal.
            </p>
          ) : (
            <>
              <ul className="pshot__list" aria-label="Line-ups" data-lineup-rows={found.rows.length}>
                {found.rows.map((r) => {
                  const sun = sunWords(r)
                  return (
                    <li key={r.at.getTime()}>
                      <button type="button" className="pshot__row" data-lineup-row={r.date} onClick={() => pick(r)}>
                        <span className="pshot__top">
                          <b className="pshot__title num">{lineDay(r.date)}</b>
                          <span className="pshot__risk num">{formatShortClock(r.at, timeZone)}</span>
                        </span>
                        <span className="pshot__when num">
                          {[r.lit === null ? null : `${Math.round(r.lit * 1000) / 10}% lit`, sun, `${Math.round(r.azimuth)}°`].filter((x) => x !== null).join(' · ')}
                        </span>
                        <span className="pshot__why num" data-stand={r.stand.ground}>
                          {r.stand.words}, {r.stand.ground === 'sand' ? 'on the beach' : r.stand.ground === 'shore' ? "at the water's edge" : 'on open ground'}, {roundFt(r.stand.fromTargetM / FT)} ft from {targetName}.
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
              {found.rows.length === 0 ? (
                <p className="kitsheet__small" data-lineup-status="none">
                  None in the next 12 months{body === 'moon' && (filter.fullOnly || filter.nearSun) ? ' with these filters' : ''}.
                </p>
              ) : null}
              {found.noStand > 0 ? (
                <p className="kitsheet__small">
                  {found.noStand} more {found.noStand === 1 ? 'is' : 'are'} behind it only from the water or a building.
                </p>
              ) : null}
              <p className="kitsheet__small">
                Full: over {Math.round(FULL_LIT * 100)}% lit. Near: within {NEAR_SUN_MIN} min of {nearWord}. The beach and the water's edge are the map's; the tide moves the water, and further up the beach the spot moves further along. Tap a row to plan it.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Seg({ on, onClick, data, children }: { on: boolean; onClick: () => void; data: string; children: ReactNode }) {
  return (
    <button type="button" className={`kitsheet__pill${on ? ' kitsheet__pill--primary' : ''}`} aria-pressed={on} data-seg={data} onClick={onClick}>
      {children}
    </button>
  )
}
