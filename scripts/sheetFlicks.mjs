/*
 * FLICKS AND SLOW DRAGS ON THE PLAN SHEET, AND WHERE IT LANDED.
 *
 * Shared by scripts/measure-sheet-flicks.mjs (records the count) and the
 * gesture audit (fails the gate on a wrong landing).
 *
 * 29 Oct, from the pier: "Today you have to hold and pull slowly, and it
 * often doesn't move. Must work like Apple Maps: a quick flick moves it.
 * A flick down of any length goes to the next lower snap point, a flick up
 * to the next higher. A slow drag snaps to the nearest point on release."
 *
 * Real touch input (Input.dispatchTouchEvent under touch emulation). Each
 * flick starts from a settled detent, on the grab handle, the date row or
 * the card's empty space, at one of several speeds and lengths. What it
 * should do:
 *
 *   flick up       the next detent above the one it started at (full stays full)
 *   flick down     the next below (peek stays peek)
 *   slow drag      the detent nearest where it was let go
 *
 * JUDGED BY THE SPEED THE PAGE SAW, NOT THE SPEED ASKED. A dispatch is a
 * round trip of about 50 ms, so a short quick flick arrives as one move and
 * reads slower than it was asked: such a drag is judged as the slow drag it
 * was. So that this cannot quietly turn every flick into a slow drag, each
 * detent and direction must have had at least 12 of its 20 arrive faster
 * than the flick speed (src/core/sheetMotion.ts FLICK_PX_PER_MS), or the run
 * says it could not look.
 */
import { FLICK_PX_PER_MS } from '../src/core/sheetMotion.ts'

const ORDER = ['peek', 'half', 'full']
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Where a drag can start: the handle, the date row, and blank space in the card, read fresh. */
const STARTS = `JSON.stringify((() => {
  const r = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return b.height < 4 ? null : { x: b.left + b.width / 2, y: b.top + Math.min(b.height / 2, 20) } }
  const sheet = document.querySelector('.sheet')
  const body = document.querySelector('.sheet__body:not([hidden])')
  let blank = null
  if (body) {
    /* A point in the body whose top element is no control: blank card. */
    const b = body.getBoundingClientRect()
    for (let y = b.top + 10; y < Math.min(b.bottom, innerHeight) - 10 && blank === null; y += 14)
      for (let x = b.left + 12; x < b.right - 12; x += 30) {
        const e = document.elementFromPoint(x, y)
        if (e && body.contains(e) && !e.closest('button, a, input, select, textarea, [role=slider], svg')) { blank = { x, y }; break }
      }
  }
  return { handle: r(document.querySelector('.sheet__grab')), date: r(document.querySelector('.tbar__when')), blank, detent: sheet?.dataset.detent ?? null, height: sheet?.getBoundingClientRect().height ?? null }
})())`

const detentNow = (ev) => ev(`document.querySelector('.sheet')?.dataset.detent ?? null`)

/** A touch step, ms: the moves of a drag are this far apart in the event's own time (a phone's touch rate is 60-120 Hz). */
export const STEP_MS = 8

/**
 * When each move of a drag happens, ms after the finger came down, and the
 * share of the way it has gone: `duration` ms at an even speed, in steps of at
 * most STEP_MS, at least two, the last exactly at the end.
 */
export function dragSteps(duration) {
  const n = Math.max(2, Math.ceil(duration / STEP_MS))
  return Array.from({ length: n }, (_, i) => ({ at: (duration * (i + 1)) / n, share: (i + 1) / n }))
}

/**
 * One vertical drag: `dy` total px (negative is up), at `speed` px/ms, with
 * an optional still hold before release.
 *
 * TIMED BY THE EVENTS' OWN STAMPS, NOT THE RUNNER'S CLOCK (SIMPLE-8d-2e, 1).
 * The page reads a flick's speed from the touch events' timeStamp
 * (src/components/BottomSheet.tsx, releaseVelocity). Paced by the runner's
 * clock, each move went where the finger "would be by now", and each dispatch
 * is a round trip of about 35 ms: a 90 px flick at 2.4 px/ms went out as
 * moves at 5, 36 and 71 ms, nearly all of it in the first, and the page read
 * its last 2-4 px over 35 ms as 0.035 to 0.2 px/ms, a slow drag. How many did
 * depended on the runner's round trips: 3 of 6 one run, 4 the next. Now every
 * move carries its own timestamp (Input.dispatchTouchEvent `timestamp`,
 * seconds since the epoch), STEP_MS apart at the speed asked, so the page sees
 * the same speeds every run whatever the runner's latency. The runner still
 * waits until each move's time has come, so no event is stamped ahead of the
 * page's clock.
 */
