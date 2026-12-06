import type { ComponentProps } from 'react'
import { createPortal } from 'react-dom'
import { KitProfile } from './KitProfile.tsx'
import { SavedLists } from './SavedLists.tsx'
import { SpotsPanel } from './SpotsPanel.tsx'

/*
 * KIT AND SAVED, ONE DRAWER (Batch SIMPLE-5, addendum 6, G2).
 *
 * The drawer used to live inside the planner's Setup screen only, so Menu ›
 * Kit, Settings › Camera + lenses and Settings › Drone opened the planner to
 * show it, and its Done closed the drawer onto the wizard ("Drag the pin to
 * the exact spot · Next"). Now the same drawer opens over whatever is on
 * screen (App) as well as inside setup (its kit chips' Edit), and Done closes
 * it onto that screen. `over`: drawn above the pages (Settings is a page).
 */
import type { DrawerKind } from '../lib/settingsNav.ts'

export interface KitSavedDrawerProps {
  drawer: DrawerKind
  onDone: () => void
  over?: boolean
  kit: ComponentProps<typeof KitProfile>
  saved: ComponentProps<typeof SpotsPanel>
  onOpenExposure: () => void
  onOpenViewfinder?: () => void
}

/* Portalled to the body: no scroller behind it to compete for a drag. */
export function KitSavedDrawer({ drawer, onDone, over = false, kit, saved, onOpenExposure, onOpenViewfinder }: KitSavedDrawerProps) {
  return createPortal(
    <div className={`drawer${over ? ' drawer--over' : ''}`} data-drawer={drawer}>
      <div className="drawer__head">
        <span className="drawer__title">{drawer === 'kit' ? 'Kit and style' : 'Saved'}</span>
        <button type="button" className="drawer__close" onClick={onDone}>
          Done
        </button>
      </div>
      <div className="drawer__body">
        {drawer === 'kit' ? (
          <>
            <div className="drawer__pad">
              <button type="button" className="btn btn--small" onClick={onOpenExposure}>
                Try your settings on a photo
              </button>
              {onOpenViewfinder === undefined ? null : (
                <button type="button" className="btn btn--small" onClick={onOpenViewfinder}>
                  Viewfinder
                </button>
              )}
            </div>
            <KitProfile {...kit} />
          </>
        ) : (
          <>
            <SpotsPanel {...saved} />
            <SavedLists />
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}
