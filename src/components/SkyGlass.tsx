import '../styles/sky-glass.css'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { cloudSpritePixels, hexRgb, skyFoot, skyMotionState, type SkyGlassScene } from '../core/skyGlass.ts'
import { readStillSky } from '../lib/liveSkySetting.ts'
import { scatter, starOpacity, STAR_BAND } from '../core/liveSky.ts'

/*
 * THE SKY ENGINE'S RENDERER (Batch SIMPLE-7, Section 1, W1). Draws a scene
 * from src/core/skyGlass.ts on ONE canvas, full-bleed, behind the page, and
 * decides nothing itself.
 *
 *   - the gradient, glow and stars are drawn at once, in the layout effect,
 *     before the first paint; motion (clouds, precip) starts only when the
 *     scene says something moves, which is after the forecast has landed
 *   - at most FPS frames a second; the time of each frame is kept, and the
 *     sky turns static if the average passes FRAME_BUDGET_MS (data-frame-ms
 *     carries it for the audits)
 *   - paused while the tab is hidden, while off the screen and while covered
 *     (SIMPLE-8); static under Reduce Motion, in the audits and on a
 *     low-power device (two cores or fewer, or Save-Data)
 */
export const FRAME_BUDGET_MS = 2
const FPS = 30

const rgba = (hex: string, a: number) => {
  const [r, g, b] = hexRgb(hex)
  return `rgba(${r},${g},${b},${a})`
}

