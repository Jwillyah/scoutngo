import { installErrorLog } from './lib/errorLog.ts'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// maplibre-gl's stylesheet must load BEFORE ours. It styles .maplibregl-map and
// .maplibregl-ctrl-* with single class selectors, the same specificity we use to
// theme them, so whichever sheet lands last wins. Importing it from MapView.tsx
// put it last and silently beat every override in app.css.
import 'maplibre-gl/dist/maplibre-gl.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/app.css'
/* Batch Map, Section 0: Archivo, self-hosted (nothing asked of a font host), and the one style over everything above. */
import '@fontsource-variable/archivo/wght.css'
import './styles/one-style.css'
import App from './App.tsx'
/* Batch Flow, Section 2: look D over everything, after every component's own sheet. */
import './styles/look-d.css'
import { watchHosts } from './lib/privacy.ts'
import { setForecastEdge } from './lib/weatherStore.ts'
import { takeHomeBoot } from './lib/homeBoot.ts'
import { watchNet } from './lib/netLog.ts'
import { cleanUpOldDefaultKit } from './lib/kitCleanup.ts'
import { loadAirportNames } from './lib/airportNames.ts'

/*
 * Batch 3D, Section 1.1: /?probe=webgl is the WebGL probe, a plain page with
 * no app shell. Its module is imported only here, so the app does not carry
 * it; nothing below runs for it (no worker, no app).
 */
const probe = new URLSearchParams(location.search).get('probe') === 'webgl'
if (probe) void import('./lib/webglProbePage.ts').then(({ startWebglProbe }) => startWebglProbe(document.getElementById('root')!))
else startApp()

function startApp() {
  /* Batch N E1: what each request did, in memory, for the home's hidden debug line. */
  watchNet()

  /* Open-Meteo through this app's forecast cache (api/forecast.ts, Batch M): on a phone network many phones share one address. */
  setForecastEdge('/api/forecast')

  /* Batch SIMPLE-6, H7.3: the home's forecast and sea, asked by index.html's first lines from /api/home before this code came down (src/lib/homeBoot.ts). */
  takeHomeBoot()

  /* The privacy page's live check: which hosts this session asks, in memory only (src/lib/privacy.ts). */
  watchHosts()

  /*
   * THE PAGE DOES NOT PINCH-ZOOM UNDER THE MAP. iOS Safari ignores
   * user-scalable=no in the viewport tag, and a pinch that the page also takes
   * is a page that scales round the map while the map scales too (29 Oct, the
   * snapping). Its own `gesturestart` is the one hook it honours. MapLibre's
   * pinch reads touch events, which this leaves alone. Chrome has no such event,
   * so this is the one part of the pinch fix the emulation cannot exercise.
   */
  /*
   * ALL THREE, NOT ONE (29 Oct, still snapping on a real iPhone). Only
   * gesturestart was stopped; Safari also scales the page from gesturechange
   * and settles it on gestureend. Each is stopped, on the document, not passive.
   */
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(type, (event) => event.preventDefault(), { passive: false })
  }

  /* Batch CORE, Section 2: the last 20 errors kept on this phone (src/lib/errorLog.ts). */
  installErrorLog()

  /* Batch SIMPLE-6 (k1): the old default kit, still stored on phones from before G1, wiped once, before App reads it. */
  cleanUpOldDefaultKit()

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )

  /* SIMPLE-8, 3.4 leftovers: the airports' names (src/core/stationNames.ts) for station reports kept from an earlier visit; the loaders ask for them too. */
  window.addEventListener('load', () => void loadAirportNames())

  /*
   * THE APP SHELL, FOR A COLD LAUNCH WITH NO SIGNAL. Production builds only: the
   * dev server has no sw.js and no hashed assets to keep. What the worker does,
   * and why it cannot pin an old build, is in src/sw/shellRoutes.ts; the proof
   * that a new deploy is still adopted is scripts/audit-sw-update.mjs.
   */
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        /* No worker means no offline cold launch, and everything else works as before. */
      })
    })
  }
}