export async function verticalDrag(send, at, dy, speed, holdMs = 0) {
  const duration = Math.abs(dy) / speed
  const t0 = Date.now()
  const stamp = (ms) => (t0 + ms) / 1000
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: at.y, id: 0 }], timestamp: stamp(0) })
  const sent = []
  for (const step of dragSteps(duration)) {
    const late = t0 + step.at - Date.now()
    if (late > 0) await sleep(late)
    sent.push(Math.round(Date.now() - t0))
    await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x, y: at.y + dy * step.share, id: 0 }], timestamp: stamp(step.at) })
  }
  const endAt = duration + holdMs
  const late = t0 + endAt - Date.now()
  if (late > 0) await sleep(late)
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: stamp(Math.max(endAt, Date.now() - t0)) })
  return { sent }
}

/*
 * WHICH GESTURES HOLD BEFORE LETTING GO (SIMPLE-8d-2f 5b; Jwilly: "follow
 * the app, not the test. A flick has no hold and a drag-to-scrub does").
 * The app reads a release's speed from the moves alone (src/core/sheetMotion.ts
 * releaseVelocity): a still finger sends none, so a hold never makes a drag
 * slow. So each drag here is the gesture it tests:
 *
 *   flick            no hold: let go while moving (the sheet's flicks, the
 *                    ruler's sideways swipe that coasts, a drag up the sheet)
 *   slow sheet pull  no hold: slow by its speed, SLOW_PX_PER_MS
 *   drag-to-scrub    SCRUB_HOLD_MS still on the time it wants, then let go
 *                    (the Tide curve, the tide card's curve)
 *   tap              one point, no move
 */
export const SCRUB_HOLD_MS = 250

/**
 * A touch drag through `pts`, one point every 16 ms of the events' own time
 * (SIMPLE-8d-2e, 1: each event carries its timestamp, so the speed the page
 * reads is the one asked, not the runner's round trips), then `holdMs` still
 * before the release (a scrub's; a flick's is 0).
 */
export async function touchDrag(send, pts, wait, holdMs = 0) {
  const t0 = Date.now()
  const stamp = (i) => (t0 + i * 16) / 1000
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...pts[0], id: 0 }], timestamp: stamp(0) })
  for (const [i, p] of pts.slice(1).entries()) {
    await wait(16)
    await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...p, id: 0 }], timestamp: stamp(i + 1) })
  }
  await wait(16 + holdMs)
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: Math.max(stamp(pts.length) + holdMs / 1000, Date.now() / 1000) })
}

/** The speed the page saw over the last 80 ms before release, px/ms (negative is up). Installed once per page. */
export const SPEED_PROBE = `(() => {
  if (window.__flick) return 'ok'
  const F = (window.__flick = { s: [], last: null })
  addEventListener('touchstart', (e) => { F.s = [[e.timeStamp, e.touches[0].clientY]] }, { capture: true, passive: true })
  addEventListener('touchmove', (e) => { F.s.push([e.timeStamp, e.touches[0].clientY]) }, { capture: true, passive: true })
  addEventListener('touchend', () => {
    const s = F.s, last = s[s.length - 1]
    let first = s[0]
    for (let i = s.length - 1; i >= 0; i--) { if (last[0] - s[i][0] > 80) break; first = s[i] }
    F.last = last[0] === first[0] ? 0 : (last[1] - first[1]) / (last[0] - first[0])
    F.gaps = s.slice(1).map((x, i) => Math.round(x[0] - s[i][0]))
  }, { capture: true, passive: true })
  return 'ok'
})()`

