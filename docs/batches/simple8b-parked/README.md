# SIMPLE-8b · parked pieces (10 Dec day run, hard stop 17:04)

Each is written in full; none is on main. Apply with `git apply --3way --index` in the order below, then run the whole
suite, tsc, lint and the audits named before gating. Each `.msg.txt` is the commit message drafted for it.
The run lost about two hours to a usage limit (12:10–14:10), so these four never got a gate.

## surf-words-1.4.patch · 1.4 surf words ("Poor · too small, but glassy", size header = body word, pick rule, bar colours)
Base: the tree after the surf 1.12 commit (agent tree 0d240363). Whole suite passed with the 1.12 piece (6612 tests).
Dry run 11/12 clean; "tap in" failed on the new pick rule, and audit-tapin-surf.mjs was updated to the rule
afterwards, not re-run. Audits before landing: tap in, surface, one surface, briefing, home fit, pages, one number.

## plan-backup-1.5.patch · 1.5 saved plans kept safe (persist, back up / restore .json, link limit, calendar, nudge)
Base: 3836e06. Whole suite passed with 1.3 on top (6603); 12 audits 0 problems (planner, call sheet, briefing,
reachability, safari tab, standalone, style, overflow, taps, privacy, pages, one number). No valid contact sheet of
the Saved drawer or the nudge (the shot script's flows timed out). "Plans" = saved spots.

## shoot-home-1.3.patch · 1.3 Shoot home ("Plan a shoot" button, Your plans, "Golden 4:05p" on Sky, Tide tile)
Base: the tree after plan-backup-1.5. home fit had 3 problems at 390x664 (the golden line pushed the Sky picture out);
fixed afterwards by hiding the line under 700 px height, NOT re-run. Re-run home fit, briefing, wind, reachability.

## planner-reskin-1.2.patch · 1.2 planner reskin, engine frozen
Base: 3836e06. Golden tests (tests/plannerGolden.test.ts, in the patch: Brew River at 13:00, sun/shadow at 3 spots x 3
times, golden/blue edges, 85 mm FOV, drone wind limits) byte-identical before and after (planner-golden-before.txt).
51 frozen engine paths: empty diff. 17 of 18 audits clean; **buildings fails**: the dark ground lowers contrast so
the audit's control can't tell a slab from a photo. Jwilly to pick: a lighter planner ground, no dark ground at
building zoom, or rework the audit's control. Also: the new test's node:fs import was replaced (tsc), not re-run;
gestures and surface did not run.
