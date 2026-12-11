# SIMPLE-8b · parked pieces (10 Dec day run, hard stop 17:04)

Each is written in full; none is on main. Apply with `git apply --3way --index` in the order below, then run the whole
suite, tsc, lint and the audits named before gating. Each `.msg.txt` is the commit message drafted for it.
The run lost about two hours to a usage limit (12:10–14:10), so these four never got a gate.

## shoot-home-1.3.patch · 1.3 Shoot home ("Plan a shoot" button, Your plans, "Golden 4:05p" on Sky, Tide tile)
Base: the tree after plan-backup-1.5. home fit had 3 problems at 390x664 (the golden line pushed the Sky picture out);
fixed afterwards by hiding the line under 700 px height, NOT re-run. Re-run home fit, briefing, wind, reachability.
