import { homeBuoyWords, homeCams } from '../core/homeBuoyTile.ts'
import { buoyFaceFt } from '../core/spotSkill.ts'
import { camDistance } from '../core/surfRange.ts'
import type { LatLon } from '../core/geo.ts'
import { buoyVsForecastNow } from '../lib/surfGlass.ts'
import { useSurfCams } from '../lib/useSurfCams.ts'
import type { SurfRead } from '../lib/useSurfNow.ts'
import type { SurfSea } from '../lib/useSurfSea.ts'

/*
 * THE SURF HOME'S THIRD ROW (POLISH-3 1; src/core/homeBuoyTile.ts works every
 * word). The Buoy tile and the Cams tile, in the tile grid's empty row, the
 * tiles' own size and look. The buoy is the surf read's own (useSurfNow's sea,
 * the reading the Surf page's buoy tile shows) and the cams the Surf page's
 * list (useSurfCams): nothing here asks for anything of its own.
 */

/** The buoy's place as the Surf page's tile names it: "Cape Henry, VA (44099)" is "Cape Henry". */
const buoyPlace = (name: string): string => name.replace(/\s*\(\d+\)\s*$/, '').replace(/,\s*[A-Z]{2}$/, '').trim()

export function HomeBuoyTile({ read, sea, now, onOpen }: { read: Pick<SurfRead, 'week' | 'series'>; sea: SurfSea; now: Date; onOpen: () => void }) {
  const b = sea.buoy?.status === 'ok' ? sea.buoy : null
  const verdict = b === null ? null : buoyVsForecastNow({ week: read.week, series: read.series, sea }, now)
  const face = b === null ? null : (verdict?.faceFt ?? buoyFaceFt(b, sea.facing, sea.factor ?? undefined))
  const w = b === null ? null : homeBuoyWords({ name: buoyPlace(b.buoy.name), waveM: b.waveM, periodS: b.periodS, fromDeg: b.fromDeg, split: b.split }, sea.facing, face, verdict?.word ?? null)
  /* Nothing asked yet: the skeleton; asked and none: the reason, in the value's place (never a dash). */
  const loading = sea.buoy === null
  const named = w === null ? (loading ? 'Buoy: on its way' : `Buoy, ${sea.buoy?.status === 'none' ? sea.buoy.reason : ''}`) : ['Buoy', w.name, w.value, w.detail, w.here, w.verdict, w.chop].filter((x) => x !== null && x !== '').join(', ')
  return (
    <div className="htile htile--buoy" data-tile="buoy" data-loading={loading ? '' : undefined} onClick={onOpen}>
      <button type="button" className="htile__open" aria-label={named} />
      <span className="htile__head">
        <span className="htile__label">Buoy</span>
        {w === null || w.name === '' ? null : <span className="htile__station">{w.name}</span>}
        <span className="htile__chev" aria-hidden="true">
          ›
        </span>
      </span>
      {w === null ? (
        loading ? (
          <>
            <span className="htile__value">
              <span className="hskel" aria-hidden="true" />
            </span>
            <span className="htile__line">
              <span className="hskel hskel--wide" aria-hidden="true" />
            </span>
          </>
        ) : (
          <span className="htile__line" data-buoy-none>
            {sea.buoy?.status === 'none' ? sea.buoy.reason : ''}
          </span>
        )
      ) : (
        <>
          <span className="htile__value num" data-buoy-lead>
            {w.value}
          </span>
          {w.detail === null ? null : <span className="htile__line num">{w.detail}</span>}
          <span className="htile__pic hbuoy">
            <span className="hbuoy__rows">
              {w.here === null ? null : (
                <span className="hbuoy__row" data-buoy-here>
                  {w.here}
                </span>
              )}
              {w.verdict === null ? null : (
                <span className="hbuoy__row hbuoy__vs" data-buoy-vs={w.verdict}>
                  {w.verdict}
                </span>
              )}
              {w.chop === null ? null : (
                <span className="hbuoy__row hbuoy__chop" data-buoy-chop>
                  {w.chop}
                </span>
              )}
            </span>
          </span>
        </>
      )}
    </div>
  )
}

export function HomeCamsTile({ spot, miles, onOpen }: { spot: LatLon; miles: boolean; onOpen: () => void }) {
  const cams = useSurfCams(spot, true)
  const picks = cams.list === null ? null : homeCams(cams.list)
  return (
    <div className="htile htile--cams" data-tile="cams" data-loading={picks === null ? '' : undefined} onClick={onOpen}>
      <button type="button" className="htile__open" aria-label={picks === null ? 'Cams: on its way' : picks.length === 0 ? 'Cams: none facing the water near here' : 'Cams, the Surf page'} />
      <span className="htile__head">
        <span className="htile__label">Cams</span>
        <span className="htile__chev" aria-hidden="true">
          ›
        </span>
      </span>
      {picks === null ? (
        <span className="htile__line">
          <span className="hskel hskel--wide" aria-hidden="true" />
        </span>
      ) : picks.length === 0 ? (
        <span className="htile__line" data-cams-none>
          No cams facing the water near here
        </span>
      ) : (
        <span className="hcams">
          {picks.map((c) => (
            /* A link out to the owner's page (the app embeds no image it may not show). */
            <a key={c.cam.id} className="hcams__row" href={c.cam.url} target="_blank" rel="noopener noreferrer" data-home-cam={c.cam.id} data-cam-access={c.cam.access} onClick={(e) => e.stopPropagation()}>
              <span className="hcams__name">{c.cam.name}</span>
              <span className="hcams__meta num">
                {camDistance(c.km, miles)}
                {c.cam.access === 'paid' ? ' · paid' : ''} ↗
              </span>
            </a>
          ))}
        </span>
      )}
    </div>
  )
}
