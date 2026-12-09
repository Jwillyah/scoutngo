import { CLAY_LOAD_MS, clayStatus, FLY_NO_GRAPHICS, flyGate, type ClayStatus } from '../lib/clayStatus.ts'
import { recordError } from '../lib/errorLog.ts'
import { BACK_TO_2D, failedWords, flyLoadMs, MEMORY_TITLE, type Failed3DWhy } from '../core/threeDGuard.ts'
import { flyPlatformHere } from '../lib/quality3d.ts'
import { writeFailed3D } from '../lib/threeDGuard.ts'
import { ScreenFailCard } from './ScreenBoundary.tsx'
/* The longest the 3D view waits for a kept scan before it builds without one (Batch LIVE, Section 5.2). */
const SCAN_WAIT_MS = 4000
import { Component, Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { logTouch, useTouchDebug } from '../lib/touchDebug.ts'
import { airspaceAt, type AirspaceShape } from '../core/airspaceLookup.ts'
import { ladderMarks, PART_107_FT, warningLine } from '../core/flightWarnings.ts'
import { airspaceShapes } from '../lib/airspace.ts'
import { facilityCellAt } from '../lib/uasfm.ts'
import { createPortal } from 'react-dom'
import { SENSORS } from '../core/fov.ts'
import type { LatLon } from '../core/geo.ts'
import { frameBox, observerPose, viewWidthDegrees, zoomWithin } from '../core/observer.ts'
import { zonedTimeToUtc } from '../core/timezone.ts'
import { localDate } from '../core/moonTimes.ts'
import { ensure3dOverview } from '../lib/offline3d.ts'
import { loadPlace, onPlace, placeState, type PlaceState } from '../lib/place.ts'
import type { StandRequest } from '../lib/standRequest.ts'
import type { ClayScene, GroundStatus, Pin } from '../three/world/scene.ts'
import { SCAN_EVENT, scanContextAt, useScan } from '../lib/lidar/useScan.ts'
import type { ScanContext } from '../lib/lidar/applyScan.ts'
import { scanLabel } from '../lib/lidar/applyScan.ts'
import { canopyPeaks, footprintMask } from '../lib/lidar/canopy.ts'
import type { Building } from '../lib/buildings.ts'
import { WATERMARK, type FlightPlay } from '../lib/preflight/play.ts'
import type { FlySession } from '../lib/fly/session.ts'
import { NO_STICKS, useFly } from '../lib/fly/useFly.ts'
import { obstacleBars, START, type FlyMode, type Sticks } from '../core/flyModel.ts'
import { pilotSpot } from '../core/pilotFigure.ts'
import { destinationPoint } from '../core/geo.ts'
import type { PathPoint } from '../core/flight.ts'
import { FlyControls } from './FlyControls.tsx'
import { ANIMATED_BELOW_FT, flyUnits } from '../lib/fly/hudUnits.ts'
import { imageryLine } from '../data/imagerySources.ts'
import type { CinemaInputs, Look } from '../three/world/inputs.ts'

const EMPTY: readonly Building[] = []

/*
 * THE 3D VIEW: a clay model of the place, at the time on the time bar.
 *
 * It sits where the map is, under the same top bar, sheet and time bar, so
 * the plan's controls keep working on it. The scene (three.js, src/three/
 * world/scene.ts) is loaded when this opens (the import below); the service
 * worker installs it with the app, so it opens offline too.
 *
 * STAND HERE puts the eye at a position: 1.6 m up on foot, or the planned
 * height for a drone spot, facing the aim, with the lens's frame drawn on the
 * screen and a zoom between the lens's two ends.
 */



interface Clay3DProps {
  venue: LatLon
  /** For the saved overview's name in the offline list. */
  venueLabel: string
  at: Date
  timeZone: string
  /** A sheet is up over the 3D view: the status line and the arcs' hour pills step aside (Batch E). */
  sheetOpen?: boolean
  /** The moon's arc and its pills: only while Sky's Moon page is open (Batch D). */
  moonShown?: boolean
  pins: readonly Pin[]
  stand: StandRequest | null
  onLeaveStand: () => void
  /** Batch LIVE, Section 5.2: back to the 2D map, offered when the 3D view has not shown in CLAY_LOAD_MS; Batch SIMPLE-4, Section 0: and when it failed for memory. */
  onBack2D?: () => void
  /** A Preflight move to fly (src/lib/preflight/play.ts), or null. */
  flight?: FlightPlay | null
  /** The time bar follows the move. */
  onFlightTime?: (at: Date) => void
  /** A recorded preview, or null with why. */
  onRecorded?: (clip: Blob | null, note: string) => void
  /** How far a recording's render has got, 0 to 1. */
  onRenderProgress?: (share: number) => void
  /** Fly it yourself (Phase 3a), or null. */
  fly?: FlySession | null
  /** Landed: the track flown, and the recording if one was asked for. */
  onLanded?: (track: PathPoint[], clip: Blob | null) => void
  /** The sea offshore, from the same inputs as the preview's (src/lib/cinema/useCinemaData.ts). */
  sea?: CinemaInputs | null
  /** Compare a photo (src/components/ComparePhoto.tsx): your own frame against this view. */
  onCompare?: () => void
  /**
   * Batch Flow, Section 1: the view crashed (a throw in its tree, or a frame
   * that threw): the caller closes it and goes back to where it came from,
   * with one line. Without it the view says why in place (Batch I).
   */
  onCrash?: (message: string, stack?: string) => void
}

export const CLAY_NOTE = 'Clay model from map data; real buildings may differ'

/*
 * NEVER A BLANK OR BLACK SCREEN (Batch I, Section 4). A throw anywhere in
 * the 3D view's React tree lands here: the actual message, Copy error and
 * Try again (a fresh build).
 */
export class Clay3DBoundary extends Component<{ children: ReactNode; onCrash?: (message: string, stack?: string) => void }, { message: string | null; tick: number }> {
  state = { message: null as string | null, tick: 0 }
  static getDerivedStateFromError(error: unknown) {
    return { message: error instanceof Error ? `${error.name}: ${error.message}` : String(error) }
  }
  componentDidCatch(error: unknown) {
    /* Batch 3D, Section 0.4: the stack goes with it, for Last errors' Copy all. */
    this.props.onCrash?.(error instanceof Error ? `${error.name}: ${error.message}` : String(error), error instanceof Error ? error.stack : undefined)
  }
  render() {
    /* Batch Flow, Section 1: with a way back, nothing here; the caller has closed the view. */
    if (this.state.message !== null && this.props.onCrash !== undefined) return null
    if (this.state.message !== null) return <ClayError message={this.state.message} onRetry={() => this.setState((s) => ({ message: null, tick: s.tick + 1 }))} />
    return <Fragment key={this.state.tick}>{this.props.children}</Fragment>
  }
}

/** What went wrong, in its own words, and the two things to do about it. */
export function ClayError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="clay__error" role="alert">
      <p className="clay__errtitle">The 3D view stopped</p>
      <p className="clay__errmsg num">{message}</p>
      <div className="btn-row">
        <button
          type="button"
          className="btn"
          onClick={() => {
            void navigator.clipboard?.writeText(`ScoutNGo 3D: ${message} · ${navigator.userAgent}`).then(() => setCopied(true)).catch(() => setCopied(false))
          }}
        >
          {copied ? 'Copied' : 'Copy error'}
        </button>
        <button type="button" className="btn btn--primary" onClick={onRetry}>
          Try again
        </button>
      </div>
    </div>
  )
}

