/*
 * THE HOURS A MODEL DOES NOT HAVE (Batch SIMPLE-4, Section 2.1).
 *
 * The wind layer drew nothing on the phone while the audits passed. Asked
 * live on 30 Nov at Virginia Beach, Open-Meteo's HRRR (`models=gfs_hrrr`)
 * answers null for every hour at 120 m (it has no 120 m level), and null at
 * 10 m past the end of its run (101 of 144 hours, from 43 h on). The layer
 * asked HRRR alone, so with HRRR and 400 ft picked, or a day past the run on
 * the day bar, every grid point said nothing, the field was empty and the
 * map drew no colour and no particles: "No wind here". The gate's
 * Open-Meteo stand-in answered every variable of every model, so no audit
 * ever saw a null (docs/failure-modes.md, C).
 *
 * HRRR is now asked together with the blend (`models=gfs_hrrr,best_match`,
 * the same weight: Open-Meteo bills by variables x models over ten), and each
 * hour reads HRRR where HRRR has it and the blend where it does not. The
 * hours taken from the blend are counted, so a screen can say so.
 */

/** The models a layer request asks, in the order an hour is read from them. */
export const HRRR_FILL = ['gfs_hrrr', 'best_match'] as const

export interface WindHours {
  speed: (number | null)[]
  from: (number | null)[]
  gust: (number | null)[]
}

/**
 * Each hour from the first source that has both its speed and its direction;
 * an hour none has stays null. `filled` counts the hours not read from the
 * first source.
 */
export function fillHours(sources: readonly WindHours[], hours: number): WindHours & { filled: number } {
  const out: WindHours & { filled: number } = { speed: [], from: [], gust: [], filled: 0 }
  for (let i = 0; i < hours; i += 1) {
    const k = sources.findIndex((s) => typeof s.speed[i] === 'number' && typeof s.from[i] === 'number')
    if (k < 0) {
      out.speed.push(null)
      out.from.push(null)
      out.gust.push(null)
      continue
    }
    if (k > 0) out.filled += 1
    out.speed.push(sources[k].speed[i])
    out.from.push(sources[k].from[i])
    out.gust.push(sources[k].gust[i] ?? null)
  }
  return out
}
