import { useContext, useEffect, type ReactNode } from 'react'
import { PageGroup } from '../lib/pageGroup.ts'
import { BrandMark } from './BrandMark.tsx'
import { createPortal } from 'react-dom'

/*
 * A PAGE OF ITS OWN (29 Oct: Exposure, Tides, Surf): over everything, no map,
 * no time bar, no dock. A title, its tabs when it has them, Close, which goes
 * back to wherever it was opened from (nothing underneath moved), and the
 * page. Fits 390 x 844 with no scroll: the overflow audit opens each.
 */

/*
 * SIMPLE-8, 4.7: every page keeps its ‹ at the top left, the same size and
 * place as every other page's (scripts/audit-swipe-back.mjs measures it), and
 * a swipe from the left edge presses it in the installed iPhone app
 * (src/lib/edgeSwipeBack.ts). The "Close" word at the right that Exposure,
 * Terrain light, Privacy and Data & credits had is kept here, off.
 */
export const PAGE_CLOSE_WORD = false

interface PageProps {
  title: string
  /** Batch BRAND: the eye beside the title (Settings, Data & credits). */
  brand?: boolean
  /** e.g. Simple / Advanced. */
  tabs?: { id: string; label: string }[]
  tab?: string
  onTab?: (id: string) => void
  onClose: () => void
  /** A back arrow at the start of the head instead of Close: Settings and About, which have routes of their own (Batch E). */
  back?: boolean
  className?: string
  /** Batch N A3: "See on map ›" at the bottom; the map is under the page, one tap deeper. */
  seeOnMap?: boolean
  children: ReactNode
}

export function Page({ title, brand = false, tabs, tab, onTab, onClose, back: backAsked = false, className = '', seeOnMap = false, children }: PageProps) {
  const back = backAsked || !PAGE_CLOSE_WORD
  const group = useContext(PageGroup)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return createPortal(
    <div className={`page ${className}`} role="dialog" aria-label={title}>
      {group === null || !group.items.some((i) => i.id === group.current) ? null : (
        <div className="seg page__group" role="tablist" aria-label={group.label}>
          {group.items.map((i) => (
            <button key={i.id} type="button" role="tab" className={`seg__btn${i.id === group.current ? ' seg__btn--on' : ''}`} aria-selected={i.id === group.current} onClick={() => group.onPick(i.id)}>
              {i.label}
            </button>
          ))}
        </div>
      )}
      <div className="page__head">
        {back ? (
          <button type="button" className="page__back" aria-label="Back" onClick={onClose}>
            <span aria-hidden="true">‹</span>
          </button>
        ) : null}
        <p className="page__title">
          {brand ? <BrandMark size={22} className="page__mark" /> : null}
          {title}
        </p>
        {tabs === undefined ? null : (
          <div className="seg page__tabs" role="tablist" aria-label={`${title} views`}>
            {tabs.map((t) => (
              <button key={t.id} type="button" role="tab" className={`seg__btn${t.id === tab ? ' seg__btn--on' : ''}`} aria-selected={t.id === tab} onClick={() => onTab?.(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
        )}
        {back ? null : (
          <button type="button" className="page__close" onClick={onClose}>
            Close
          </button>
        )}
      </div>
      <div className="page__body">{children}</div>
      {seeOnMap ? (
        <button type="button" className="page__map" onClick={onClose}>
          See on map ›
        </button>
      ) : null}
    </div>,
    document.body,
  )
}