/*
 * SETTLED, NOT TIMED (Batch E): until the sheet's height holds still for
 * three reads 100 ms apart, at most 3 s. A fixed wait read a sheet still
 * moving as one that landed wrong whenever the machine was busy.
 */
async function settled(ev, wait) {
  let last = -1
  let still = 0
  for (let t = 0; t < 3000 && still < 3; t += 100) {
    const h = await ev(`Math.round(document.querySelector('.sheet')?.getBoundingClientRect().height ?? -1)`)
    still = h === last ? still + 1 : 0
    last = h
    await wait(100)
  }
}

/** Puts the sheet at a detent by its own handle's tap (which steps peek, half, full, peek). */
async function settleAt(ev, wait, want) {
  for (let i = 0; i < 4; i += 1) {
    if ((await detentNow(ev)) === want) return true
    await ev(`document.querySelector('.sheet__handle')?.click()`)
    await settled(ev, wait)
  }
  return (await detentNow(ev)) === want
}

export const FLICKS = [
  /* [length px, speed px/ms]: a thumb's flicks, short to long. */
  [24, 1.2], [40, 0.9], [60, 1.6], [90, 2.4], [120, 1.8],
  [30, 2], [48, 1], [70, 0.8], [100, 1.4], [16, 1.5],
]
export const MIN_REAL_FLICKS = 12
/** A slow drag's speed, px/ms: well under FLICK_PX_PER_MS. */
export const SLOW_PX_PER_MS = 0.15

/**
 * Runs the flicks and slow drags; returns one row per drag with what it should
 * have done and what it did. `perDirection` flicks each way from each detent.
 */
/** How many times a flick whose moves arrived all at once is tried again. */
export const COALESCED_RETRIES = 2

