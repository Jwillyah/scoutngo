# SIMPLE-8 · parked pieces (9 Dec evening run, hard stop 00:04)

Each is written in full; none is on main. Apply with `git apply --3way --index`, then run the whole suite,
tsc, lint and the audits named below before gating. Each `.msg.txt` is the commit message drafted for it.

## weather-tile-rain-4.8-4.9.patch · home Weather tile and rain banner (4.8, 4.9)
Base: 3d04e00. One home fit failure left: at the largest text (iPhone tab, Surf, both clocks) the Drone
tile's height label sits 2 px into its bars — it stayed at exactly 2 px while the Weather tile shrank, so
start in the Drone picture, not the Weather tile. The last CSS change (big temperature 2.25rem) has not
had the unit suite. The audit-briefing change (sky word alone; "H 53° · L 45°" under the number) is in
the patch. Everything else ran clean (whole suite 6445; 10 audits 0 problems).

## wind-page-4.12.patch · one Wind page (4.12)
Base: 0ef38ce. No browser audit has run on it (no dry run got past lint, fixed afterwards: the data hook
moved to src/lib/useWindPage.ts). Whole suite passed before that move; after it tsc clean and the five
wind test files passed. Audits changed: wind, safari tab, one number. Before landing: whole suite, then
wind, one number, map layers, pages, taps, tap in, home fit, briefing, reachability, standalone, safari
tab, style, overflow, swipe back, clean map, planner, weather map, gesture; contact sheet
($S/shot-windpage.mjs was ready).

## our-record-code-4.2b.patch + our-record-workflow-4.2b.patch · Our record's builder and nightly workflow
Base: the tree a646ba6c (= 4.2 as landed in 1f1b6ae for these files); the workflow patch is on top of
the code patch (tree b39b6bcc). Jwilly decided (9 Dec, in his own message): a separate workflow whose
only write permission is public/record/, model-skill stays read-only, the page under Menu › About, off
until the first nightly run has data. The workflow patch also edits CLAUDE.md's Pushing section
("one exception, two workflows").
The builder (scripts/record/build-record.ts, src/core/ourRecordBuild.ts) scores "now" (day-ahead run at
VB Pier and Sandbridge vs KNTU/KORF) and tide (CBBT 8638863 predicted vs observed). Never run live.
Not run: tests/workflowPermissions.test.ts (extended), the whole suite, any dry run.
