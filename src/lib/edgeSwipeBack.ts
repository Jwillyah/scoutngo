import { SWIPE_SETTLE_MS, crossedBackLine, decideSwipe, releaseSwipe, startsAtEdge, swipeOffset, swipeProgress, swipeVelocity, type SwipeSample } from '../core/edgeSwipe.ts'
import { topBackControl } from './systemBack.ts'

/*
 * THE EDGE SWIPE BACK, IN THE PAGE (SIMPLE-8, 4.7). The decision is
 * src/core/edgeSwipe.ts; this is the finger and the page.
 *
 * WHAT GOES BACK. The same thing the ‹ does: the swipe presses the on-screen
 * Back of the page on top, found as Android's system Back finds it
 * (src/lib/systemBack.ts topBackControl). So a swipe lands exactly where the
 * arrow would (a page's inner view first, then the page), and a page with no
 * Back (the home) has no swipe. Only a PAGE's Back counts: with a sheet or
 * the Menu on top (their × is the control on top) there is no swipe.
 *
 * WHAT MOVES. The page's own box (the child of <body> it is drawn in: a page
 * portal, or the app's root for the map) follows the finger. Under it:
 *   the home or the page before, when it is drawn under (Weather, Sky,
 *   Drone, Fish open over the home; About over Settings), dimmed a little and
 *   lighter as the page goes;
 *   otherwise the app's navy ground (--d-night-top, the colour it opens on):
 *   the map left under Surf and Tide is not where their Back goes, so it is
 *   not shown as if it were. (A page opened from the map goes back to the
 *   map and still gets the ground: the map is not told apart from the map
 *   left under a page; a choice for plainness, said here.)
 *
 * WHO ELSE SEES THE TOUCH. A touch that starts in the 20 px edge zone of a
 * page is the swipe's: its touchstart and pointer events stop at the window,
 * so the map, a chart, a slider or the hour strip under it never starts a
 * drag. Up or down from there it lets go and the page scrolls natively (the
 * scroll is the browser's own, not an event anyone listens to). Further in,
 * nothing here looks at the touch at all.
 *
 * WHERE. Installed by App only in the installed iPhone app
 * (src/lib/displayMode.ts isIphoneInstalled).
 */

/** The Backs of pages (not sheets): the ones a swipe from the edge may press. */
export const PAGE_BACKS = ['.dpage__back', '.page__back', '.topbar__back'] as const

/** The page on top, as the swipe needs it. */
export interface SwipePage {
  /** The page sits `offset` px right, `progress` (0 → 1) of the way out. */
  follow: (offset: number, progress: number) => void
  /** Slides the page out ('back') or home ('snap'); `done` when it is there. */
  settle: (to: 'back' | 'snap', done: () => void) => void
  /** Presses the page's on-screen Back. */
  press: () => void
}

export interface EdgeSwipeEnv {
  width: () => number
  /** The page on top with a page Back, or null (the home; a sheet or the Menu on top). */
  page: () => SwipePage | null
  now: () => number
  /** A light tick at the back line, where the phone has one (navigator.vibrate). */
  tick: () => void
}

/** What a move did with the touch: not ours, ours but still deciding, or the swipe. */
export type SwipeMove = 'pass' | 'hold' | 'swipe'

/** One finger at a time: where it started, the page it moves, its samples. */
export function edgeSwipeTracker(env: EdgeSwipeEnv) {
  let touch: { x0: number; y0: number; page: SwipePage; swiping: boolean; dx: number; samples: SwipeSample[] } | null = null
  let settling = false
  return {
    /** A finger down at (x, y): true when the touch is the swipe's to decide. */
    start(x: number, y: number, at = env.now()): boolean {
      touch = null
      if (settling || !startsAtEdge(x)) return false
      const page = env.page()
      if (page === null) return false
      touch = { x0: x, y0: y, page, swiping: false, dx: 0, samples: [{ t: at, x }] }
      return true
    },
    /** Whether a finger is the swipe's (deciding or swiping). */
    holding(): boolean {
      return touch !== null
    },
    /** `at`: when the finger was there (the event's own time, so moves the page handles late are not read as a flick). */
    move(x: number, y: number, at = env.now()): SwipeMove {
      if (touch === null) return 'pass'
      const dx = x - touch.x0
      const dy = y - touch.y0
      if (!touch.swiping) {
        const d = decideSwipe(dx, dy)
        if (d === 'undecided') return 'hold'
        if (d === 'not') {
          touch = null
          return 'pass'
        }
        touch.swiping = true
      }
      const w = env.width()
      if (crossedBackLine(touch.dx, dx, w)) env.tick()
      touch.dx = dx
      touch.samples.push({ t: at, x })
      if (touch.samples.length > 12) touch.samples.shift()
      touch.page.follow(swipeOffset(dx, w), swipeProgress(dx, w))
      return 'swipe'
    },
    /** The finger lifted (or the touch was cancelled): what the page does. */
    end(cancelled = false): 'none' | 'back' | 'snap' {
      const t = touch
      touch = null
      if (t === null || !t.swiping) return 'none'
      const to = cancelled ? 'snap' : releaseSwipe({ dx: t.dx, velocity: swipeVelocity(t.samples), width: env.width() })
      settling = true
      t.page.settle(to, () => {
        settling = false
        if (to === 'back') t.page.press()
      })
      return to
    },
  }
}