export async function runSheetFlicks({ send, ev, wait }, perDirection = 20, flow = null) {
  const rows = []
  /* The detents' heights first: a drag that arrived slow is judged against them. */
  const heights = {}
  for (const d of ORDER) {
    if (await settleAt(ev, wait, d)) {
      await wait(400)
      heights[d] = JSON.parse(await ev(STARTS)).height
    }
  }
  const nearest = (h) => ORDER.reduce((best, d) => (Math.abs(heights[d] - h) < Math.abs(heights[best] - h) ? d : best))
  rows.realFlicks = {}
  for (const from of ORDER) {
    for (const dir of ['up', 'down']) {
      rows.realFlicks[`${from} ${dir}`] = 0
      for (let k = 0; k < perDirection; k += 1) {
        if (!(await settleAt(ev, wait, from))) {
          rows.push({ from, kind: `flick ${dir}`, want: null, got: null, note: `could not settle at ${from}` })
          continue
        }
        /*
         * THE CONTENT AT ITS TOP, as docs/gestures.md has it: at full a pull
         * down in scrolled content scrolls the content, by design. Once the
         * shoot card grew taller than full (Save for offline, 29 Oct), the
         * flicks up on blank card scrolled it, and every flick down after them
         * was the content's, correctly, and read here as the sheet failing.
         */
        await ev(`(() => { const b = document.querySelector('.sheet__body:not([hidden])'); if (b) b.scrollTop = 0; return 1 })()`)
        await wait(350)
        const s = JSON.parse(await ev(STARTS))
        const where = ['handle', 'date', 'blank'][k % 3]
        const at = s[where] ?? s.handle
        const [len, speed] = FLICKS[k % FLICKS.length]
        /*
         * Batch Polish 2, Section 0: a flick timed only while frames are drawn
         * (scripts/preflight.mjs framesFlowing). And a flick whose moves
         * reached the page all at once (the page saw under 0.005 px/ms, printed 0.00: the tab drew
         * no frame mid-drag, and touches move with frames) was not a flick the
         * page could judge: it is tried again from the same detent, at most
         * COALESCED_RETRIES times. A sheet that truly reads no speed reads 0
         * every time and still fails.
         */
        let got = null
        let seen = null
        for (let attempt = 0; attempt <= COALESCED_RETRIES; attempt += 1) {
          if (attempt > 0) {
            rows.coalesced = (rows.coalesced ?? 0) + 1
            if (!(await settleAt(ev, wait, from))) break
            await ev(`(() => { const b = document.querySelector('.sheet__body:not([hidden])'); if (b) b.scrollTop = 0; return 1 })()`)
            await wait(350)
          }
          await ev(SPEED_PROBE)
          if (flow !== null) await flow()
          const d = await verticalDrag(send, at, dir === 'up' ? -len : len, speed)
          await settled(ev, wait)
          got = await detentNow(ev)
          seen = await ev(`window.__flick?.last ?? null`)
          const gaps = await ev(`JSON.stringify(window.__flick?.gaps ?? null)`)
          if (process.env.SCOUTNGO_FLICK_DIAG && !(typeof seen === 'number' && Math.abs(seen) >= FLICK_PX_PER_MS)) console.log(`  DIAG ${from} ${dir} ${len}px@${speed}: page saw ${typeof seen === 'number' ? seen.toFixed(3) : seen} px/ms; page move gaps ms ${gaps}; runner sent moves at ms ${JSON.stringify(d?.sent)}`)
          if (typeof seen !== 'number' || Math.abs(seen) >= 0.005) break
        }
        const i = ORDER.indexOf(from)
        const fast = typeof seen === 'number' && Math.abs(seen) >= FLICK_PX_PER_MS
        if (fast) rows.realFlicks[`${from} ${dir}`] += 1
        const released = Math.max(heights.peek, Math.min(heights.full, heights[from] + (dir === 'up' ? len : -len)))
        const want = !fast ? nearest(released) : dir === 'up' ? ORDER[Math.min(2, i + 1)] : ORDER[Math.max(0, i - 1)]
        rows.push({ from, kind: fast ? `flick ${dir}` : `flick ${dir}, arrived slow`, on: s[where] ? where : 'handle', len, speed, seen, want, got, wrong: got !== want })
      }
    }
  }
  /* Slow drags (no hold: slow by their speed, SIMPLE-8d-2f 5b): they settle on the detent nearest where they were let go. */
  /* For each detent, drags that end a little past it, and two-thirds of the way to each neighbour. */
  const slow = []
  for (const from of ORDER) {
    const i = ORDER.indexOf(from)
    for (const to of [ORDER[i - 1], ORDER[i + 1]].filter(Boolean)) {
      const gap = heights[to] - heights[from]
      slow.push([from, Math.round(gap * 0.3)], [from, Math.round(gap * 0.7)])
    }
  }
  for (const [from, grow] of slow) {
    if (!(await settleAt(ev, wait, from))) {
      rows.push({ from, kind: 'slow drag', want: null, got: null, note: `could not settle at ${from}` })
      continue
    }
    await wait(350)
    const s0 = JSON.parse(await ev(STARTS))
    /*
     * SLOW IS UNDER THE FLICK SPEED (SIMPLE-8d-2e, 1). These were asked at
     * 0.25 px/ms, the flick speed itself (src/core/sheetMotion.ts
     * FLICK_PX_PER_MS), and passed when the runner's clock paced them.
     * Stamped at the speed asked, the page read 0.25 and, by its rule (under
     * 0.25 is slow), flicks: 4 of 8 landed a detent on (22 Dec, first stamped
     * run alone).
     * The 160 ms hold did not make them slow either: the page's speed is
     * the moves' (releaseVelocity), and a finger held still sends none. So a
     * slow drag is 0.15 px/ms, the "deliberate slow pull under 150" a second
     * there, and (SIMPLE-8d-2f 5b, following the app) it has no hold: a hold
     * is a scrub's (SCRUB_HOLD_MS, above).
     */
    await verticalDrag(send, s0.handle, -grow, SLOW_PX_PER_MS)
    await settled(ev, wait)
    const got = await detentNow(ev)
    const want = nearest(heights[from] + grow)
    rows.push({ from, kind: 'slow drag', on: 'handle', len: Math.abs(grow), speed: SLOW_PX_PER_MS, want, got, wrong: got !== want })
  }
  rows.heights = heights
  return rows
}
