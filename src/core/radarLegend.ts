/*
 * THE RADAR LEGEND'S NUMBERS (Batch SIMPLE-5, B3.5: "a colour legend with
 * units, Windy-style"). The bar is the radar's own colours by reflectivity;
 * its ticks say what that is as rain falling, by Marshall-Palmer
 * (Z = 200 R^1.6, the same rule src/core/rainNow.ts uses for its bands), in
 * mm/h or in/h by the phone's units. Arithmetic, here, never in a view.
 */
import { RAIN_AHEAD_H, RAIN_PAST_H } from './layerTimeline.ts'

/** The reflectivities the bar marks, light to extreme. */
export const LEGEND_DBZ = [20, 30, 40, 50, 60] as const

/** Rain rate in mm/h for a reflectivity (Marshall-Palmer). */
export function rainRateMmH(dbz: number): number {
  return (10 ** (dbz / 10) / 200) ** (1 / 1.6)
}

/** A tick's number: two figures under 1, else a whole number. */
function tickText(v: number): string {
  if (v >= 10) return String(Math.round(v))
  if (v >= 1) return String(Math.round(v * 10) / 10).replace(/\.0$/, '')
  return String(Number(v.toPrecision(1)))
}

export interface LegendTick {
  dbz: number
  /** Along the bar, 0 to 1. */
  x: number
  text: string
}

/** The bar's ticks and its unit, in the phone's units. */
export function radarLegendTicks(inches: boolean): { unit: 'mm/h' | 'in/h'; ticks: LegendTick[] } {
  const lo = LEGEND_DBZ[0]
  const hi = LEGEND_DBZ[LEGEND_DBZ.length - 1]
  return {
    unit: inches ? 'in/h' : 'mm/h',
    ticks: LEGEND_DBZ.map((dbz) => {
      const mm = rainRateMmH(dbz)
      return { dbz, x: (dbz - lo) / (hi - lo), text: tickText(inches ? mm / 25.4 : mm) }
    }),
  }
}

/*
 * THE FORECAST'S CHANCE BESIDE THE RADAR (SIMPLE-4 leftover, "Rain up to
 * 0%" beside a drawn shower). The strip is the forecast's chance of rain at
 * the spot, not the radar: it says so, and a 0 is the forecast's 0, never a
 * claim that no rain is falling.
 *
 * Addendum 4, E7: "Forecast chance here: 64%" beside home's "Dry next 6 h"
 * read as a contradiction. The number was the most of the whole strip, the
 * past RAIN_PAST_H hours included; it is now the most of the hours from now's
 * hour to RAIN_AHEAD_H after it, and the words name that window.
 */
export function rainChanceAhead(values: readonly (number | null)[], pastH: number = RAIN_PAST_H, aheadH: number = RAIN_AHEAD_H): number | null {
  return values.slice(pastH, pastH + aheadH).reduce<number | null>((m, v) => (v === null ? m : m === null ? v : Math.max(m, v)), null)
}

export function rainChanceWords(most: number | null, aheadH: number = RAIN_AHEAD_H): string {
  return `Chance of rain next ${aheadH} h: ${most === null ? '—' : `${Math.round(most)}%`}`
}
