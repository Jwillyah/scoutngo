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
 *
 * SIMPLE-8c, 8 and 9 (11 Dec 7:46 AM, the home: "Rain no longer expected · It
 * was due 8 PM", last night's call). The phone kept the 7 PM rain call
 * overnight; the morning's first two dry updates cleared it, and the clearing
 * was dated the morning, so the card stood for FADE_MS twelve hours late. Now
 * a rain call whose time has come is neither held nor cleared: no card says a
 * rain time that has passed. "Rain no longer expected" lasts FADE_MS, two
 * minutes, and never past the time it names. A card can be put away (swiped
 * or ×): it stays away until the call changes (rainCallKey).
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
/** How long "Rain no longer expected" stays: SIMPLE-8c, 9, two minutes, "never lingers". */
export const FADE_MS = 2 * 60_000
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
  /* SIMPLE-8c, 8: its time has come: nothing to hold, nothing to clear. */
  const due = ups[i].startsAt
  if (due !== null && due <= now) return { call: last, gone: null }
  if (i === ups.length - 1) return { call: last, gone: null }
  const dry = ups.slice(i + 1).filter((c) => c.state === 'dry')
  if (dry.length < DRY_TO_CLEAR) return { call: ups[i], gone: null }
  const clearedAt = dry[DRY_TO_CLEAR - 1].at
  return now - clearedAt < FADE_MS ? { call: last, gone: { call: ups[i], at: clearedAt } } : { call: last, gone: null }
}

/*
 * PUT AWAY UNTIL THE CALL CHANGES (SIMPLE-8c, 9). The card's call as a key:
 * rain at a time ("rain@<ms>"), cleared ("gone@<ms>"), or no rain card
 * ("none"). Swiping the card away or tapping × keeps its key on the phone; the
 * card stays away while the key is the same, and a new rain time, or a flip
 * from rain to no rain and back, is a new key, so the card comes back.
 */
export function rainCallKey(h: HeldRain): string {
  if (h.gone !== null) return `gone@${h.gone.call.startsAt ?? h.gone.at}`
  if (h.call !== null && wet(h.call)) return `rain@${h.call.startsAt ?? h.call.at}`
  return 'none'
}

/**
 * The put-away key after this draw: kept while the call is the one put away,
 * dropped (null) once it changes, so the same call coming back after a flip
 * shows again.
 */
export function keptPutAway(putAway: string | null, key: string): string | null {
  return putAway !== null && putAway === key ? putAway : null
}

/** The rain card's swipe (docs/gestures.md, the home): sideways is decided on its first SWIPE_DECIDE_PX, the way the weather's hours are; released past SWIPE_AWAY_PX, it is put away. */
export const SWIPE_DECIDE_PX = 12
export const SWIPE_AWAY_PX = 80

/** What a drag on the card is so far: undecided, sideways (the card follows), or up and down (left to the page). */
export function swipeAxis(dx: number, dy: number): 'undecided' | 'sideways' | 'other' {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_DECIDE_PX) return 'undecided'
  return Math.abs(dx) > Math.abs(dy) ? 'sideways' : 'other'
}
