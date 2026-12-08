import type { CamAt } from '../core/camPick.ts'
import { CAM_HORIZON_ART } from '../config/flags.ts'
import { horizonWords, type CamHorizon, type HorizonBody } from '../core/camHorizon.ts'
import type { CamRow } from '../core/camRows.ts'
import { bigCam, camLine } from '../lib/surfCam.ts'
import '../styles/tapin-surf.css'

/*
 * SURF > CAMS (Batch SIMPLE-2, Section 6.3; board Surf_Cams): the cams tagged
 * surf in reach, nearest first. One big, then the list; a tap picks one and
 * the phone remembers it (src/lib/surfCam.ts). A cam the owner lets the app
 * show plays here (an iframe of the owner's own page, nothing stored by us);
 * every other one is "link out ↗" to the owner's page. No Surfline or
 * Surfchex embed, ever (docs/sources-licenses.md).
 */

export function CamBig({ cam, yours }: { cam: CamAt; yours: boolean }) {
  const tag = `${cam.cam.embed ? 'LIVE' : 'LINK'} · ${cam.cam.name}`
  return cam.cam.embed ? (
    <div className="scams__big" data-cam-big={cam.cam.id}>
      <iframe className="scams__frame" title={cam.cam.name} src={cam.cam.url} loading="lazy" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin" />
      <span className="scams__tag">{tag}</span>
    </div>
  ) : (
    <a className="scams__big" href={cam.cam.url} target="_blank" rel="noreferrer noopener" data-cam-big={cam.cam.id}>
      <span className="scams__tag">{`${cam.cam.name}${yours ? ' · your cam' : ''}`}</span>
      <span className="scams__open">{`Open ${cam.cam.operator}'s page for ${cam.cam.name} ↗`}</span>
    </a>
  )
}

export function CamList({ list, picked, onPick, miles }: { list: readonly CamAt[]; picked: string | null; onPick: (id: string) => void; miles: boolean }) {
  const shown = bigCam(list, picked)?.cam.cam.id ?? null
  return (
    <ul className="scams__list" data-cam-list>
      {list.map((c) => (
        <li key={c.cam.id}>
          <button type="button" className="scams__item" aria-pressed={shown === c.cam.id} onClick={() => onPick(c.cam.id)}>
            <span className="scams__name">
              <b>{c.cam.name}</b>
              <span>{`${camLine(c, miles)}${c.cam.embed ? '' : ' ↗'}`}</span>
            </span>
            <span aria-hidden="true">{shown === c.cam.id ? '✓' : '›'}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

/*
 * SIMPLE-5 addendum 5, F4: THE LIST IS THE PAGE. Each row is the anchor to
 * the owner's own page (new tab, no referrer), so one tap opens it; the tap
 * also keeps the id on this phone so that cam is starred at the top next
 * time. Nothing of the cam is shown here: no frame, no image, no logo, no
 * number from the owner. What is drawn is ours: the sun and moon against the
 * cam's view (src/core/camHorizon.ts). CamBig and CamList above are the
 * flagged-off preview (src/config/flags.ts SURF_CAM_PREVIEW).
 */
export function CamRows({ rows, onOpen }: { rows: readonly CamRow[]; onOpen: (id: string) => void }) {
  return (
    <ul className="scams__list" data-cam-rows>
      {rows.map((r) => (
        <li key={r.id}>
          <a className="scams__row" href={r.url} target="_blank" rel="noreferrer noopener" data-cam-row={r.id} onClick={() => onOpen(r.id)}>
            <span className="scams__name">
              <b>
                {r.star ? <span className="scams__star" aria-label="your cam">★ </span> : null}
                {r.name}
              </b>
              <span className="num">{`${r.distance} · ${r.owner}`}</span>
              {r.facing === null ? null : <span data-cam-facing>{r.facing}</span>}
              {r.live === null ? null : <span className="scams__live num" data-cam-live>{r.live}</span>}
            </span>
            {/* SIMPLE-7, S2.3: no horizon drawing on a row (src/config/flags.ts CAM_HORIZON_ART). */}
            {!CAM_HORIZON_ART || r.horizon === null ? null : <CamHorizonArt h={r.horizon} />}
            <span className="scams__go" aria-hidden="true">↗</span>
          </a>
        </li>
      ))}
    </ul>
  )
}

const SKY_W = 72
const SKY_H = 36
const SKY_LINE = 24
const SKY_PAD = 7

function BodyMark({ b }: { b: HorizonBody }) {
  if (b.x === null) return null
  const cx = SKY_PAD + b.x * (SKY_W - 2 * SKY_PAD)
  const cy = SKY_LINE - b.y * (SKY_LINE - 5)
  const ink = b.body === 'sun' ? 'var(--sun)' : 'var(--moon)'
  const r = b.body === 'sun' ? 4 : 3.2
  return (
    <g data-body={b.body} data-where={b.where} data-up={b.up ? 'yes' : 'no'} opacity={b.up ? 1 : 0.5}>
      <circle cx={cx} cy={cy} r={r} fill={b.up ? ink : 'none'} stroke={ink} strokeWidth={1.2} />
      {b.where === 'left' ? <path d={`M${cx - r - 0.5} ${cy} l-2.5 -2.5 v5 z`} fill={ink} /> : null}
      {b.where === 'right' ? <path d={`M${cx + r + 0.5} ${cy} l2.5 -2.5 v5 z`} fill={ink} /> : null}
    </g>
  )
}

/** The cam's view as a horizon line between two edge ticks, the sun and the moon on it now; behind the cam, not drawn. */
export function CamHorizonArt({ h }: { h: CamHorizon }) {
  const words = horizonWords(h)
  return (
    <svg className="scams__sky" viewBox={`0 0 ${SKY_W} ${SKY_H}`} width={SKY_W} height={SKY_H} role="img" aria-label={words} data-cam-horizon>
      <title>{words}</title>
      <line x1={SKY_PAD} y1={SKY_LINE} x2={SKY_W - SKY_PAD} y2={SKY_LINE} stroke="var(--glass-ink-2)" strokeWidth={1} />
      <line x1={SKY_PAD} y1={SKY_LINE - 4} x2={SKY_PAD} y2={SKY_LINE + 4} stroke="var(--glass-ink-2)" strokeWidth={1} />
      <line x1={SKY_W - SKY_PAD} y1={SKY_LINE - 4} x2={SKY_W - SKY_PAD} y2={SKY_LINE + 4} stroke="var(--glass-ink-2)" strokeWidth={1} />
      <BodyMark b={h.moon} />
      <BodyMark b={h.sun} />
    </svg>
  )
}