export function Clay3D(props: Clay3DProps) {
  return (
    <Clay3DBoundary onCrash={props.onCrash}>
      <Clay3DView {...props} />
    </Clay3DBoundary>
  )
}

function Clay3DView({ venue, venueLabel, at, timeZone, sheetOpen = false, moonShown = false, pins, stand, onLeaveStand, onBack2D, flight = null, onFlightTime, onRecorded, onRenderProgress, fly = null, onLanded, sea = null, onCompare, onCrash }: Clay3DProps) {
  const host = useRef<HTMLDivElement>(null)
  const scene = useRef<ClayScene | null>(null)
  /* How many times the scene has been built: every build (a scan arriving rebuilds it) re-runs the effects that feed it. 0 is not built yet. */
  const [ready, setReady] = useState(0)
  /* The first useful frame is drawn (Batch SIMPLE-1, Section 4: the near square and its first ring, not every tile): until then the canvas is hidden and the 2D map shows through. */
  const [shown, setShown] = useState(false)
  /* Batch 3D, Section 1.3: the scene's first frame is drawn (Fly opens on it, src/lib/clayStatus.ts flyGate). */
  const [drawn, setDrawn] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  /*
   * Batch I: a frame that threw (the message); a build count to rebuild on
   * (Compare handing the renderer back). Batch SIMPLE-4, Section 0: or a
   * failure for memory (a lost context, a refused one, over the budget):
   * the scene let go, kept on this phone, never rebuilt on its own.
   */
  const [trouble, setTrouble] = useState<{ kind: 'memory'; why: Failed3DWhy } | { kind: 'error'; message: string } | null>(null)
  const [build, setBuild] = useState(0)
  /* The caller's way back, read when a frame throws (the build effect does not re-run for it). */
  const crashRef = useRef(onCrash)
  useEffect(() => {
    crashRef.current = onCrash
  })
  const [place, setPlace] = useState<PlaceState>(() => placeState())
  const [flat, setFlat] = useState(0)
  const [cloudQuality, setCloudQualityState] = useState<'high' | 'battery'>(() => {
    try {
      return localStorage.getItem('scoutngo.cloudQuality.v1') === 'battery' ? 'battery' : 'high'
    } catch {
      return 'high'
    }
  })
  /* Kept on this phone (Batch F): Sky fire's pictures follow it, and Battery draws none. */
  const setCloudQuality = (q: 'high' | 'battery') => {
    setCloudQualityState(q)
    try {
      localStorage.setItem('scoutngo.cloudQuality.v1', q)
    } catch {
      /* Not kept. */
    }
  }
  const [chase, setChase] = useState(false)
  /* The zoom belongs to one Stand here: a new one starts at its own focal length. */
  const [zoom, setZoom] = useState<{ tick: number; focal: number } | null>(null)
  const [width, setWidth] = useState(0)
  const status = useRef<GroundStatus>({ flatTiles: 0 })
  /* The 3D scan kept for this place, if any (src/lib/lidar/), read before the scene is built; a new one rebuilds it. */
  const [scanVersion, setScanVersion] = useState(0)
  /* Keyed by the place and the scan's version: anything else reads as still loading. */
  const scanKey = `${venue.lat},${venue.lon},${scanVersion}`
  const [scanLoaded, setScanLoaded] = useState<{ key: string; ctx: ScanContext | null } | null>(null)
  const scanCtx: ScanContext | null | 'loading' = scanLoaded !== null && scanLoaded.key === scanKey ? scanLoaded.ctx : 'loading'
  const [infoOpen, setInfoOpen] = useState(false)
  useEffect(() => {
    const on = () => setScanVersion((n) => n + 1)
    window.addEventListener(SCAN_EVENT, on)
    return () => window.removeEventListener(SCAN_EVENT, on)
  }, [])
  useEffect(() => {
    let live = true
    /* Batch LIVE, Section 5.2: the kept scan is waited on SCAN_WAIT_MS at most; then the scene is built without it. */
    const fallback = setTimeout(() => live && setScanLoaded((cur) => (cur !== null && cur.key === scanKey ? cur : { key: scanKey, ctx: null })), SCAN_WAIT_MS)
    void scanContextAt(venue.lat, venue.lon)
      .catch(() => null)
      .then((c) => {
        clearTimeout(fallback)
        if (live) setScanLoaded({ key: scanKey, ctx: c })
      })
    /* The place's buildings are fetched again so they carry the new heights (fetchBuildings applies the scan). */
    if (scanVersion > 0) void loadPlace(venue, { refresh: true })
    return () => {
      live = false
    }
  }, [scanKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const scanRasters = scanCtx === 'loading' || scanCtx === null ? null : scanCtx.rasters
  const scanYear = scanCtx === 'loading' || scanCtx === null ? null : scanCtx.scan.year
  const scanFlow = useScan(venue, place.buildings?.list ?? EMPTY)

  /*
   * Batch SIMPLE-4, Section 0: a failure for memory. The scene let go (its
   * canvas off the page, its GPU memory freed), the failure kept on this
   * phone so no reload or later tap opens 3D or Fly by itself, and the card.
   */
  const giveUpForMemory = (why: Failed3DWhy) => {
    writeFailed3D(fly !== null ? 'Fly' : '3D', why)
    scene.current?.destroy()
    scene.current = null
    setTrouble({ kind: 'memory', why })
  }

  /* Build the scene once, for this venue (and again when a scan arrives). */
  useEffect(() => {
    if (scanCtx === 'loading') return
    let cancelled = false
    let made: ClayScene | null = null
    import('../three/world/scene.ts')
      .then(({ createClayScene }) => {
        if (cancelled || host.current === null) return
        made = createClayScene(host.current, venue, timeZone, status.current, () => setFlat(status.current.flatTiles), scanRasters)
        scene.current = made
        /* The cloud quality kept on this phone (Batch F): a scene opened on Battery starts on Battery. */
        try {
          if (localStorage.getItem('scoutngo.cloudQuality.v1') === 'battery') made.setQuality('battery')
        } catch {
          /* Storage blocked: High. */
        }
        ;(window as unknown as { __clay?: ClayScene }).__clay = made
        /*
         * LOST: LET GO, NEVER REBUILT ON ITS OWN (Batch SIMPLE-4, Section 0).
         * iOS takes a context back when it is short of memory; every rebuild
         * (on restore, or after 3 s; twice since e45f4a4, without limit
         * before) asked for the same memory again, and on 29 Nov the phone
         * reloaded the app and Safari said "A problem repeatedly occurred".
         * Now the first loss lets the scene go, keeps the failure on this
         * phone, and says "3D needs more memory than this phone allows".
         */
        made.onTrouble({
          lost: () => {
            logTouch('3D: WebGL context lost, the view let go (not rebuilt)')
            recordError(fly !== null ? 'Fly' : '3D', 'WebGL context lost: the phone took back the graphics memory; not rebuilt, Back to 2D offered')
            giveUpForMemory('context-lost')
          },
          /* A context given back after the loss: nothing is built on it by itself. */
          restored: () => logTouch('3D: WebGL context restored; nothing rebuilt (Batch SIMPLE-4, Section 0)'),
          overBudget: (bytes, cap) => {
            recordError(fly !== null ? 'Fly' : '3D', `3D memory ${Math.round(bytes / 1e6)} MB by our own count, still over ${Math.round(cap / 1e6)} after shrinking: stopped, Back to 2D offered`)
            giveUpForMemory('over-budget')
          },
          /* Batch FIX, Section 0.2: Compare borrowed the app's one renderer; built again once it is handed back. */
          evicted: () => {
            logTouch('3D: the renderer was lent to another view; back when it is free')
            void import('../three/world/sharedRenderer.ts').then(({ whenFree }) => {
              const off = whenFree(() => {
                off()
                if (!cancelled) setBuild((n) => n + 1)
              })
            })
          },
          error: (message) => {
            logTouch(`3D: a frame threw: ${message}`)
            if (crashRef.current !== undefined) crashRef.current(message)
            else setTrouble({ kind: 'error', message })
          },
        })
        setTrouble(null)
        setReady((n) => n + 1)
        void made.whenShown().then(() => {
          if (!cancelled) setShown(true)
        })
        void made.whenDrawn().then(() => {
          if (!cancelled) setDrawn(true)
        })
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error)
        /* Batch 3D, Section 1.2: why 3D could not start, kept on the phone (a refused context is logged where it is refused). */
        if (!(error instanceof Error && error.name === 'GraphicsRefused')) recordError(fly !== null ? 'Fly' : '3D', `could not start: ${message}`)
        /* Batch SIMPLE-4, Section 0: no context, or over the budget before a thing was built: a failure for memory, kept. */
        if (error instanceof Error && (error.name === 'GraphicsRefused' || error.name === 'MemoryRefused')) giveUpForMemory(error.name === 'MemoryRefused' ? 'over-budget' : 'refused')
        else setFailed(message)
      })
    return () => {
      cancelled = true
      made?.destroy()
      scene.current = null
      /* Batch SIMPLE-4, Section 0: the checks' handle let go with the scene, so a closed view's arrays are not kept until the next open. */
      const w = window as unknown as { __clay?: ClayScene }
      if (made !== null && w.__clay === made) delete w.__clay
      setShown(false)
      setDrawn(false)
    }
    /* The coordinate, not the object: the same place must not rebuild the engine. */
  }, [venue.lat, venue.lon, timeZone, scanCtx === 'loading' ? 'loading' : (scanCtx?.scan.savedAt ?? 'none'), build]) // eslint-disable-line react-hooks/exhaustive-deps

  /* Debug touch: what is on the GPU, every 5 s while the 3D view is up. */
  const [debugTouch] = useTouchDebug()
  useEffect(() => {
    if (!debugTouch || ready === 0) return
    const t = setInterval(() => {
      const g = scene.current?.gpu()
      if (g !== undefined) logTouch(`3D gpu: textures ${g.textures}, geometries ${g.geometries}, draw calls ${g.calls}, pixel ratio ${g.scale.toFixed(1)}${g.lost ? ', CONTEXT LOST' : ''}`)
    }, 5000)
    return () => clearInterval(t)
  }, [debugTouch, ready])

  /*
   * THE BUILDINGS AND TREES, from the place App loads when the venue is set
   * (src/lib/place.ts): buildings from the map tiles, trees from Overpass
   * after them. The copy saved on the phone is drawn at once. Only the
   * buildings can put up the pill; trees that did not load are a word in the
   * legend.
   */
  useEffect(() => onPlace(setPlace), [])
  useEffect(() => {
    if (ready && place.buildings !== null) scene.current?.setBuildings(place.buildings.list)
  }, [ready, place.buildings])
  /* With a scan, the trees are its tall things outside the footprints (src/lib/lidar/canopy.ts); without, Overpass's mapped trees. */
  const scanTrees = useMemo(() => {
    if (scanRasters === null || place.buildings === null) return null
    return canopyPeaks(scanRasters, footprintMask(scanRasters, place.buildings.list.map((b) => b.ring)))
  }, [scanRasters, place.buildings])
  useEffect(() => {
    if (!ready) return
    if (scanTrees !== null) scene.current?.setTrees(scanTrees.map((t) => ({ at: { lat: t.lat, lon: t.lon }, height: t.height })))
    else if (place.trees?.status === 'drawn') scene.current?.setTrees(place.trees.trees)
  }, [ready, place.trees, scanTrees])

  /* The coarse tiles the overview stands on, saved once per venue so 3D opens with no signal (src/lib/offline3d.ts). */
  useEffect(() => {
    if (!ready) return
    const controller = new AbortController()
    void ensure3dOverview(venue, venueLabel, controller.signal)
    return () => controller.abort()
  }, [ready, venue, venueLabel])

  useEffect(() => {
    if (ready) scene.current?.setPins(pins)
  }, [ready, pins])

  /* The scene's light follows the time bar; the sky arcs are redrawn per day. */
  const day = localDate(at, timeZone)
  useEffect(() => {
    if (!ready) return
    const midnight = zonedTimeToUtc(day, '00:00', timeZone)
    if (midnight !== null) scene.current?.setSkyDay(midnight)
  }, [ready, day, timeZone])
  useEffect(() => {
    if (ready) scene.current?.setTime(at)
  }, [ready, at])

  /* The water offshore, at the tide's height for the bar's moment. */
  useEffect(() => {
    if (ready) scene.current?.setSea(sea)
  }, [ready, sea])

  /* Preflight: fly the move once the scene is up; a recorded clip goes back to the card. The preview says over itself what is illustrative in it. */
  const [previewing, setPreviewing] = useState<string | null>(null)
  useEffect(() => {
    if (!ready || !shown || flight === null) return
    const s = scene.current
    if (s === null) return
    void s.playPath(flight, (t) => onFlightTime?.(t), (share) => onRenderProgress?.(share), setPreviewing).then((clip) => {
      setPreviewing(null)
      if (!flight.record) return
      /* For the checks: the clip as made. */
      ;(window as unknown as { __clip?: Blob | null }).__clip = clip
      onRecorded?.(clip, clip === null ? 'This browser cannot record the 3D view.' : `Recorded ${Math.round(clip.size / 1e5) / 10} MB at a steady 30 fps, watermarked "${WATERMARK}".`)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, shown, flight?.tick])

  /* FLY IT YOURSELF: the ground at takeoff, the sticks, the loop, the ceiling glass, the recording. */
  const [flyGround, setFlyGround] = useState<{ tick: number; m: number } | null>(null)
  const [flyMode, setFlyMode] = useState<FlyMode>('normal')
  const sticks = useRef<Sticks>(NO_STICKS)
  const recording = useRef<{ stop: () => Promise<Blob | null> } | null>(null)
  useEffect(() => {
    if (!ready || fly === null) return
    let live = true
    void scene.current?.groundAt(fly.takeoff).then((m) => {
      if (live) setFlyGround({ tick: fly.tick, m: m ?? 0 })
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, fly?.tick])
  /*
   * Batch 3D, Section 1.3: Fly on its own minimal start, not on the whole 3D view's pictures; no graphics said at once.
   * Batch SIMPLE-1, Section 4: that start is the first useful frame (`shown`: the near square and its first ring), not a first frame of nothing.
   */
  const gate = flyGate({ failed, lost: trouble?.kind === 'memory', shown, groundRead: fly !== null && flyGround !== null && flyGround.tick === fly.tick })
  const flying = fly !== null && gate.kind === 'open'
  const groundM = flyGround?.m ?? 0
  const surfaceAbsAt = (p: LatLon) => {
    if (fly === null) return null
    const v = fly.surfaceAt(p)
    return v === null ? null : fly.surfaceRelative ? groundM + v : v
  }
  const { hud, track } = useFly(flying, {
    takeoff: fly?.takeoff ?? venue,
    groundM,
    /* No height cap in practice (Batch I, Section 5): it warns instead (src/core/flightWarnings.ts). */
    env: { mode: flyMode, ceilingM: Number.POSITIVE_INFINITY, wind: fly?.wind ?? null, surfaceAbsAt },
    view: (p, alt, yaw, gimbal) => scene.current?.droneView(p, alt, yaw, gimbal, fly?.focal ?? 24),
    hiddenAt: (p, ft) => fly?.hiddenAt(p, ft) ?? false,
    sticks,
    mode: flyMode,
  })
  /* Each frame, from where the drone is: above 400 ft, inside Class B/C/D; the ladder's marks. */
  const [shapes, setShapes] = useState<AirspaceShape[]>([])
  useEffect(() => {
    if (!flying) return
    let live = true
    void airspaceShapes()
      .then((s) => {
        if (live) setShapes(s)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [flying])
  const flightCell = hud === null ? null : facilityCellAt(hud.at.lat, hud.at.lon)
  const altFt = hud === null ? 0 : hud.state.alt / 0.3048
  const warning = hud === null ? null : warningLine({ altFt, cell: flightCell, shapes: airspaceAt(shapes, hud.at) })
  const ladder = hud === null ? null : { altFt, marks: ladderMarks(flightCell) }
  /* The 400 ft sheet shows as the drone nears it. */
  const nearCeiling = hud !== null && altFt > PART_107_FT - 30
  /* While flying the app's chrome steps aside: the dock, the sheet, the time bar (app.css :root.is-flying). */
  useEffect(() => {
    /*
     * Put away while flying. Under a sheet they stay, and any hour pill that
     * would land on the sheet, the chips or another pill is dropped (Batch D,
     * src/three/world/arcs.ts): Batch E put them all away under a sheet, which
     * also hid the moon's arc from the Moon page that asks for it.
     */
    if (ready) scene.current?.setSkyShown(!flying)
  }, [ready, flying])
  useEffect(() => {
    if (ready) scene.current?.setMoonShown(moonShown)
  }, [ready, moonShown])
  useEffect(() => {
    if (!flying) return
    document.documentElement.classList.add('is-flying')
    return () => document.documentElement.classList.remove('is-flying')
  }, [flying])
  /* The look: Animated below ANIMATED_BELOW_FT unless the pilot chose one (src/lib/fly/hudUnits.ts). */
  const [chosenLook, setChosenLook] = useState<Look | null>(null)
  useEffect(() => {
    if (!flying) setChosenLook(null)
  }, [flying])
  const low = hud !== null && hud.state.alt / 0.3048 < ANIMATED_BELOW_FT
  /* Batch LIVE, Section 6.4: Real is the default while there is signal; Animated by itself below ANIMATED_BELOW_FT only offline. */
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(navigator.onLine)
    window.addEventListener('online', on)
    window.addEventListener('offline', on)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', on)
    }
  }, [])
  const flyLook: Look = chosenLook ?? (low && !online ? 'animated' : 'real')
  useEffect(() => {
    if (!ready) return
    scene.current?.setFlyLook(flying ? flyLook : null, flying ? sea : null)
  }, [ready, flying, flyLook, sea])
  useEffect(() => {
    if (!ready) return
    scene.current?.setCeiling(flying && fly !== null ? fly.takeoff : null, groundM + PART_107_FT * 0.3048, nearCeiling ? 0.18 : 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, flying, nearCeiling])
  /* Batch Flow, Section 1: you, at the home point, while flying. */
  useEffect(() => {
    if (!ready) return
    scene.current?.setPilot(flying && fly !== null ? pilotSpot(fly.takeoff, START.yaw) : null, groundM)
    return () => scene.current?.setPilot(null, 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, flying, groundM])
  useEffect(() => {
    if (!flying || fly === null || !fly.record) return
    recording.current = scene.current?.startRecording() ?? null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flying])
  const bars =
    hud === null || fly === null
      ? null
      : obstacleBars(hud.state, {
          mode: flyMode,
          ceilingM: Number.POSITIVE_INFINITY,
          wind: fly.wind,
          surfaceAt: (x, y) => {
            const abs = surfaceAbsAt(destinationPoint(destinationPoint(fly.takeoff, 90, x), 0, y))
            return abs === null ? null : abs - groundM
          },
        })

  /* The canvas's width, for the frame box. */
  useEffect(() => {
    const el = host.current
    if (el === null) return
    const observer = new ResizeObserver(() => setWidth(el.clientWidth))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  /* Stand here, or back to the overview. */
  const lensFocal =
    stand === null ? null : zoomWithin(zoom !== null && zoom.tick === stand.tick ? zoom.focal : stand.focal, stand.lensMin, stand.lensMax)
  useEffect(() => {
    if (!ready) return
    if (stand === null) {
      scene.current?.orbit()
      return
    }
    const pose = observerPose({ standAt: stand.at, aimAt: stand.aimAt, droneFeet: stand.droneFeet })
    const lens = frameBox(stand.focal, SENSORS[stand.sensor], 60, 100)
    void scene.current?.observe({
      at: stand.at,
      heightAboveGround: pose.heightAboveGround,
      heading: stand.bearing ?? pose.heading,
      pitch: pose.pitch,
      viewHorizontal: viewWidthDegrees(lens.lensHorizontal),
    })
  }, [ready, stand])

  const pill = clayStatus(failed, shown, place)
  /* Batch LIVE, Section 5.2: never a blank map: not shown in CLAY_LOAD_MS, say so and offer the 2D map. */
  const [late, setLate] = useState(false)
  useEffect(() => {
    setLate(false)
    if (shown) return
    const t = setTimeout(() => {
      setLate(true)
      recordError('3D', `not shown in ${CLAY_LOAD_MS / 1000} s`)
    }, CLAY_LOAD_MS)
    return () => clearTimeout(t)
  }, [shown, venue.lat, venue.lon, build])
  /* Batch CORE, Section 2.2: Fly opens within FLY_LOAD_MS, or says it did not; Keep waiting lets it go on. SIMPLE-8, 1.6: 8 s on Android (src/core/threeDGuard.ts flyLoadMs). */
  const flyWaitMs = flyLoadMs(flyPlatformHere())
  const [flyLate, setFlyLate] = useState<'no' | 'late' | 'waiting'>('no')
  /* What was so when the timer ran out, not when it was set. */
  const flyFacts = useRef({ made: ready > 0, drawn, shown, ground: flyGround !== null })
  flyFacts.current = { made: ready > 0, drawn, shown, ground: flyGround !== null }
  useEffect(() => {
    setFlyLate('no')
    if (fly === null || flying) return
    const t = setTimeout(() => {
      setFlyLate('late')
      const f = flyFacts.current
      recordError('Fly', `not open in ${flyWaitMs / 1000} s (scene ${f.made ? 'made' : 'not made yet'}, first frame ${f.drawn ? 'drawn' : 'not drawn yet'}, first useful frame ${f.shown ? 'shown' : 'not shown yet'}, take-off ground ${f.ground ? 'read' : 'not read'})`)
    }, flyWaitMs)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fly?.tick, flying])
  const unknown = place.buildings?.list.filter((b) => b.height.metres === null).length ?? 0

  const box =
    stand === null || lensFocal === null || width === 0
      ? null
      : frameBox(lensFocal, SENSORS[stand.sensor], viewWidthDegrees(frameBox(stand.focal, SENSORS[stand.sensor], 60, 100).lensHorizontal), width)

  return (
    <div className={`${shown || flying ? 'clay clay--shown' : 'clay clay--waiting'}${flying ? ' clay--flying' : ''}`}>
      <div ref={host} className="clay__canvas" />
      {(late || !online) && !shown && !flying && failed === null && trouble?.kind !== 'memory' ? (
        <div className="clay__error" role="alert" data-clay-late>
          {/* Batch CORE, Section 7A.2: with no signal, said at once, not after the 10 s wait. */}
          <p className="clay__errtitle">{online ? <>3D didn&rsquo;t load</> : '3D needs a signal'}</p>
          {online ? null : <p className="clay__errmsg">The ground and buildings come from the map services. The 2D map, the sun and the shadows work offline.</p>}
          {onBack2D === undefined ? null : (
            <button type="button" className="btn btn--primary btn--small" onClick={onBack2D}>
              Back to 2D
            </button>
          )}
        </div>
      ) : null}
      {trouble?.kind === 'memory' ? null : fly !== null && gate.kind === 'no-graphics' ? (
        <ScreenFailCard title={"Fly didn't open"} message={`${FLY_NO_GRAPHICS}. ${gate.why}`} onBack={() => onLanded?.([], null)} />
      ) : (flyLate === 'late' || (!online && fly !== null && !flying)) && fly !== null && !flying ? (
        <ScreenFailCard title={online ? "Fly didn't load" : 'Fly needs a signal'} message={online ? `Not open in ${flyWaitMs / 1000} s.` : 'The world to fly in comes from the map services.'} onWait={() => setFlyLate('waiting')} onBack={() => onLanded?.([], null)} />
      ) : null}
      {trouble === null ? null : trouble.kind === 'memory' ? (
        /* Batch SIMPLE-4, Section 0: 3D and Fly alike; nothing here rebuilds, and the planner will not reopen it until Try again. */
        <div className="clay__error" role="alert" data-clay-memory>
          <p className="clay__errtitle">{MEMORY_TITLE}</p>
          <p className="clay__errmsg">{failedWords({ where: fly !== null ? 'Fly' : '3D', why: trouble.why })} The 2D map, the sun and the shadows still work.</p>
          {onBack2D === undefined ? null : (
            <button type="button" className="btn btn--primary btn--small" onClick={onBack2D}>
              {BACK_TO_2D}
            </button>
          )}
        </div>
      ) : (
        <ClayError message={trouble.message} onRetry={() => setBuild((n) => n + 1)} />
      )}
      {box === null ? null : (
        <div className="clay__frame" style={{ width: `${box.width}px`, height: `${box.height}px` }} aria-hidden="true" />
      )}
      {/*
        * ONE THING AT THE FOOT, NEVER A STACK. On 27 Oct three messages stood
        * one over another here. Now the most important status is the one
        * pill (claySatus below); with nothing to report, the one legend line.
        */}
      {!infoOpen ? null : (
        <div className="clay__info" role="dialog" aria-label="About this 3D model">
          <p className="clay__infoline">{CLAY_NOTE}. Lighter blocks have no known height and cast no shadow.</p>
          {place.buildings?.savedAt == null ? null : <p className="clay__infoline">Buildings saved on this phone {place.buildings.savedAt.slice(0, 10)}.</p>}
          {/* Which pictures the ground wears, and when they were flown (src/data/imagerySources.ts). */}
          <p className="clay__infoline">{imageryLine(venue)}</p>
          {onCompare === undefined ? null : (
            <button type="button" className="clay__link" onClick={onCompare}>
              Compare a photo of yours with this view
            </button>
          )}
          <ScanPanel flow={scanFlow} keptYear={scanYear} />
          {/* The trees and the flat ground, off the one-line status (Batch E). */}
          <p className="clay__infoline">
            {scanTrees !== null
              ? `${scanTrees.length} trees from the scan.`
              : place.trees?.status === 'drawn'
                ? `${place.trees.trees.length} mapped trees.`
                : place.trees?.status === 'sparse'
                  ? `${place.trees.count} trees mapped, too few to draw.`
                  : place.trees?.status === 'unavailable'
                    ? "The trees didn't load."
                    : ''}
            {flat > 0 ? ' Some distant ground is drawn flat.' : ''}
            {(scene.current?.woods() ?? 0) > 0 ? ` Trees in woods illustrative: drawn where the map says woodland, at a nominal height, not where real ones stand.` : ''}
          </p>
          {/* The clouds (Batch D): where they are is illustrative; how they are drawn is the phone's choice. */}
          {sea?.cover == null ? null : (
            <div className="clay__infoline clay__clouds">
              <span>Clouds illustrative: the forecast's cover at its heights, not where the real ones are.</span>
              <span className="seg" role="group" aria-label="Cloud quality">
                {(['high', 'battery'] as const).map((q) => (
                  <button
                    key={q}
                    type="button"
                    className={`seg__btn${cloudQuality === q ? ' seg__btn--on' : ''}`}
                    aria-pressed={cloudQuality === q}
                    onClick={() => {
                      setCloudQuality(q)
                      scene.current?.setQuality(q)
                    }}
                  >
                    {q === 'high' ? 'High' : 'Battery'}
                  </button>
                ))}
              </span>
            </div>
          )}
          {/* The data's credits, here rather than the engine's link over the map (Batch E). */}
          <p className="clay__credits">Data: {(scene.current?.credits() ?? []).join(' · ') || 'Esri, USGS and AWS Terrarium, OpenStreetMap contributors via OpenFreeMap'}</p>
        </div>
      )}
      <div className="clay__legend">
        {pill !== null ? (
          <ClayPill status={pill} reason={place.reason} onRetry={() => void loadPlace(venue, { retry: true })} />
        ) : previewing !== null ? (
          /* While a move plays: what the preview is, and what in it is illustrative. */
          <p className="clay__line clay__line--one" role="status">
            {previewing}
          </p>
        ) : (
          /*
            * ONE LINE (1st St jetty, 27 Oct: two boxes stacked again):
            * "127 buildings · 21 height unknown · trees didn't load". The
            * clay disclaimer, the scan and its download are behind the i.
            */
          <div className="clay__row">
            {/*
              * ONE SHORT LINE (Batch E, 1 Nov: "282 buildings · 95 height
              * unknown · trees di…" was cut off). The buildings and how many
              * have no height; the trees and the flat ground are in the i.
              * Batch J, Section 8: a count is a debugging aid, not a picture:
              * shown only with Debug touch on (Settings › Debug).
              */}
            {sheetOpen || !debugTouch ? null : (
              <p className="clay__line clay__line--one">
                {place.buildings === null ? '' : `${place.buildings.list.length} ${place.buildings.list.length === 1 ? 'building' : 'buildings'}`}
                {unknown > 0 ? ` · ${unknown} no height` : ''}
              </p>
            )}
            <button type="button" className="clay__i" aria-expanded={infoOpen} aria-label="About this 3D model and its scan" onClick={() => setInfoOpen(!infoOpen)}>
              i
            </button>
          </div>
        )}
      </div>
      {!flying || fly === null ? null : createPortal(
        <FlyControls
          onSticks={(part) => {
            sticks.current = { ...sticks.current, ...part }
          }}
          mode={flyMode}
          onMode={setFlyMode}
          hud={hud}
          ceilingFt={fly.ceilingFt}
          warning={warning}
          ladder={ladder}
          flightMinutes={fly.flightMinutes}
          wind={fly.wind}
          exposure={fly.exposure}
          bars={bars}
          units={flyUnits(fly.units, fly.windUnit)}
          look={flyLook}
          lookAuto={chosenLook === null}
          credits={scene.current?.credits() ?? []}
          onLook={setChosenLook}
          chase={chase}
          onChase={(on) => {
            setChase(on)
            scene.current?.setChase(on)
          }}
          onExit={() => {
            const rec = recording.current
            recording.current = null
            void (rec === null ? Promise.resolve(null) : rec.stop()).then((clip) => onLanded?.([...track.current], clip))
          }}
        />,
        /* On the page itself, over every bit of the app's chrome: the sticks are what a thumb must land on. */
        document.body,
      )}
      {stand === null || lensFocal === null ? null : (
        <div className="clay__stand">
          <p className="clay__standname">
            Standing at {stand.label}
            {stand.droneFeet === null ? ', eye height 1.6 m' : `, ${stand.droneFeet} ft up`}
          </p>
          {stand.lensMin < stand.lensMax ? (
            <label className="clay__zoom">
              <span className="num">{Math.round(lensFocal)}mm</span>
              <input
                type="range"
                min={stand.lensMin}
                max={stand.lensMax}
                step={1}
                value={lensFocal}
                onChange={(e) => setZoom({ tick: stand.tick, focal: Number(e.target.value) })}
                aria-label="Zoom between the lens's two ends"
              />
            </label>
          ) : (
            <p className="clay__line num">{Math.round(lensFocal)}mm, fixed</p>
          )}
          <button type="button" className="btn btn--small" onClick={onLeaveStand}>
            Back to the overview
          </button>
        </div>
      )}
    </div>
  )
}


/*
 * THE ONE STATUS, MOST IMPORTANT FIRST: 3D could not start, the map data
 * did not load (with Retry), the view still loading, the map data still
 * loading. The buildings come from the map tiles; the trees, from Overpass,
 * never put it up. Only the Retry takes a touch; the rest lets the map have it.
 */
export function ClayPill({ status, reason, onRetry }: { status: ClayStatus; reason: string | null; onRetry: () => void }) {
  if (status.kind === 'broken') return <p className="clay__pill">3D could not start: {status.why}</p>
  if (status.kind === 'view-loading') return <p className="clay__pill">Loading the 3D view…</p>
  if (status.kind === 'map-loading') return <p className="clay__pill">Loading map data…</p>
  return (
    <p className="clay__pill" title={reason ?? undefined}>
      Map data didn't load ·{' '}
      <button type="button" className="clay__pillbtn" onClick={onRetry}>
        Retry
      </button>
    </p>
  )
}

/*
 * THE 3D SCAN, OPT-IN, PER PLACE: what it would cost and how old it is, said
 * before anything is asked of anyone; the download as it goes; and once kept,
 * the label every use carries. High detail is four times the size and best
 * on Wi-Fi; Safari does not say whether the phone is on Wi-Fi, so the button
 * says it rather than checking.
 */
function ScanPanel({ flow, keptYear }: { flow: ReturnType<typeof useScan>; keptYear: number | null }) {
  const { state } = flow
  const mb = (bytes: number) => Math.max(1, Math.round(bytes / 1e6))
  const year = (y: number | null) => (y === null ? 'year not named' : `scanned ${y}`)
  if (state.status === 'kept') {
    return (
      <>
        <p className="clay__infoline">{scanLabel(state.scan.year ?? keptYear)}</p>
        <p className="clay__infoline num">
          {mb(state.scan.bytes)} MB on this phone, {state.scan.density.toFixed(1)} points per m².{' '}
          <button type="button" className="clay__link" onClick={() => void flow.forget(state.scan.id)}>
            Remove the scan
          </button>
        </p>
      </>
    )
  }
  if (state.status === 'checking') return <p className="clay__infoline">Looking for a 3D scan of this place…</p>
  if (state.status === 'fetching-overture') return <p className="clay__infoline">Asking Overture Maps for heights…</p>
  if (state.status === 'none') {
    return (
      <>
        <p className="clay__infoline">No public lidar scan covers this place. Heights are from the map.</p>
        {state.overture === null ? (
          <button type="button" className="clay__link" onClick={() => void flow.fillFromOverture()}>
            Fill in missing heights from Overture Maps (Esri Community Maps heights; a few hundred KB)
          </button>
        ) : (
          <p className="clay__infoline num">{state.overture} heights filled in from Overture Maps (Esri Community Maps).</p>
        )}
      </>
    )
  }
  if (state.status === 'downloading') {
    const p = state.progress
    return <p className="clay__infoline num">Downloading the scan{p === null ? '…' : `: ${p.done} of ${p.total} parts, ${mb(p.bytes)} MB`}</p>
  }
  const offer = state.offer
  return (
    <>
      {state.status === 'failed' ? <p className="clay__infoline">The scan didn't download: {state.reason}</p> : null}
      <button type="button" className="btn btn--small" onClick={() => void flow.download(offer)}>
        Download 3D scan for this place (≈ {mb(offer.bytes)} MB, {year(offer.year)})
      </button>
      {state.status === 'offered' && state.high !== null ? (
        <button type="button" className="clay__link" onClick={() => void flow.download(state.high as NonNullable<typeof state.high>)}>
          High detail, ≈ {mb(state.high.bytes)} MB, best on Wi-Fi
        </button>
      ) : null}
      <p className="clay__infoline">From USGS 3DEP public lidar, straight to this phone. Nothing is downloaded until you tap.</p>
    </>
  )
}
