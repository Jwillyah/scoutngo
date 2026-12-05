import { describe, expect, it } from 'vitest'
import { Trampolines } from './steady.tsx'

/* Batch SIMPLE-5, C1: the home keeps one handler per name across App's renders, and a tap calls the latest one. */
describe('steady handlers', () => {
  it('one function per name, whatever the parent hands down', () => {
    const t = new Trampolines()
    t.hold({ onOpen: () => 1 })
    const first = t.of('onOpen')
    t.hold({ onOpen: () => 2 })
    expect(t.of('onOpen')).toBe(first)
    expect(t.of('onMenu')).not.toBe(first)
  })

  it('calls the handler held last, with its arguments', () => {
    const t = new Trampolines()
    const seen: unknown[] = []
    t.hold({ onOpen: (k: unknown) => seen.push(['old', k]) })
    const open = t.of('onOpen')
    t.hold({ onOpen: (k: unknown, at: unknown) => seen.push(['new', k, at]) })
    open('sky', 5)
    expect(seen).toEqual([['new', 'sky', 5]])
  })

  it('a handler that is gone is a no-op, not a throw', () => {
    const t = new Trampolines()
    t.hold({ onOpen: () => 1 })
    const open = t.of('onOpen')
    t.hold({})
    expect(open()).toBeUndefined()
  })
})
