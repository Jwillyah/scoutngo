/*
 * THE SKY CALL HOLDS ITS WORD (Batch SIMPLE-4, 3.2; 24 Nov: Likely and
 * Possible by turns, minutes apart).
 *
 * The one call (src/core/skyCall.ts skyCalls) is worked out again every
 * minute from inputs that each step on a clock edge: a station report
 * crossing an age limit (75 min fresh, 45 min under fast cloud, 30 min for a
 * moving deck's doubt), a new report taking the last one's place, the hour
 * the confirmation opens (T-60), the satellite read replaced. Any two of
 * them a few minutes apart swing the word one way and back.
 *
 * So the word on the screen changes only once a new word has been the call
 * for SKY_CALL_HOLD_MS without a break. Until then the call shown, with its
 * own why, stands. The first word for an event shows at once (and a word
 * always replaces "no word yet" at once). Kept per spot
 * and event, so every screen reads the same held word (src/lib/useSkyCalls.ts).
 */
import { gapConfirmed } from './briefing.ts'
import type { SkyCallFull, SkyCalls } from './skyCall.ts'

export const SKY_CALL_HOLD_MS = 10 * 60_000

type Shown = Pick<SkyCallFull, 'read' | 'call' | 'word' | 'from' | 'to' | 'doubt' | 'fog'>

export interface HeldCall {
  shown: Shown
  /** The word computed now when it is not the one shown, and since when it has been, ms. */
  pending: { call: SkyCallFull['call']; since: number } | null
}

const shownOf = (c: SkyCallFull): Shown => ({ read: c.read, call: c.call, word: c.word, from: c.from, to: c.to, doubt: c.doubt, fog: c.fog })

/**
 * One event's held call at `nowMs`, from the last state and the call computed now. Pure: the same inputs give the same state.
 *
 * "No word yet" is not a word to hold. While the briefing loads, the event is
 * known and its read is not (useBriefing skips the read until the forecast is
 * in), so the first call computed has `call: null`. Holding that blanked the
 * home tile and the Sky page for SKY_CALL_HOLD_MS after every open (the gate,
 * 1 Dec: one number "home shows no skycall value", taps "tonight's color:
 * the answer never showed"). The first real word replaces no word at once.
 */
export function holdCall(prev: HeldCall | undefined, fresh: SkyCallFull, nowMs: number): HeldCall {
  if (prev === undefined || prev.shown.call === null || fresh.call === prev.shown.call) return { shown: shownOf(fresh), pending: null }
  if (lateUpgrade(prev.shown.call, fresh, nowMs)) return { shown: prev.shown, pending: null }
  const since = prev.pending !== null && prev.pending.call === fresh.call ? prev.pending.since : nowMs
  if (nowMs - since >= SKY_CALL_HOLD_MS) return { shown: shownOf(fresh), pending: null }
  return { shown: prev.shown, pending: { call: fresh.call, since } }
}

/*
 * NO LATE UPGRADES (Batch SIMPLE-5, A1.2; 4 Dec). Possible never becomes
 * Likely inside LATE_UPGRADE_MS of the event unless the gap toward the sun
 * was seen open in the last 30 min (src/core/briefing.ts gapConfirmed). On
 * 4 Dec the call went Possible to Likely about 4:45 PM, two minutes before a
 * sunset that never lit.
 */
export const LATE_UPGRADE_MS = 60 * 60_000

function lateUpgrade(shown: SkyCallFull['call'], fresh: SkyCallFull, nowMs: number): boolean {
  if (shown !== 'Maybe' || fresh.call !== 'Go') return false
  if (fresh.event.getTime() - nowMs > LATE_UPGRADE_MS) return false
  return !gapConfirmed(fresh.read?.gapAt, new Date(nowMs), fresh.event)
}

/** `calls` with each event's word held, `store` updated. `place` names the spot ("36.851,-75.980"). */
export function holdSkyCalls(calls: SkyCalls, store: Map<string, HeldCall>, place: string, nowMs: number): SkyCalls {
  const seen = new Map<string, SkyCallFull>()
  const hold = (c: SkyCallFull | null): SkyCallFull | null => {
    if (c === null) return null
    const key = `${place}|${c.kind}|${c.event.getTime()}`
    const done = seen.get(key)
    if (done !== undefined) return done
    const h = holdCall(store.get(key), c, nowMs)
    store.set(key, h)
    const out = { ...c, ...h.shown }
    seen.set(key, out)
    return out
  }
  /* Events long over are dropped, so the store stays small. */
  for (const [k] of store) if (Number(k.split('|')[2]) < nowMs - 6 * 3_600_000) store.delete(k)
  return { now: hold(calls.now), sunrise: hold(calls.sunrise), sunset: hold(calls.sunset) }
}
