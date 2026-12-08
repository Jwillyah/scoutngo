# SIMPLE-8 · the parked SIMPLE-7 pieces, landed · decisions and causes (8 Dec)

Landed on main, in order: 598abd5 W1 (+ the motion fix) · 61dcea9 gate: a timing
audit's second run alone, at the end · 7f2dbc1 S2.3 Surf page · 5790ba7 S2.10 Sky
page (+ E4) · e82b57e E2, D3, D2 · f586bc1 H7 speed. The patches in
docs/batches/simple7-parked/ are now on main (kept as the record).

## W1's gesture strikes: the cause
- Hypothesis 1, the sky canvas animating under the plan map: disproved. On the
  plan screen neither W1 nor main has a sky canvas; frames in 5 s 313 vs 312, no
  long tasks.
- Measured: the Just-weather home on W1 animated with nobody looking, 122 ms of
  main-thread time per 5 s against 59 ms on main (separate servers; a first run
  where both builds were served by the same stale server was thrown away).
- Hypothesis 2, that load alone fails gesture: not reproduced. Gesture alone
  with five animated W1 homes open beside it: 0 problems. The whole browser set
  on the unfixed W1 build, quiet machine: all passed, gesture included.
- So the strikes were load: agents' work beside the gates on 7 Dec, plus every
  open W1 page animating in the audits' browsers. Fixed both ways: the sky
  animates only while seen (hidden, off-screen or covered: paused; Reduce
  Motion, low power, audits: a still frame; src/core/skyGlass.ts
  skyMotionState, tests/skyGlassMotion.test.ts), and the gate's second look at a
  timing audit now runs alone after the rest (scripts/gate/run-audits.mjs,
  tests/gateRetryAlone.test.ts). The first runs before that change were started
  beside up to five running audits (quiet mode only stopped new ones).
- Outside load seen during the 09:14 gate: a Firefox tab near 97% CPU and
  ReportCrash near 81% (the user's machine; not touched).

## Strikes and fixes
- 08:48 W1 push refused: tests/gateServerAbort EADDRINUSE on 5190, the speed
  agent's measuring server. Agents' servers moved to 5300-5399; it went up with
  the next push.
- Surf page strike 1 (real): the taps audit read the old page's answer; it now
  reads .sglass__size too. Gate 2: gesture failed both runs under the outside
  load above, passed alone on the same build (217 s, 0 problems): not counted.
- Sky page strike 1 (real): the map's status line no longer reached the week's
  rare light (Now hid its Rare light row unless something fired now). The row
  now shows when something fires now or the week holds one ahead
  (src/core/skyNow.ts rareRowShown); hidden only when there is nothing.
- Pages and speed: passed first time (pages' gesture on its second, alone run).

## H7 speed (measurements/2026-12-08-home-speed.md)
- Cold first number 3868 -> 3602 ms, warm 728 -> 708 ms, boot chunk 316.6 ->
  273.5 KB gzip (slow 4G, CPU 4x, median of 3). The 2500 ms target is NOT met;
  the gate's ratchet is 3960 ms. Left: react-dom, App.tsx itself, TileHome's
  closure, the 60 KB boot CSS, the station and zone chunks asked before the
  first number.
- tz-lookup: until the table arrives, venueTimeZone is ZONE_NOT_KNOWN and
  clocks print a dash (about a second on a cold open), never the phone's zone
  as the venue's.

## Contact sheet (docs/batches/simple8-sheets/simple8-final-390x844.png, f586bc1, fixtures)
- Weather (Just weather home): the 7 days start at Today.
- Home Surf tile: bars in the quality colour (Poor-fair yellow).
- Tide: one page, its map button top right.
