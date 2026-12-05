import { memo, useLayoutEffect, useState, type ComponentType } from 'react'

/*
 * A SCREEN THAT DOES NOT RE-RENDER WHEN ONLY ITS PARENT'S HANDLERS CHANGED
 * (Batch SIMPLE-5, C1: taps feel frozen). App re-renders on every state
 * change, and hands the home new arrow functions each time, so opening a page
 * over the home rebuilt the whole home in the same task as the page. Wrapped
 * in steady(), a component's function props are steady trampolines that call
 * the latest handler, and it re-renders only when a value prop changes.
 * Handlers are read when called (a tap), never during render.
 */
type Fn = (...args: unknown[]) => unknown

/** One mounted component's latest props and its trampolines: each calls the latest handler of its name. */
export class Trampolines {
  private latest: Record<string, unknown> = {}
  private made = new Map<string, Fn>()
  /** The props the next call reads (after each commit). */
  hold(props: Record<string, unknown>): void {
    this.latest = props
  }
  of(k: string): Fn {
    let t = this.made.get(k)
    if (t === undefined) {
      t = (...args: unknown[]) => (this.latest[k] as Fn | undefined)?.(...args)
      this.made.set(k, t)
    }
    return t
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any component's props
export function steady<P extends Record<string, any>>(Component: ComponentType<P>): ComponentType<P> {
  const Inner = memo(Component)
  function Steady(props: P) {
    const [tramps] = useState(() => {
      const t = new Trampolines()
      t.hold(props)
      return t
    })
    useLayoutEffect(() => tramps.hold(props))
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(props)) out[k] = typeof v === 'function' ? tramps.of(k) : v
    return <Inner {...(out as P)} />
  }
  Steady.displayName = `Steady(${Component.displayName ?? Component.name})`
  return Steady
}
