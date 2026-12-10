/*
 * THE RAIN CARD HOLDS (SIMPLE-8, 4.9). 9 Dec at 8:15 AM the home said "Rain
 * in 39 min · Light · from 8:55 AM"; at 8:19 it had gone. The nowcast
 * (src/core/rainNow.ts) is read afresh on each update of its inputs (the
 * radar's scan, the minutely forecast, the stations), and one update that
 * lost the echo took the card with it.
 *
 * Now the card says what the last rain call said until the nowcast's next
 * TWO updates agree it is dry; then, for FADE_MS, "Rain no longer expected";
 * then nothing. An "update" is a call whose state differs from the last
 * counted one, or one UPDATE_MS or more after it (the inputs refresh on that
 * order: src/lib/freshness.ts, the radar's scan). A call that could not say
 * ('unknown') or saw showers nearby neither clears the card nor holds a new
 * one. Arithmetic only: src/lib/rainRecord.ts keeps the calls on the phone.
 */

/** One nowcast call as the phone kept it. */
export interface RainCall {
  at: number
  state: string
  startsAt: number | null
  intensity: string | null
}

/** Two calls closer than this, with the same state, are one update. */
export const UPDATE_MS = 5 * 60_000
/** How long "Rain no longer expected" stays. */
export const FADE_MS = 10 * 60_000
/** Dry updates in a row that clear a rain call. */
export const DRY_TO_CLEAR = 2

const wet = (c: RainCall) => c.state === 'starting'

/** The calls that count as updates, oldest first. */
export function rainUpdates(log: readonly RainCall[]): RainCall[] {
  const out: RainCall[] = []
  for (const c of [...log].sort((a, b) => a.at - b.at)) {
    const last = out[out.length - 1]
    if (last === undefined || c.state !== last.state || c.at - last.at >= UPDATE_MS || (wet(c) && c.startsAt !== last.startsAt)) out.push(c)
  }
  return out
}

export interface HeldRain {
  /** The call the card says: the latest, or a rain call still held. */
  call: RainCall | null
  /** "Rain no longer expected": the call that was cleared and when it was. */
  gone: { call: RainCall; at: number } | null
}

/** What the rain card says at `now`, from the phone's calls. */
export function heldRain(log: readonly RainCall[], now: number): HeldRain {
  const ups = rainUpdates(log.filter((c) => c.at <= now))
  const last = ups[ups.length - 1]
  if (last === undefined) return { call: null, gone: null }
  let i = -1
  for (let k = ups.length - 1; k >= 0; k -= 1) if (wet(ups[k])) { i = k; break }
  if (i === -1) return { call: last, gone: null }
  if (i === ups.length - 1) return { call: last, gone: null }
  const dry = ups.slice(i + 1).filter((c) => c.state === 'dry')
  if (dry.length < DRY_TO_CLEAR) return { call: ups[i], gone: null }
  const clearedAt = dry[DRY_TO_CLEAR - 1].at
  return now - clearedAt < FADE_MS ? { call: last, gone: { call: ups[i], at: clearedAt } } : { call: last, gone: null }
}
