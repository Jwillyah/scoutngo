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

## 21:15 — strip in; the stack; S1.4 left

- **Commits.** 0e4a1cb (strip) passed the full gate in 20 min; home fit read 35 full strips. Pushed with the docs and the FAA bake: origin = 0e4a1cb.
- **The stack.** The agents' patches are stacked in one dry tree on 0e4a1cb, in order: wind bar → S0 → S1 FAA/plan → S2 wind → S2 lines → S1 freshness. tsc is clean and all 5023 unit tests pass. One word was fixed inside S1 ("did not load" → "didn't load", tests/words.test.ts). Each piece is committed from its own snapshot of that stack, so no piece carries a later one's edits.
- **S1.4 (Find a spot X, Back lag): no fix.** No cause could be proved without a phone or a WebKit keyboard repro, and a guessed fix breaks "prove the diagnosis". The candidates are in simple4-causes.md, and the launch checklist has the phone check.
- **S0's measured figures are from a fake canvas, not an iPhone.** Playwright's WebKit has no memory cap, so the batch's "20 opens with an iPhone-sized memory cap" can't be run as written. Two things stand in for it:
  - `3d five`, extended to fail when memory climbs across opens;
  - a new `3d guard` audit, which simulates the out-of-memory reload by restoring the marker iOS would leave.
- **Before gating S0/S1/S2, one browser dry run on the whole stack** covers the audits the agents wrote or changed and never ran: 3d guard, 3d five, 3d context, menu, planner, airspace, wind, map layers, clean map, home fit, briefing, one number, weather. One ~15 min run catches what would otherwise cost a 20-min gate strike per piece.

## 22:45 — S0 strike 1; S4 goes first

- **S0's gate (21:55–22:32) refused: 8 of 53 audits failed, under load 30–39.** The agents' worktree test runs and ReportCrash overlapped the gate.
  - Re-run alone on the same built tree: sky fire, overflow, briefing, clean map, best sky and planner passed (0 problems), so those were load. Gesture is a known flake.
  - **one surface failed again alone**, so it's real: the Drone page's "Plan the flight" opens the shoot card instead of the Preflight card. It passed on 4f6f864, so S0 caused it. That's S0's first strike; the S0 agent is finding the cause.
  - From now on no agent runs tests while a gate runs.
- **S4 (words) goes next.** It's built on 4f6f864 alone. The stack's later pieces are rebased onto it once it lands, since their full-file overlays would otherwise undo it.
- **Pieces from here, to fit the time:**
  1. S0
  2. S1 FAA/plan
  3. S1 freshness
  4. S2 wind + lines (one commit)
  5. S2 radar + basemap (one commit)
  6. S3 moon, moment, 400 ft and sky (one commit)
  7. S5 sky, cams, labels, week (one commit), if there's time