/** The page on top with a page Back, in the real document, or null. */
export function pageOnTop(doc: Document): { control: HTMLElement; root: HTMLElement } | null {
  const control = topBackControl(doc)
  if (control === null || !PAGE_BACKS.some((s) => control.matches(s))) return null
  const root = control.closest<HTMLElement>('body > *')
  return root === null ? null : { control, root }
}

/**
 * Whether the screen Back goes to is drawn under the page: what a finger would
 * hit mid-screen with the page out of the way is the home or another page
 * (Weather over the home, About over Settings). Not the map under Surf and
 * Tide, or under a page opened from the home, and not nothing (the map itself).
 */
export function previousDrawnUnder(doc: Document, root: HTMLElement): boolean {
  const w = doc.documentElement.clientWidth
  const h = doc.documentElement.clientHeight
  const below = doc.elementsFromPoint(w / 2, h / 2).find((e) => e !== root && !root.contains(e))
  return below !== undefined && below.closest('.home, .page, .dpage') !== null
}

/** The swipe's page, drawn in the real document. */
function domPage(win: Window & typeof globalThis, control: HTMLElement, root: HTMLElement): SwipePage {
  const doc = win.document
  const kept = { transform: root.style.transform, transition: root.style.transition, willChange: root.style.willChange }
  let under: HTMLElement | null = null
  const underlay = (): HTMLElement => {
    if (under !== null) return under
    under = doc.createElement('div')
    under.className = `eswipe__under${previousDrawnUnder(doc, root) ? '' : ' eswipe__under--ground'}`
    under.setAttribute('aria-hidden', 'true')
    const z = win.getComputedStyle(root).zIndex
    if (z !== 'auto') under.style.zIndex = z
    root.parentNode?.insertBefore(under, root)
    return under
  }
  const put = (offset: number, progress: number) => {
    root.style.transform = `translate3d(${offset}px, 0, 0)`
    const u = underlay()
    u.style.setProperty('--eswipe-dim', String(Math.max(0, 1 - progress)))
  }
  const restore = () => {
    root.style.transform = kept.transform
    root.style.transition = kept.transition
    root.style.willChange = kept.willChange
    under?.remove()
    under = null
  }
  return {
    follow: (offset, progress) => {
      root.style.transition = 'none'
      root.style.willChange = 'transform'
      put(offset, progress)
    },
    settle: (to, done) => {
      const w = doc.documentElement.clientWidth
      root.style.transition = `transform ${SWIPE_SETTLE_MS}ms ease-out`
      if (under !== null) under.style.transition = `opacity ${SWIPE_SETTLE_MS}ms ease-out`
      put(to === 'back' ? w : 0, to === 'back' ? 1 : 0)
      win.setTimeout(() => {
        if (to === 'snap') restore()
        done()
      }, SWIPE_SETTLE_MS + 20)
    },
    press: () => {
      control.click()
      /* The page closes on the press; a page that stays (its inner view closed first, the map under the home) comes back in place. */
      win.setTimeout(restore, 120)
    },
  }
}

/** Installs the swipe on the window. Returns the way to take it out again. */
export function installEdgeSwipeBack(win: Window & typeof globalThis): { remove: () => void } {
  const tracker = edgeSwipeTracker({
    width: () => win.document.documentElement.clientWidth,
    page: () => {
      const p = pageOnTop(win.document)
      return p === null ? null : domPage(win, p.control, p.root)
    },
    now: () => win.performance.now(),
    tick: () => {
      const nav = win.navigator as Navigator & { vibrate?: (ms: number) => boolean }
      if (typeof nav.vibrate === 'function') nav.vibrate(8)
    },
  })
  /* Pointer events come before touch events: a pointer down in the edge zone of a page never reaches a chart or a slider under it. */
  let edgePointer = false
  const onPointer = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return
    if (e.type === 'pointerdown') edgePointer = startsAtEdge(e.clientX) && pageOnTop(win.document) !== null
    if (edgePointer || tracker.holding()) e.stopPropagation()
    if (e.type === 'pointerup' || e.type === 'pointercancel') edgePointer = false
  }
  const onStart = (e: TouchEvent) => {
    if (e.touches.length !== 1) {
      if (tracker.holding()) tracker.end(true)
      return
    }
    const t = e.touches[0]
    if (tracker.start(t.clientX, t.clientY, e.timeStamp)) e.stopPropagation()
  }
  const onMove = (e: TouchEvent) => {
    if (!tracker.holding()) return
    const t = e.touches[0]
    if (t === undefined) return
    const m = tracker.move(t.clientX, t.clientY, e.timeStamp)
    if (m === 'pass') return
    e.stopPropagation()
    if (m === 'swipe' && e.cancelable) e.preventDefault()
  }
  const onEnd = (e: TouchEvent) => {
    if (!tracker.holding()) return
    e.stopPropagation()
    tracker.end(e.type === 'touchcancel')
  }
  const opts = { capture: true, passive: false } as const
  const pointerTypes = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'] as const
  for (const type of pointerTypes) win.addEventListener(type, onPointer, opts)
  win.addEventListener('touchstart', onStart, opts)
  win.addEventListener('touchmove', onMove, opts)
  win.addEventListener('touchend', onEnd, opts)
  win.addEventListener('touchcancel', onEnd, opts)
  return {
    remove: () => {
      for (const type of pointerTypes) win.removeEventListener(type, onPointer, opts)
      win.removeEventListener('touchstart', onStart, opts)
      win.removeEventListener('touchmove', onMove, opts)
      win.removeEventListener('touchend', onEnd, opts)
      win.removeEventListener('touchcancel', onEnd, opts)
    },
  }
}
