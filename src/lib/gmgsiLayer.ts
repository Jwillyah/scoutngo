/*
 * GMGSI ON THE MAP (SIMPLE-8d-2c, 5.3; the rules are src/core/gmgsi.ts).
 *
 * A MapLibre protocol, `gmgsi://<hour>/{z}/{x}/{y}`: each tile is POSTed to
 * this app's NOAA function as { ask: 'gmgsi', z, x, y, time } (the bare
 * endpoint, the question in the body: tests/apiBodies.test.ts), which asks
 * nowCOAST with the project's User-Agent. The list of published hours is
 * asked the same way ({ ask: 'gmgsi-times' }) and held five minutes.
 */
import { useEffect, useState } from 'react'
import { gmgsiStamp } from '../core/gmgsi.ts'
import { askNoaa } from './noaaAsk.ts'

export const GMGSI_PROTOCOL = 'gmgsi'

/** The tile template for one hour. */
export const gmgsiTemplate = (at: Date): string => `${GMGSI_PROTOCOL}://${gmgsiStamp(at)}/{z}/{x}/{y}`

/** A template's tile address back to its question; null for anything else. */
export function gmgsiAskOf(url: string): { ask: 'gmgsi'; z: number; x: number; y: number; time: string } | null {
  const m = /^gmgsi:\/\/(\d{4}-\d{2}-\d{2}T\d{2}:00:00Z)\/(\d+)\/(\d+)\/(\d+)$/.exec(url)
  return m === null ? null : { ask: 'gmgsi', time: m[1], z: Number(m[2]), x: Number(m[3]), y: Number(m[4]) }
}

export async function gmgsiProtocol(params: { url: string }, abort: AbortController): Promise<{ data: ArrayBuffer }> {
  const q = gmgsiAskOf(params.url)
  if (q === null) throw new Error('not a GMGSI tile')
  const r = await askNoaa(q, fetch, abort.signal)
  if (!r.ok) throw new Error(`GMGSI tile: HTTP ${r.status}`)
  return { data: await r.arrayBuffer() }
}

export const GMGSI_TIMES_HOLD_MS = 5 * 60_000
let held: { at: number; times: string[] } | null = null

/** The published GMGSI hours, held GMGSI_TIMES_HOLD_MS; [] when the function does not answer. */
export async function gmgsiTimes(fetchImpl: typeof fetch = fetch, now = Date.now()): Promise<string[]> {
  if (held !== null && now - held.at < GMGSI_TIMES_HOLD_MS) return held.times
  try {
    const r = await askNoaa({ ask: 'gmgsi-times' }, fetchImpl)
    const list: unknown = r.ok ? ((await r.json()) as { times?: unknown }).times : null
    const times = Array.isArray(list) ? list.filter((t): t is string => typeof t === 'string') : []
    if (times.length > 0) held = { at: now, times }
    return times
  } catch {
    return []
  }
}
/** Tests: forget the held list. */
export const forgetGmgsiTimes = (): void => {
  held = null
}

/** The published hours while `on` (asked when it comes on, then held); null until the first answer. */
export function useGmgsiTimes(on: boolean): string[] | null {
  const [times, setTimes] = useState<string[] | null>(null)
  useEffect(() => {
    if (!on) return
    let live = true
    const ask = () => void gmgsiTimes().then((t) => live && setTimes(t))
    ask()
    const every = setInterval(ask, GMGSI_TIMES_HOLD_MS)
    return () => {
      live = false
      clearInterval(every)
    }
  }, [on])
  return on ? times : null
}
