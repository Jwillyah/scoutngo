/*
 * THE CLOUDS AT WORLD ZOOM (SIMPLE-8d-2c, 5.3; phone check 22 Dec 10:10 AM).
 *
 * GOES-East sees the Americas and the Atlantic. Zoomed out to the world, the
 * Clouds layer ended at its disk in a dark edge. From zoom 0 to 3 the layer is
 * NOAA/NESDIS's Global Mosaic of Geostationary Satellite Imagery (GMGSI):
 * every geostationary satellite stitched into one picture, longwave infrared
 * (it sees cloud by its temperature, day and night alike: at world zoom half
 * the world is always dark, where a visible band shows nothing), once an hour,
 * from nowCOAST through this app's function (api/noaa.ts, ask 'gmgsi': a map
 * tile only). From zoom 4 GOES-East's 10-minute frames, as before.
 *
 * The tag names the source and the frame really drawn: the newest published
 * hour at or before the time on show, from the service's own list of hours.
 */

/** Zoom 0 up to (not including) this: GMGSI. From it: GOES-East. */
export const GMGSI_BELOW_ZOOM = 4
/** The deepest tile asked of GMGSI (the function refuses deeper). */
export const GMGSI_MAX_TILE_ZOOM = GMGSI_BELOW_ZOOM - 1

/** Which satellite picture the Clouds layer draws at a map zoom. */
export const cloudSource = (zoom: number): 'gmgsi' | 'goes' => (zoom < GMGSI_BELOW_ZOOM ? 'gmgsi' : 'goes')

/** The tag's source word for each. */
export const CLOUD_SOURCE_WORD: Record<'gmgsi' | 'goes', string> = { gmgsi: 'GLOBAL SATELLITE · INFRARED', goes: 'GOES-EAST' }

/**
 * The GMGSI hour to draw for a time on show: the newest published hour
 * (ISO, on the hour, "2026-12-22T16:00:00Z") at or before it; null when none
 * is (the list not in yet, or the time before them all: nothing is drawn and
 * nothing is said).
 */
export function gmgsiFrame(at: Date, published: readonly string[]): Date | null {
  let best: number | null = null
  for (const t of published) {
    const ms = Date.parse(t)
    if (Number.isFinite(ms) && ms <= at.getTime() && (best === null || ms > best)) best = ms
  }
  return best === null ? null : new Date(best)
}

/** A frame's stamp as the function takes it. */
export const gmgsiStamp = (at: Date): string => `${at.toISOString().slice(0, 13)}:00:00Z`
