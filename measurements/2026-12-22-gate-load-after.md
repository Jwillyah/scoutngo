# Gate load, after the SIMPLE-8d-2d section 1 changes, 22 Dec 2026

Before: measurements/2026-12-22-gate-load.md (the sky gate, 12:40 to 13:11:
browser audits 29m17s, load peak 22.81, mean 10.86). Machine: 12 cores
(8 performance, 4 efficiency), 16 GB, macOS 15.7.7. Everything here was run
from the worktree at b243d13 plus this patch, on a shared machine, inside the
batch's lock.

## ReportCrash: the load is not the gate's

The before file put ReportCrash's 38% on WebKit faulting on close. It is not.

- The ReportCrash daemon (pid 72228, running since 19 Dec 20:13) had used
  900 min of CPU by 15:45 on 22 Dec.
- With no WebKit of ours open, it used 16.1 s of CPU in 30 s (15:58).
- In the unified log, its "Formulating fatal report for corpse" lines from
  15:30 to 15:50 ran 52 to 58 a minute, every minute, gate or no gate; 55 in
  the minute to 15:58. Every one of them is `chrome_crashpad_handler`.
- Those handlers are WD Discovery's (the Western Digital app, an Electron app
  running since 21 Oct): sampled at 0.1 s for 10 s against the pids
  ReportCrash reported, 3 matched WD Discovery's crashpad handler, 0 matched
  the gate's Chrome for Testing (the other 2 had no command line yet).
  /Library/Logs/DiagnosticReports holds 28 chrome_crashpad_handler reports,
  responsible process "WD Discovery", EXC_BREAKPOINT in CrashpadHandlerMain.
- WebKit, per close mode, 3 launches each (gatediag/wkclose.mjs in the
  scratchpad): browser.close with a context and page open, context.close then
  browser.close, page.close first, about:blank first, process.exit with
  WebKit still open, a bare launch and close, a context and no page. No mode
  logged a `didReceiveInvalidMessage` from the WebKit network process
  (log show, 15:46 to 15:49), and ReportCrash's CPU over each mode (4.7 to
  6.7 s per 3 launches, about 12 s) was its rate with no WebKit at all.
- The 50 ExcUserFault_com.apple.WebKit.Networking reports are all from
  19 Dec 11:xx (25) and 20 Dec 20:xx to 21:xx (25); none since. The guard
  fault is real (NetworkConnectionToWebProcess::didReceiveInvalidMessage, a
  simulated crash, is_simulated 1) but it was those two evenings, not every
  close.

## Spotlight: what it holds

- `mdutil -s`: indexing on for / and /System/Volumes/Data.
- `mdfind -onlyin $TMPDIR` (/var/folders/bd/…/T): 107,940 items, 58,644 of
  them under `tmp.*` folders (browser-gate.sh's `mktemp -d` when run by hand:
  the audits' logs, screenshots and both Chrome profiles), 6,622 under
  WebKit's Playwright cache, and 409 for each `scoutngo-sw-*` folder.
- `mdfind -onlyin` the repo, the scratchpad worktrees (/private/tmp) and
  /private/tmp: 0 items each.
- A folder in $TMPDIR with a `.metadata_never_index` file was indexed all the
  same (a probe file found by mdfind -onlyin $TMPDIR), and so was a
  `.noindex` folder and a folder inside one, so neither marker keeps
  $TMPDIR out on this macOS. A probe file in /private/tmp was not found.

## Browser audits, after: a subset, not the whole gate

There was no time for a whole gate (about 25 min) inside the batch's lock
before 16:35, so this is a subset, and its load is not comparable to the
whole gate's.

Run 1, 16:07:03 to 16:14:33: `dry.sh gate "sky fire" "clean map" "label
collision" "3d network" projection "service worker"` (tsc, lint, build,
then scripts/gate/browser-gate.sh with those audits; SCOUTNGO_GATE_JOBS
unset, so 4; SCOUTNGO_TIMING_RUNS unset, so 3). Load before: 9.42 (the
lock's previous holder had just finished). Sampler: the scratchpad's
sampler.sh, every 30 s, 15 samples from 16:07:03 to 16:14:03.

| | |
|---|---|
| browser audits | 7m09s |
| the pool, 4 at a time | clean map 49 s, 3d network 56 s, label collision 59 s, sky fire 67 s |
| the timing pass, alone | projection 70 s and 69 s (pass, pass); service worker 112 s and 112 s (pass, pass) |
| load | peak 12.08, mean 7.95 |

Mean CPU per sample among the top 8:

| process | mean CPU % |
|---|---|
| Chrome GPU process (SwiftShader) | 189.2 |
| ReportCrash | 28.4 |
| WebKit WebContent | 24.0 |
| WD Discovery | 8.8 |
| WebKit Networking | 4.8 |

spotlightknowledged was in no sample's top 8.

The Chrome flags did not change: both gate Chromes already run
`--use-angle=swiftshader --enable-unsafe-swiftshader`, so the "GPU process"
is software WebGL already. No `--disable-gpu` or `--num-raster-threads`
comparison was run.

## What was and was not run (added in SIMPLE-8d-2e, 1)

- Run 1 above ran the timing pass as the parked patch had it, every timing
  audit median of 3 (SCOUTNGO_TIMING_RUNS unset, then 3). That is now the
  nightly mode (SCOUTNGO_GATE_NIGHTLY=1, docs/gate.md); a normal gate now
  runs each timing audit once, and again only after a failure.
- Not run here: a normal gate's timing pass (one run each), the nightly mode
  over all ten timing audits, and a whole gate. This file holds no time or
  load for any of them.
