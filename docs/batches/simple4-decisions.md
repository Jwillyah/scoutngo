# SIMPLE-4 decisions

The batch is docs/batches/batch-simple4.md. Causes are in docs/batches/simple4-causes.md.

## 30 Nov, 20:35 — setup

- Started 20:35; hard stop 04:35 (1 Dec).
- Machine load was already ~20 before anything of ours ran: Creative Cloud (~100% CPU for 40 days), ReportCrash (~85%), syspolicyd (~75%). These aren't ours to kill. Gates will be slower, and the timing flakes more likely.
- The docs commit (batch file, SIMPLE-3 resume and decisions) went in with the audit hook skipped, at the user's request. `git pull --rebase --autostash` put it on top of three nightly model-skill commits (f1dbe0d).
- **Its push was refused by the pre-push tests**: `src/core/chartCycle.test.ts › reports the shipped extract as current today`. The FAA UAS facility map extract (effective 10/1/2026) ran out of its 56-day cycle on 26 Nov. That's what the test is for, so it isn't a flake.
  - Fix: `node scripts/bake-faa.mjs` re-cut both layers (effective 11/26/2026). It gets its own gated commit, and the docs commit pushes with it.
- Known flakes, re-run alone: gesture, offline, service worker, viewfinder, tests/firstView3d.test.ts. Anything else is fixed or reverted; two strikes reverts a piece.
- Work split:
  - The deep diagnosis runs as four agents in their own worktrees (no browsers, no commits): S0 3D memory; S1.1/1.2/1.6 freshness; S1.3–1.5 FAA, Find a spot, Plan a shoot; S2.1/2.4/2.5 wind layer and map lines.
  - I own the gate. Gates run one at a time, since a gate kills every other gate server.

## 21:05 — the strip, the FAA bake, one gate for both

- The strip's cause is proved (simple4-causes.md). The probe's "1.4 s" fills were the WebKit evaluate round-trip, not the app, so that number isn't used anywhere.
- **The FAA re-bake and the strip fix share one gate, as two commits.** The bake is data only, cut by the repo's own script. It goes onto main with `--no-verify`, and the strip commit's full hook then gates the tree that holds both. That saves one ~25 min gate. If the gate refuses on the strip, the bake gets a gate of its own before anything is pushed.
