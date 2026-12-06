/*
 * SETTINGS GOES BACK WHERE IT CAME FROM (Batch SIMPLE-5, addendum 6, G2).
 *
 * Field, 6 Dec: Settings › Kit › Done landed on the planner ("Drag the pin to
 * the exact spot · Next"). Kit and Saved were drawers of the planner's Setup
 * screen, so Menu › Kit and Settings › Camera + lenses / Drone asked for the
 * planner (askPlanner('menu-kit')) to show them, and Done closed the drawer
 * onto the wizard underneath. And Settings itself, opened from the home's ☰,
 * closed onto the map, not the home.
 *
 * The rules, here once and used by App and PlanMode:
 *   - Kit and Saved are a drawer over whatever is on screen (App), never a
 *     planner door; Done closes the drawer and nothing else.
 *   - Settings and About remember whether the home was up when the menu
 *     opened them, and leaving them (Back, the phone's Back) brings it back.
 *   - The routed pages' addresses say which page is up: Back from About
 *     opened in Settings is Settings again.
 * The planner opens from Plan a shoot (the Day sheet's Add positions) and
 * the Drone and Sky pages' Plan buttons only (src/lib/planner.ts).
 */
/** The drawers: Kit and Saved (src/components/KitSavedDrawer.tsx). */
export type DrawerKind = 'kit' | 'saved'

/** The menu's items that are a drawer over the screen, and which drawer. */
export function menuDrawer(item: string): DrawerKind | null {
  return item === 'kit' || item === 'saved' ? item : null
}

/** Menu targets that leave the home up under them: the home itself, and the drawers that draw over it. */
export function keepsHome(target: string): boolean {
  return target === 'today' || menuDrawer(target) !== null
}

/** The pages with an address of their own, which remember where they were opened from. */
export type RoutedPage = 'settings' | 'about'

/** Whether leaving this target goes back to the home: Settings or About, opened with the home up. */
export function returnsHome(target: string, homeUp: boolean): boolean {
  return homeUp && (target === 'settings' || target === 'about')
}

/** The routed page an address shows, or null: the page is left. */
export function routedPageAt(pathname: string): RoutedPage | null {
  return pathname === '/settings' ? 'settings' : pathname === '/about' ? 'about' : null
}
