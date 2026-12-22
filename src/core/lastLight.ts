/*
 * LAST LIGHT AND FIRST LIGHT (SIMPLE-8d-1e 4; Jwilly, 20 Dec: "dusk = civil
 * dusk, labeled last light, everywhere").
 *
 * Before this the app had three dusks: the Sky and Sun pages marked dark
 * where suncalc's apparent (refracted) height reached −6° (5:20 PM at
 * Virginia Beach on 14 Dec), the drone page and the call sheet read
 * getTimes' dusk, the geometric −6° (5:17 PM), and the briefing's last step
 * was nautical dusk, −12° (5:50 PM). Now there is one: civil dusk, the sun's
 * centre 6° under the horizon with no refraction, suncalc's getTimes dusk,
 * said "last light". Its mirror in the morning is civil dawn, "first light".
 * Every screen that shows either time reads it from here.
 */
import { addTime, getTimes } from 'suncalc'

export const LAST_LIGHT_WORD = 'Last light'
export const FIRST_LIGHT_WORD = 'First light'

const usable = (d: unknown): d is Date => d instanceof Date && !Number.isNaN(d.getTime())

/** Civil dusk (the sun 6° down, geometric) on the day suncalc reads `day` as; null where the sun never gets that low. */
export function civilDusk(day: Date, lat: number, lon: number): Date | null {
  const t = getTimes(day, lat, lon)
  return usable(t.dusk) ? t.dusk : null
}

/** Civil dawn, the same height in the morning; null where the sun never gets that low. */
export function civilDawn(day: Date, lat: number, lon: number): Date | null {
  const t = getTimes(day, lat, lon)
  return usable(t.dawn) ? t.dawn : null
}

/** The −6° edge on the side of an event: last light after a sunset, first light before a sunrise. */
export function twilightEdge(kind: 'sunrise' | 'sunset', event: Date, lat: number, lon: number): Date | null {
  return kind === 'sunset' ? civilDusk(event, lat, lon) : civilDawn(event, lat, lon)
}

/*
 * THE COLOR WINDOW'S EARLY EDGE (SIMPLE-8d-2c 2.4; truth 22 Dec: the
 * Croatan cam showed strong pink on layered cloud at 6:32 AM, the window
 * said 6:58). With high or mid cloud up there to catch it, the colour starts
 * with the sun COLOR_EDGE_DEG under the horizon (about 6:35 that morning),
 * before first light; after a sunset it lasts until the sun is as low again.
 * The same geometric height getTimes gives the −6° edge above, through
 * suncalc's own addTime.
 */
export const COLOR_EDGE_DEG = -8
addTime(COLOR_EDGE_DEG, 'colorEdgeDawn', 'colorEdgeDusk')

/** The sun at COLOR_EDGE_DEG on the side of an event: before a sunrise, after a sunset; null where it never gets that low. */
export function colorEdge(kind: 'sunrise' | 'sunset', event: Date, lat: number, lon: number): Date | null {
  const t = getTimes(event, lat, lon) as unknown as Record<string, unknown>
  const d = kind === 'sunset' ? t.colorEdgeDusk : t.colorEdgeDawn
  return usable(d) ? d : null
}