function lowPower(): boolean {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } }
  return (nav.hardwareConcurrency ?? 8) <= 2 || nav.connection?.saveData === true
}
function reduceMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** The parts that do not move, drawn once per size and scene. */
function drawStill(ctx: CanvasRenderingContext2D, w: number, h: number, s: SkyGlassScene) {
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, s.stops[0])
  g.addColorStop(0.55, s.stops[1])
  g.addColorStop(1, s.stops[2])
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  if (s.glow !== null) {
    const r = Math.max(w, h) * (s.glow.body === 'sun' ? 0.55 : 0.3)
    const rg = ctx.createRadialGradient(s.glow.x * w, s.glow.y * h, 0, s.glow.x * w, s.glow.y * h, r)
    rg.addColorStop(0, rgba(s.glow.colour, s.glow.alpha))
    rg.addColorStop(1, rgba(s.glow.colour, 0))
    ctx.fillStyle = rg
    ctx.fillRect(0, 0, w, h)
  }
  for (const st of scatter(s.stars.count, 3)) {
    ctx.fillStyle = `rgba(255,255,255,${Math.min(s.stars.maxOpacity, starOpacity(st.r))})`
    ctx.beginPath()
    ctx.arc(st.x * w, st.y * h * STAR_BAND, 0.6 + st.r * 0.9, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** One soft cloud as a sprite, drawn once: its pixels are src/core/skyGlass.ts cloudSpritePixels (SIMPLE-8b, 1.10: the old gradient sprite was cut flat along its top). */
function cloudSprite(colour: string, alpha: number, size: number): HTMLCanvasElement {
  const px = cloudSpritePixels(colour, alpha, size)
  const c = document.createElement('canvas')
  c.width = px.width
  c.height = px.height
  c.getContext('2d')?.putImageData(new ImageData(px.data as unknown as Uint8ClampedArray<ArrayBuffer>, px.width, px.height), 0, 0)
  return c
}

/*
 * SIMPLE-8b, 1.10: the page under the canvas is painted the sky's foot
 * (src/core/skyGlass.ts skyFoot, as --sky-foot; src/styles/look-d.css), so the home indicator's band, where the
 * canvas does not reach in the installed app, is the same colour as the sky
 * above it. The last sky drawn wins (a page's over the home's); when it goes,
 * the one under it paints again; with none, the stylesheets' grounds.
 */
const feet: { id: object; colour: string }[] = []
function paintFoot() {
  const top = feet[feet.length - 1]
  if (top === undefined) document.documentElement.style.removeProperty('--sky-foot')
  else document.documentElement.style.setProperty('--sky-foot', top.colour)
}

export function SkyGlass({ scene }: { scene: SkyGlassScene }) {
  const footId = useRef<object>({})
  const key = JSON.stringify(scene)
  useLayoutEffect(() => {
    const id = footId.current
    const foot = skyFoot(scene, window.innerWidth, window.innerHeight)
    const at = feet.findIndex((f) => f.id === id)
    if (at >= 0) feet[at].colour = foot
    else feet.push({ id, colour: foot })
    paintFoot()
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const id = footId.current
    return () => {
      const at = feet.findIndex((f) => f.id === id)
      if (at >= 0) feet.splice(at, 1)
      paintFoot()
    }
  }, [])
  const ref = useRef<HTMLCanvasElement | null>(null)

  /* The still sky, before the first paint. */
  useLayoutEffect(() => {
    const cv = ref.current
    const ctx = cv?.getContext('2d') ?? null
    if (cv === null || ctx === null) return
    const w = cv.clientWidth || window.innerWidth
    const h = cv.clientHeight || window.innerHeight
    cv.width = w
    cv.height = h
    drawStill(ctx, w, h, scene)
    ctx.fillStyle = `rgba(0,0,0,${scene.scrim})`
    ctx.fillRect(0, 0, w, h)
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps

  /* The motion, only when something moves. */
  useEffect(() => {
    const cv = ref.current
    const ctx = cv?.getContext('2d') ?? null
    if (cv === null || ctx === null) return
    const w = cv.width
    const h = cv.height
    const still = document.createElement('canvas')
    still.width = w
    still.height = h
    const sctx = still.getContext('2d')
    if (sctx === null) return
    drawStill(sctx, w, h, scene)
    const size = Math.round(Math.max(w, h) * 0.22)
    /* Each cloud is drawn scaled (0.7 to 1.5): smoothed, never stepped. */
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    const sprite = scene.clouds.count > 0 ? cloudSprite(scene.clouds.colour, scene.clouds.alpha, size) : null
    const clouds = scatter(scene.clouds.count, 7).map((c) => ({ x: c.x * (w + size * 2) - size * 2, y: (0.04 + c.y * 0.6) * h, k: 0.7 + c.r * 0.8 }))
    const drops = scene.precip === null ? [] : scatter(scene.precip.count, 11).map((d) => ({ x: d.x * w, y: d.y * h, v: 0.6 + d.r * 0.6 }))
    let t0 = performance.now()
    let spent = 0
    let frames = 0
    const frame = (now: number) => {
      const started = performance.now()
      const dt = Math.min(0.1, (now - t0) / 1000)
      t0 = now
      ctx.drawImage(still, 0, 0)
      if (sprite !== null) {
        for (const c of clouds) {
          c.x += scene.drift.dx * dt * c.k
          c.y += scene.drift.dy * dt * c.k
          const cw = size * 2 * c.k
          if (c.x > w) c.x = -cw
          if (c.x < -cw) c.x = w
          ctx.drawImage(sprite, c.x, c.y, cw, size * c.k)
        }
      }
      if (scene.precip !== null) {
        const snow = scene.precip.kind === 'snow'
        const fall = (snow ? 40 : scene.precip.kind === 'drizzle' ? 300 : 520) * dt
        ctx.strokeStyle = `rgba(255,255,255,${snow ? 0.5 : 0.28})`
        ctx.fillStyle = 'rgba(255,255,255,0.55)'
        ctx.lineWidth = 1
        ctx.beginPath()
        for (const d of drops) {
          d.y += fall * d.v
          d.x += scene.drift.dx * dt * 0.3
          if (d.y > h) d.y = -10
          if (d.x > w) d.x = 0
          if (d.x < 0) d.x = w
          if (snow) ctx.rect(d.x, d.y, 2, 2)
          else {
            ctx.moveTo(d.x, d.y)
            ctx.lineTo(d.x - 2, d.y + (scene.precip.kind === 'drizzle' ? 6 : 11))
          }
        }
        if (snow) ctx.fill()
        else ctx.stroke()
      }
      if (scene.fog !== null) {
        ctx.fillStyle = rgba(scene.fog.colour, scene.fog.alpha)
        ctx.fillRect(0, 0, w, h)
      }
      ctx.fillStyle = `rgba(0,0,0,${scene.scrim})`
      ctx.fillRect(0, 0, w, h)
      spent += performance.now() - started
      frames += 1
      if (frames % 30 === 0) cv.dataset.frameMs = (spent / frames).toFixed(2)
      return spent / frames
    }
    /* One frame always, so the clouds, the rain and the fog are there even when nothing then moves. */
    frame(performance.now())
    /* SIMPLE-8: moving only while it can be seen (src/core/skyGlass.ts skyMotionState). */
    const base = { moving: scene.moving, reduceMotion: reduceMotion(), lowPower: lowPower(), still: readStillSky() }
    if (skyMotionState({ ...base, hidden: false, onScreen: true, covered: false }) === 'static') {
      cv.dataset.motion = 'static'
      return
    }
    let raf = 0
    let last = 0
    let running = false
    let overBudget = false
    let onScreen = true
    let covered = false
    const stop = () => {
      cancelAnimationFrame(raf)
      running = false
    }
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      if (now - last < 1000 / FPS - 2) return
      last = now
      const avg = frame(now)
      if (frames >= 60 && avg > FRAME_BUDGET_MS) {
        /* Over budget on this device: stay where it is. */
        overBudget = true
        stop()
        cv.dataset.motion = 'static'
        cv.dataset.frameMs = avg.toFixed(2)
      }
    }
    const update = () => {
      if (overBudget) return
      const m = skyMotionState({ ...base, hidden: document.hidden, onScreen, covered })
      cv.dataset.motion = m
      if (m === 'on' && !running) {
        running = true
        t0 = performance.now()
        raf = requestAnimationFrame(loop)
      } else if (m !== 'on' && running) stop()
    }
    /* Off the screen: scrolled away, display none, a page closed over it. */
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver((es) => {
      onScreen = es.some((e) => e.isIntersecting)
      update()
    }) : null
    io?.observe(cv)
    /* Covered: what is on top at the canvas's middle is not its own page (the map, a sheet, another page over it). Once a second, not per frame. */
    const root = cv.parentElement
    const check = () => {
      const r = cv.getBoundingClientRect()
      const x = Math.min(window.innerWidth - 1, Math.max(0, r.left + r.width / 2))
      const y = Math.min(window.innerHeight - 1, Math.max(0, r.top + r.height / 2))
      const top = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(x, y) : null
      const now = top !== null && root !== null && !root.contains(top)
      if (now !== covered) {
        covered = now
        update()
      }
    }
    const every = window.setInterval(check, 1000)
    document.addEventListener('visibilitychange', update)
    const first = window.setTimeout(() => {
      check()
      update()
    }, 0)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(every)
      io?.disconnect()
      stop()
      document.removeEventListener('visibilitychange', update)
    }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <canvas
      ref={ref}
      className="skyglass"
      aria-hidden="true"
      data-sky-glass={scene.band}
      data-sky-clouds={scene.clouds.count}
      data-sky-stars={scene.stars.count}
      data-sky-precip={scene.precip?.kind ?? 'none'}
      data-sky-fog={scene.fog === null ? 'no' : 'yes'}
      data-sky-scrim={scene.scrim}
    />
  )
}
