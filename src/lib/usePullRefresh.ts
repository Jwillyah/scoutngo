import { useEffect, useRef, useState, type HTMLAttributes, type TouchEvent as ReactTouchEvent } from 'react'
import { PULL_IDLE, pullNextTick, pullStep, type PullEvent, type PullState } from '../core/pullGesture.ts'
import { isInstalled } from './displayMode.ts'
import type { EngineView } from './freshness.ts'

/*
 * The home's pull to refresh (Batch SIMPLE-6, H5), the hook around
 * src/core/pullGesture.ts. The gesture lives in a ref, not only in render
 * state: a release that came before a render read a stale "pulling" (Batch
 * SIMPLE-5, S0). Off in a browser tab (src/lib/displayMode.ts): no handlers
 * at all, so the browser's own pull is never fought.
 */
export type PullHandlers = Pick<HTMLAttributes<HTMLDivElement>, 'onTouchStart' | 'onTouchMove' | 'onTouchEnd' | 'onTouchCancel'>

export function usePullRefresh(onRefresh: () => void, view: EngineView, installed: boolean = isInstalled()): { state: PullState; handlers: PullHandlers } {
  const ref = useRef<PullState>(PULL_IDLE)
  const [state, setState] = useState<PullState>(PULL_IDLE)
  const refresh = useRef(onRefresh)
  useEffect(() => {
    refresh.current = onRefresh
  }, [onRefresh])

  const send = (e: PullEvent) => {
    const r = pullStep(ref.current, e)
    if (r.state === ref.current) return
    ref.current = r.state
    setState(r.state)
    if (r.buzz) buzz()
    if (r.refresh) refresh.current()
  }

  /* The engine's state, to know when the data landed. */
  useEffect(() => {
    send({ kind: 'engine', state: view.state, oldestAt: view.oldestAt ?? null, now: Date.now() })
  }, [view.state, view.oldestAt]) // eslint-disable-line react-hooks/exhaustive-deps

  /* The timed phases: one timer for the next change. */
  const next = pullNextTick(state)
  useEffect(() => {
    if (next === null) return
    const t = setTimeout(() => send({ kind: 'tick', now: Date.now() }), Math.max(0, next - Date.now()))
    return () => clearTimeout(t)
  }, [next]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!installed) return { state, handlers: {} }
  return {
    state,
    handlers: {
      onTouchStart: (e: ReactTouchEvent<HTMLDivElement>) => {
        const t = e.touches[0]
        /* A part of the home whose drag is its own marks itself data-no-pull. Batch SIMPLE-6, H1.1: in the Just-weather home's scroll, a drag down is the scroll going back up until it is at its top; only then a pull. */
        const el = e.target instanceof Element ? e.target : null
        const own = el !== null && el.closest('[data-no-pull]') !== null
        /* SIMPLE-8c, decision 8: the tile home's body scrolls too at the largest text. */
        const scroller = el?.closest('.homep__body--weather, .homep__body--scroll') ?? null
        if (t === undefined || own || (scroller !== null && scroller.scrollTop > 0)) return
        send({ kind: 'start', x: t.clientX, y: t.clientY, touches: e.touches.length, now: Date.now() })
      },
      onTouchMove: (e: ReactTouchEvent<HTMLDivElement>) => {
        const t = e.touches[0]
        if (t !== undefined) send({ kind: 'move', x: t.clientX, y: t.clientY, now: Date.now() })
      },
      onTouchEnd: () => send({ kind: 'end', now: Date.now() }),
      onTouchCancel: () => send({ kind: 'cancel', now: Date.now() }),
    },
  }
}

/** A light tick as the pull snaps: Android only (iOS Safari has no vibrate for the web). */
function buzz(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(8)
  } catch {
    /* no vibrate here */
  }
}
