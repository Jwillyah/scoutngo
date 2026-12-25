import { useEffect, useState } from 'react'
import type { StripAlertIn, StripLine, StripTone } from '../core/alertStrip.ts'
import { alertBar, alertChips, alertMeans, cleanNwsText, zoneMapModel, ZONE_MAP_H, ZONE_MAP_W, type ZoneMapIn } from '../core/alertSheet.ts'
import { formatShortClock } from '../core/timezone.ts'
import { loadMarineZones } from '../lib/coastData.ts'

/*
 * THE HOME'S ONE ALERT STRIP (Addendum 6, G5; the words are src/core/
 * alertStrip.ts). One button, at most two one-line rows, so the tiles keep
 * the first screen. A tap opens the NWS's own text for each alert (its
 * headline, its description, who issued it, its page on weather.gov) in a
 * sheet over the home; with only fog on it, the tap opens the Weather page.
 * In a storm the measured facts (src/core/stormFacts.ts) take the second row,
 * and the sheet says every one known over each alert's text (SIMPLE-8d-2, 0.1).
 */
export function AlertStrip({ lines, all, tone, facts, sheetFacts, onFog, timeZone, at = null, droneLimitKt = null }: { lines: readonly StripLine[]; all: readonly StripLine[]; tone: StripTone | null; facts: string | null; sheetFacts?: (alert: StripAlertIn) => string[]; onFog: () => void; timeZone?: string; at?: { lat: number; lon: number } | null; droneLimitKt?: number | null }) {
  const [open, setOpen] = useState(false)
  /* POLISH-3 4: the warned waters' outlines, read once the sheet opens and only when an alert names its zones. */
  const [zones, setZones] = useState<readonly ZoneMapIn[] | null>(null)
  const zoned = all.some((l) => (l.alert?.zones?.length ?? 0) > 0)
  useEffect(() => {
    if (!open || !zoned || zones !== null) return
    let live = true
    void loadMarineZones().then((z) => live && z !== null && setZones(z))
    return () => {
      live = false
    }
  }, [open, zoned, zones])
  const alerts = all.filter((l) => l.kind === 'alert')
  const fog = all.find((l) => l.kind === 'fog') ?? null
  /* SIMPLE-8d-2i, 1: the water further out, the strip's own quiet lines, said in the sheet too (src/core/beachAlerts.ts). */
  const offshore = all.filter((l) => l.kind === 'offshore')
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open])
  if (lines.length === 0 || tone === null) return null
  const rows = facts === null ? lines : lines.slice(0, 1)
  /* What did not fit on the strip: counted on its last row, listed in the sheet. */
  const more = all.length - rows.length
  const label = [...rows.map((l) => l.words), ...(facts === null ? [] : [facts])].join('. ')
  return (
    <>
      <button type="button" className="homep__alert homep__strip" data-alert-strip data-tone={tone} data-lines={rows.length + (facts === null ? 0 : 1)} onClick={() => (alerts.length === 0 ? onFog() : setOpen(true))} aria-label={`${label}${alerts.length === 0 ? '' : '. Open the NWS text'}`}>
        {rows.map((l, i) => (
          <span key={l.words} className="homep__stripline" data-tone={l.tone} data-kind={l.kind} data-state={l.state ?? undefined}>
            <span className="homep__striphead">{l.head}</span>
            {l.when === null ? null : <span className="homep__stripwhen">· {l.when}</span>}
            {more > 0 && i === rows.length - 1 && facts === null ? <span className="homep__stripmore">+{more}</span> : null}
          </span>
        ))}
        {facts === null ? null : (
          <span className="homep__stripline homep__facts" data-storm-facts>
            {facts}
          </span>
        )}
      </button>
      {!open ? null : (
        <div className="halerts" role="dialog" aria-modal="true" aria-label="Alerts" data-alert-sheet onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="halerts__card">
            <div className="halerts__head">
              <p className="halerts__title">Alerts · NWS</p>
              <button type="button" className="halerts__done" onClick={() => setOpen(false)}>
                Done
              </button>
            </div>
            <div className="halerts__list">
              {alerts.map((l) => (
                <section key={l.words} className="halerts__item" data-tone={l.tone}>
                  <h2 className="halerts__event">{l.words}</h2>
                  {l.alert === null ? null : <AlertVisual alert={l.alert} timeZone={timeZone} zones={zones} at={at} droneLimitKt={droneLimitKt} />}
                  {(() => {
                    const known = l.alert === null || sheetFacts === undefined ? [] : sheetFacts(l.alert)
                    return known.length === 0 ? null : (
                      <ul className="halerts__facts" data-sheet-facts aria-label="Measured">
                        {known.map((f) => (
                          <li key={f}>{f}</li>
                        ))}
                      </ul>
                    )
                  })()}
                  {l.alert?.headline ? <p className="halerts__headline">{l.alert.headline}</p> : null}
                  {/* POLISH-3 4: the full NWS text a tap away, cleaned (no asterisks, no capital WHAT/WHERE/WHEN, normal wrapping). */}
                  {l.alert?.description ? (
                    <details className="halerts__full" data-alert-full>
                      <summary>Full NWS text ›</summary>
                      {cleanNwsText(l.alert.description).map((p, k) => (
                        <p key={k} className="halerts__text">
                          {p.label === null ? null : <b>{p.label}: </b>}
                          {p.text}
                        </p>
                      ))}
                    </details>
                  ) : (
                    <p className="halerts__text">The NWS gave no text with it.</p>
                  )}
                  <p className="halerts__by">
                    {l.alert?.sender ? `${l.alert.sender}, as issued.` : 'As issued by the NWS.'}
                    {l.alert?.url ? (
                      <>
                        {' '}
                        <a href={l.alert.url} target="_blank" rel="noreferrer">
                          weather.gov ›
                        </a>
                      </>
                    ) : null}
                  </p>
                </section>
              ))}
              {offshore.map((l) => (
                <p key={l.words} className="halerts__headline" data-offshore-alert>
                  {l.words}
                </p>
              ))}
              {fog === null ? null : (
                <button
                  type="button"
                  className="halerts__fog"
                  onClick={() => {
                    setOpen(false)
                    onFog()
                  }}
                >
                  {fog.words} · Weather ›
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

/** POLISH-3 4: the visual top of one alert: its time bar, the parsed chips, the warned waters, and what it means for you. */
function AlertVisual({ alert, timeZone, zones, at, droneLimitKt }: { alert: StripAlertIn; timeZone: string | undefined; zones: readonly ZoneMapIn[] | null; at: { lat: number; lon: number } | null; droneLimitKt: number | null }) {
  const bar = alertBar(alert.onset, alert.ends, new Date())
  const chips = alertChips(alert.description, (lo, hi) => (lo === hi ? `${hi} kt` : `${lo}–${hi} kt`))
  const means = alertMeans(alert.description, droneLimitKt)
  const map = zones === null || alert.zones === undefined ? null : zoneMapModel(zones, alert.zones, at)
  const clock = (d: Date) => (timeZone === undefined ? null : formatShortClock(d, timeZone))
  return (
    <div className="halerts__visual" data-alert-visual>
      {bar === null ? null : (
        <div className="halerts__bar" data-alert-bar={bar.state}>
          <div className="halerts__track">
            {bar.nowShare === null ? null : <span className="halerts__now" style={{ left: `${(bar.nowShare * 100).toFixed(1)}%` }} aria-label="now" />}
          </div>
          <div className="halerts__ends">
            <span>{clock(bar.from) ?? 'start'}</span>
            <span>{bar.state === 'before' ? 'not yet' : bar.state === 'after' ? 'ended' : 'now'}</span>
            <span>{clock(bar.to) ?? 'end'}</span>
          </div>
        </div>
      )}
      {chips.length === 0 ? null : (
        <ul className="halerts__chips" data-alert-chips>
          {chips.map((c) => (
            <li key={c.key} className="halerts__chip" data-chip={c.key}>
              <span className="halerts__chiplabel">{c.label}</span>
              <span className="halerts__chipvalue num">{c.value}</span>
            </li>
          ))}
        </ul>
      )}
      {map === null ? null : (
        <svg className="halerts__map" viewBox={`0 0 ${ZONE_MAP_W} ${ZONE_MAP_H}`} role="img" aria-label="The warned waters, and this spot" data-alert-map>
          {map.paths.map((d, k) => (
            <path key={k} d={d} />
          ))}
          {map.dot === null ? null : <circle cx={map.dot.x} cy={map.dot.y} r={5} />}
        </svg>
      )}
      {[means.surf, means.drone, means.shots].every((m) => m === null) ? null : (
        <div className="halerts__means" data-alert-means>
          <p className="halerts__meanshead">What it means for you</p>
          {[means.surf, means.drone, means.shots].map((m) => (m === null ? null : <p key={m}>{m}</p>))}
        </div>
      )}
    </div>
  )
}
