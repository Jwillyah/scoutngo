/*
 * THE FROZEN CALLS, ON THIS PHONE (SIMPLE-8d-2c 2.3, src/core/skyFreeze.ts):
 * one small versioned localStorage key, for the record page later. Each
 * entry: the local date, the event, the spot (useSkyCalls skyPlace, the
 * place key the phone already keeps its steps under), the step called and
 * the colour window. Nothing here leaves the phone.
 */
import type { SkyStep } from '../core/skyStep.ts'

export const FROZEN_CALLS_KEY = 'scoutngo.frozenCalls.v1'
/** About two months of sunrises and sunsets. */
const MAX_ENTRIES = 120

export interface FrozenCall {
  date: string
  event: 'sunrise' | 'sunset'
  /** The event's instant, ms. */
  at: number
  spot: string
  call: SkyStep
  window: { from: number; to: number }
}

type Store = Pick<Storage, 'getItem' | 'setItem'>

const defaultStore = (): Store | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

const isStep = (n: unknown): n is SkyStep => n === 1 || n === 2 || n === 3 || n === 4 || n === 5

export function readFrozenCalls(store: Store | null = defaultStore()): FrozenCall[] {
  if (store === null) return []
  try {
    const raw = store.getItem(FROZEN_CALLS_KEY)
    const list = raw === null ? [] : (JSON.parse(raw) as unknown)
    if (!Array.isArray(list)) return []
    return list.filter((e): e is FrozenCall => typeof e === 'object' && e !== null && typeof e.at === 'number' && typeof e.spot === 'string' && (e.event === 'sunrise' || e.event === 'sunset') && isStep(e.call))
  } catch {
    return []
  }
}

/** The frozen call for this spot's event, or null. */
export function frozenCall(spot: string, event: 'sunrise' | 'sunset', at: Date, store: Store | null = defaultStore()): FrozenCall | null {
  return readFrozenCalls(store).find((e) => e.spot === spot && e.event === event && e.at === at.getTime()) ?? null
}

/** Keeps the call once: a call already frozen for that event is never rewritten. Returns the one kept. */
export function freezeCall(entry: FrozenCall, store: Store | null = defaultStore()): FrozenCall {
  const list = readFrozenCalls(store)
  const had = list.find((e) => e.spot === entry.spot && e.event === entry.event && e.at === entry.at)
  if (had !== undefined) return had
  if (store !== null) {
    try {
      store.setItem(FROZEN_CALLS_KEY, JSON.stringify([...list, entry].sort((a, b) => a.at - b.at).slice(-MAX_ENTRIES)))
    } catch {
      /* Storage full or blocked: the call still shows frozen for this view. */
    }
  }
  return entry
}
