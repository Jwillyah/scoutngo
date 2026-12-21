import type { LatLon } from './geo.ts'

/*
 * WHAT THE PLAN MAP FRAMES (SIMPLE-8d-1e 4, Jwilly 20 Dec: "Back from the
 * Weather map returns to the plan framing ALL positions"). Done lands on the
 * map framing every position just placed and the aim (App.tsx onGenerate);
 * Back from a plan-map chip's Weather map left the camera where the Weather
 * map put it (PlanMode openWeatherNow: jumpTo the venue at regionalZoom, or
 * wherever the shooter pinched), so the plan came back framed on the spot,
 * not on its positions. Both now frame these points, through the map's
 * fitAll (one fitBounds, the same padding).
 */
export function planFramePoints(positions: readonly { at: LatLon }[], aim: LatLon | null): LatLon[] {
  const out = positions.map((p) => p.at).filter((at) => Number.isFinite(at.lat) && Number.isFinite(at.lon))
  if (aim !== null && Number.isFinite(aim.lat) && Number.isFinite(aim.lon)) out.push(aim)
  return out
}
