import type { MoonNightTab } from './moonNights.ts'

/*
 * SKY › NIGHT'S ONE ANSWER (SIMPLE-7, S2.10; mockup sky_night_A.png:
 * "Darkest sky · New moon · stars after 6:15 PM"). Every input is computed on
 * the phone: the moon from src/core/moonNights.ts, the darkness from the
 * sun's own height (suncalc's "night", the sun 18° down). Nothing here reads
 * a cloud forecast, so it never says the sky will be clear: it speaks of the
 * moon and the dark only.
 */
export const NEW_LIT = 0.03
export const FULL_LIT = 0.97
/** Under this share lit, a moon that is up still leaves a dark sky. */
export const DARK_LIT = 0.25
/** Over this share lit, the moon is the night's light. */
export const BRIGHT_LIT = 0.85

export interface NightHead {
  word: 'Darkest sky' | 'Dark sky' | 'Moonlit sky' | 'Bright moon'
  line: string
}

/**
 * `tonight` is the venue's calendar date (yyyy-mm-dd) of the night shown;
 * `dark`, when the sun reaches 18° down tonight, 'now' while it is down
 * there already, null where it does not get there.
 */
export function nightHead(night: Pick<MoonNightTab, 'tonight' | 'rows'>, tonight: string, dark: Date | 'now' | null, clock: (d: Date) => string): NightHead {
  const m = night.tonight
  const d = night.rows.darkest
  const inDark = tonight >= d.from && tonight <= d.to
  const word: NightHead['word'] = m.lit >= BRIGHT_LIT ? 'Bright moon' : inDark ? 'Darkest sky' : m.lit <= DARK_LIT ? 'Dark sky' : 'Moonlit sky'
  const phase = m.lit < NEW_LIT ? 'New moon' : m.lit > FULL_LIT ? 'Full moon' : `Moon ${Math.round(m.lit * 100)}% lit`
  const moonWhen = m.lit < NEW_LIT ? null : m.up ? (m.set === null ? null : `sets ${clock(m.set.at)}`) : m.rise === null ? null : `rises ${clock(m.rise.at)}`
  const darkWords = dark === null ? 'never fully dark tonight' : dark === 'now' ? 'dark now' : `dark after ${clock(dark)}`
  return { word, line: [phase, moonWhen, darkWords].filter((x) => x !== null).join(' · ') }
}

/** The sun 18° down: 'now' between tonight's dark and the morning's; the time it comes, ahead; null where it never does. */
export function darkOf(now: Date, times: { night?: Date; nightEnd?: Date }): Date | 'now' | null {
  const ok = (d: Date | undefined): d is Date => d instanceof Date && !Number.isNaN(d.getTime())
  const t = now.getTime()
  if (!ok(times.night)) return null
  if (t >= times.night.getTime() || (ok(times.nightEnd) && t < times.nightEnd.getTime())) return 'now'
  return times.night
}
