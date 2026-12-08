/* The detail pages, in their tab order (Batch N, Sections 1-4; src/components/DetailShell.tsx). */
export type DetailId = 'surf' | 'tide' | 'wind' | 'buoys'
export const DETAIL_TABS: readonly { id: DetailId; label: string }[] = [
  { id: 'surf', label: 'Surf' },
  { id: 'tide', label: 'Tide' },
  { id: 'wind', label: 'Wind' },
  { id: 'buoys', label: 'Buoys' },
]

/** The page a tab names in the planner's own words (the Tide page is 'tides'). */
export type DetailPage = 'surf' | 'tides' | 'wind' | 'buoys'

/**
 * Where a tap on one of the four tabs goes (SIMPLE-5 addendum 4, E2: "Surf
 * tabs › Wind opens this same Wind page (Charts view), instead of its own
 * separate Data page"). Wind is the one Wind page on Charts, over the map,
 * with Back to the page the tab was tapped on; the other three are pages.
 * With `oldWindPage` (src/config/flags.ts WIND_TAB_DATA_PAGE or
 * WIND_PAGE_OLD_FIRST) Wind is the v2 page as before. On the v2 page itself
 * (reached by Charts' "More details ›") its own Wind tab stays put.
 */
export function detailSwitch(id: DetailId, from: DetailPage, oldWindPage: boolean): { kind: 'page'; page: DetailPage } | { kind: 'wind-charts'; back: Exclude<DetailPage, 'wind'> } {
  if (id === 'wind' && !oldWindPage && from !== 'wind') return { kind: 'wind-charts', back: from }
  return { kind: 'page', page: id === 'tide' ? 'tides' : id }
}
