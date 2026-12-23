import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { versionLine } from '../lib/build.ts'
import { openCredits } from '../lib/creditsRoute.ts'
import { createPortal } from 'react-dom'
import { NetDebug } from './NetDebug.tsx'
import { FreshLine, type Fresh } from './FreshLine.tsx'

/*
 * A PAGE OF ITS OWN (Batch Pages, Sections 2 and 3; boards WeatherPage and
 * SkyPage): the detail pages' look (the sky's ground, glass, light big
 * numbers) with a round back button, the page's name and "<place> · now"
 * instead of the Surf · Tide · Wind · Buoys tabs. "How we got this" opens
 * over it, as on the detail pages.
 */
interface PageShellProps {
  /** Batch LIVE, Section 7: the live sky behind the page, when the setting has it here. */
  backdrop?: ReactNode
  /** Batch LIVE, Section 8.3: the footer's links at the end of the scroll, never over the page's content. */
  footInScroll?: boolean
  /** Batch DRONE, Section 0.3: a safety line at the end of the scroll (src/core/safetyWords.ts). */
  safety?: string | null
  /** SIMPLE-8d-2c, 6.3: a forecast page's freshness line (src/components/FreshLine.tsx), at the end of the scroll before the safety line. Absent: none. */
  fresh?: Fresh | null
  /** Its class: `wpage`, `spage`. */
  kind: string
  title: string
  sub: string
  /** SIMPLE-8b (decided 10 Dec): the subtitle's place is a button with a chevron that changes the spot (the Weather page's). Absent: plain words. */
  onSub?: () => void
  /** The ground, as the home's (src/core/homeDay.ts groundOf). */
  ground: string
  onBack: () => void
  /** What "How we got this ›" opens; null: no such link. */
  how: ReactNode | null
  /** Any other links at the foot, before "How we got this ›". */
  foot?: ReactNode
  /** Batch FIX, Section 6.6: one short line at the foot's right, after "How we got this ›" ("Not official FAA · check LAANC"). */
  footNote?: string | null
  /** A view inside the page (Models, 7 days): Back closes it first. */
  inner?: { open: boolean; close: () => void }
  /** Batch Flow, Section 2: the round Map button top right; the map is its own destination. */
  onMap?: () => void
  /** SIMPLE-5 addendum 4, E4.4: "How we got this" shows its first N lines; the rest behind "Read all". Absent: all of it. */
  howLines?: number
  children: ReactNode
}

export function PageShell({ kind, title, sub, onSub, ground, onBack, how, foot, inner, onMap, children, backdrop = null, footInScroll = false, safety = null, fresh = null, footNote = null, howLines }: PageShellProps) {
  const [howOpen, setHowOpen] = useState(false)
  const [howAll, setHowAll] = useState(false)
  const [debug, setDebug] = useState(false)
  const back = () => {
    if (howOpen) setHowOpen(false)
    else if (inner?.open === true) inner.close()
    else onBack()
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') back()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const footer =
    foot === undefined && how === null && footNote === null ? null : (
      <div className={`dpage__foot ppage__foot${footInScroll ? ' ppage__foot--end' : ''}`}>
        {foot}
        {how === null ? null : (
          <button type="button" className="dpage__link" onClick={() => setHowOpen(true)}>
            How we got this ›
          </button>
        )}
        {footNote === null ? null : <p className="dpage__safety">{footNote}</p>}
      </div>
    )
  return createPortal(
    <div className={`dpage ppage ${kind} home--${ground}`} role="dialog" aria-label={title}>
      {backdrop}
      <div className="ppage__top">
        <button type="button" className="dpage__back ppage__back" aria-label="Back" onClick={back}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <PageTitles title={title} sub={sub} onSub={onSub} />
        {onMap === undefined ? null : <MapButton onMap={onMap} />}
      </div>
      <div
        className="dpage__body ppage__body"
        onClick={(e) => {
          /* A triple tap on plain words: the network debug lines (Batch N E1), as on the detail pages. */
          if (e.detail >= 3 && !(e.target as Element).closest('button, a, input')) setDebug(true)
        }}
      >
        {children}
        {fresh === null ? null : <FreshLine fresh={fresh} />}
        {safety === null ? null : <p className="dsafety">{safety}</p>}
        {footInScroll ? footer : null}
      </div>
      {debug ? <NetDebug onClose={() => setDebug(false)} /> : null}
      {footInScroll ? null : footer}
      {howOpen ? (
        <div className="dhow" role="dialog" aria-label={`${title}: how we got this`}>
          <div className="dhow__panel">
            <div className="dhow__head">
              <p className="dhow__title">How we got this</p>
              <button type="button" className="dhow__x" aria-label="Close" onClick={() => setHowOpen(false)}>
                ×
              </button>
            </div>
            <div className="dhow__body" data-short={howLines === undefined || howAll ? undefined : ''} style={howLines === undefined || howAll ? undefined : ({ '--how-lines': String(howLines) } as CSSProperties)}>{how}</div>
            {howLines === undefined || howAll ? null : (
              <button type="button" className="dhow__all" onClick={() => setHowAll(true)}>
                Read all
              </button>
            )}
            {/* Batch DRONE, Section 0.2: which build, at the foot of every "How we got this". */}
            {/* Batch DRONE, Section 0.4. */}
            <button type="button" className="dhow__credits" onClick={openCredits}>
              Data & credits ›
            </button>
            <p className="dhow__build num">{versionLine()}</p>
          </div>
        </div>
      ) : null}
    </div>,
    document.body,
  )
}

/**
 * The page's title and its subtitle ("Weather" over "Norfolk · now ⌄"). SIMPLE-8d-2c, 5.1: the Just
 * weather Home wears the Weather page's own header, this one, so the two pages read as one.
 */
export function PageTitles({ title, sub, onSub }: { title: string; sub: string; onSub?: () => void }) {
  return (
    <div className="ppage__titles">
      <p className="ppage__title">{title}</p>
      {onSub === undefined ? (
        <p className="ppage__sub">{sub}</p>
      ) : (
        /* SIMPLE-8b (10 Dec): the header's spot name stays the way to change the spot (the hero's tap went with its name, 1.11); 44 px tall, its words the same subtitle. */
        <button type="button" className="ppage__sub ppage__subbtn" data-spot-change aria-label={`${sub}: change the spot`} onClick={onSub}>
          <span className="ppage__subwords">{sub}</span>
          <svg className="ppage__chev" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 10l5 5 5-5" />
          </svg>
        </button>
      )}
    </div>
  )
}

/** The round Map button, top right on every page (Batch Flow, Section 2; boards D_Sky, D_Drone, D_Wind). */
export function MapButton({ onMap }: { onMap: () => void }) {
  /* SIMPLE-6 Section 0: its own class, never the Back's (dpage__back): the phone's system Back and the audits pressed the last .dpage__back on screen, which was this button (src/lib/systemBack.ts; src/components/mapButtonNotBack.test.tsx). */
  return (
    <button type="button" className="ppage__map" aria-label="Open the map" onClick={onMap}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 4l-6 2.5v13L9 17l6 2.5 6-2.5v-13L15 6.5 9 4zM9 4v13M15 6.5v13" />
      </svg>
    </button>
  )
}
