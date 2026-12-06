/*
 * THE PHONE'S OWN BACK, ANDROID (Batch SIMPLE-5, B2).
 *
 * Most of this app's pages and sheets are state, not addresses: Weather, Sky,
 * Fish, Drone, the Menu and the rest open over the home without a history
 * entry. In a Chrome tab or the installed app, the system Back gesture or
 * button then goes to the entry BEFORE the app (the previous site, or the
 * Android home screen): the app closes from a page and the person's place is
 * lost. The on-screen Back is the rule (docs/navigation.md: Back is where you
 * came from, never out of the app from a page); this makes the system Back
 * press that same button.
 *
 * HOW. The app is entry 0. When a screen with a Back on it is up and a touch
 * just happened, a GUARD entry (same address) is pushed on top of entry 0, so
 * the system Back has somewhere to go that is still this app. A Back that
 * lands on entry 0 is read as "the person pressed Back": `press()` presses
 * the on-screen Back of the screen on top, and the guard goes back on. With
 * nothing to press (the home itself) the guard stays off and the next Back
 * leaves the app the way an Android app does. From the home that has never
 * opened a page there is no guard, so one press leaves.
 *
 * WHY AFTER A TOUCH. Chrome skips history entries a page pushed without a
 * tap (the history manipulation intervention), so a guard pushed at load is
 * not there when Back is pressed. And the check waits a moment after the tap,
 * because the tap that opens a page is also the touch before it exists.
 *
 * WHAT IT DOES NOT TOUCH. The Navigation API tells entry 0 from the others;
 * without it (Safari) there is no system Back to answer and nothing is
 * installed. The routed pages (/settings, /about, /privacy, /how, /credits)
 * push their own entries above the guard and close on their own popstate;
 * Back from them lands on the guard, and the next Back is this module's.
 */

export interface BackEnv {
  /** window.navigation, where the browser has it (Chrome and Android Chrome do; Safari does not). */
  navigation: { currentEntry: { index: number } | null } | undefined
  /** Pushes the guard entry: same address, marked as ours. */
  pushGuard: () => void
  /** Whether a screen with an on-screen Back is on top right now. */
  canPress: () => boolean
  /** Presses the on-screen Back of the screen on top. True when there was one to press. */
  press: () => boolean
  /** The events the module needs: a popstate, and a touch or key. */
  on: (type: 'popstate' | 'pointerup' | 'keyup', fn: () => void) => () => void
  /** A timer, so the check can wait for the screen the touch opened. */
  later: (fn: () => void, ms: number) => void
}

export interface BackLog {
  guards: number
  presses: number
  /** Backs that reached the app's first entry with nothing to press: the next one leaves. */
  roots: number
}

/** How long after a touch the screen is looked at again, in ms: a page that is already there, and one that arrives from a lazy file. */
export const LOOK_AFTER_MS = [250, 900, 2500, 5000]

/** Installs the system Back. Returns the way to take it out again, and what it has done. */
export function installSystemBack(env: BackEnv): { remove: () => void; log: BackLog; supported: boolean } {
  const log: BackLog = { guards: 0, presses: 0, roots: 0 }
  const nav = env.navigation
  if (nav === undefined || nav === null || nav.currentEntry === null) return { remove: () => {}, log, supported: false }
  /* A reload, or a return into a tab, lands above entry 0: the guard from before is still under it. */
  let guarded = (nav.currentEntry?.index ?? 0) > 0
  let alive = true
  /*
   * Only on the app's first entry. A screen with an address of its own (the Weather map's
   * ?layer=, /settings) already sits on an entry above it, and its Back is that entry's pop; a
   * guard pushed on top of it (same address) took that Back for itself: the Weather map stayed up
   * and kept its layer in the address (5 Dec, weather map and android audits).
   */
  const guard = () => {
    if (!alive || guarded || (nav.currentEntry?.index ?? 0) !== 0 || !env.canPress()) return
    env.pushGuard()
    guarded = true
    log.guards += 1
  }
  const touched = () => {
    if (guarded) return
    for (const ms of LOOK_AFTER_MS) env.later(guard, ms)
  }
  const offTouch = env.on('pointerup', touched)
  const offKey = env.on('keyup', touched)
  const offPop = env.on('popstate', () => {
    if ((nav.currentEntry?.index ?? 1) !== 0) return
    /* The entry popped was the app's own (the Weather map's, a routed page's), not the guard: that screen closes itself on this popstate; pressing too would close the one under it. */
    if (!guarded) return
    /* Back has reached the app's own first entry: the guard is spent. */
    guarded = false
    if (env.press()) {
      log.presses += 1
      /* The screen just closed may have another under it, or the home: the guard goes back on only if a Back is still on screen. */
      for (const ms of LOOK_AFTER_MS) env.later(guard, ms)
    } else {
      log.roots += 1
    }
  })
  return {
    remove: () => {
      alive = false
      offTouch()
      offKey()
      offPop()
    },
    log,
    supported: true,
  }
}

/**
 * The on-screen Back controls, the one on top first: sheets and pages before
 * the map's own "Back to the home". Each is a button the app already shows
 * and already answers; none is new.
 */
export const BACK_CONTROLS = [
  /* Batch SIMPLE-5, addendum 6, G2: the Kit and Saved drawer, over everything: its Done. */
  '.drawer__close',
  '.menu__x',
  '.spick__x',
  '.now__close',
  '.cal__close',
  '.camsheet__x',
  '.card2__x',
  '.vf__icon',
  '.dpage__back',
  '.page__back',
  '.topbar__back',
] as const

/**
 * Finds the control on top. A control counts only when it is on screen and is
 * what a finger would hit at its own centre (a control under a page is not on
 * top), except the Menu's scrim, a button under its own panel by design.
 */
export function topBackControl(doc: Document): HTMLElement | null {
  const vw = doc.documentElement.clientWidth
  const vh = doc.documentElement.clientHeight
  for (const selector of BACK_CONTROLS) {
    const found = [...doc.querySelectorAll<HTMLElement>(selector)].reverse()
    for (const el of found) {
      if (el.closest('[inert]') !== null) continue
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0 || r.bottom < 0 || r.right < 0 || r.top > vh || r.left > vw) continue
      if (selector !== '.menu__x') {
        const hit = doc.elementFromPoint(Math.min(vw - 1, Math.max(0, r.left + r.width / 2)), Math.min(vh - 1, Math.max(0, r.top + r.height / 2)))
        if (hit === null || (hit !== el && !el.contains(hit))) continue
      }
      return el
    }
  }
  return null
}

/** The real thing, for App. */
export function systemBackEnv(win: Window & typeof globalThis): BackEnv {
  return {
    navigation: (win as unknown as { navigation?: BackEnv['navigation'] }).navigation,
    pushGuard: () => win.history.pushState({ scoutngoGuard: true }, '', win.location.href),
    canPress: () => topBackControl(win.document) !== null,
    press: () => {
      const el = topBackControl(win.document)
      if (el === null) return false
      el.click()
      return true
    },
    on: (type, fn) => {
      win.addEventListener(type, fn, { capture: true })
      return () => win.removeEventListener(type, fn, { capture: true })
    },
    later: (fn, ms) => void win.setTimeout(fn, ms),
  }
}
