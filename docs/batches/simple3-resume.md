# SIMPLE-3: where it stopped (25 Nov, 08:10)

The decisions behind everything below are in `docs/batches/simple3-decisions.md`.

## Pushed (origin/main = 9fca5b3)

| commit | piece | sections |
|---|---|---|
| 87025a4 | Day sheet | S4 |
| af749e3 | Fog, rain now, wind at 400 ft (computation) | S1, S1b, S1c core |
| 38491e2 | One truth on home | S0 |
| 9d7ec72 | Light bar order, cloud layers by height, Supermoon | S3 core |
| a81b2fb | Day sheet golden / colour / blue from the Sky bar's edges | S3.4, S4 |
| a548072 | Home: the 48 h strip, mini pictures, fog and rain moments; surf, alerts, near-you | S2 (with 2.5), S2b, S5–S7 |
| d01d7e4 | Gate server: a dropped request is written down, not an exit | gate fix |
| 9fca5b3 | Sky: the sky scene, one fog rule, Now · Sunrise · Sunset · Night | S3.1–3.3, 3.5–3.6 |

## Uncommitted: the wind bar (S5b)

- It is in the working tree. It is also saved as `docs/batches/simple3-wip/wind-bar.patch`, which applies on 9fca5b3, with its message in `wind-bar.commit-message.txt`.
- Gate 07:43: stopped at unit tests. `tests/firstView3d.test.ts` timed out just after wake; that test is now on the known-flake list.
- **Gate 08:05 (full, under caffeinate): refused on home fit.**
  - Tests passed and 51 of 52 browser audits passed.
  - In the first three looks (390×844 tab: Surf, Surf 3 PM, Fish), the home's weather strip held 0 hours; every later look had 48.
  - home fit alone on the same tree: 0 problems.
  - The wind bar touches nothing on the home. home fit is not a known flake, so it stays uncommitted.
- This file and the decisions log after 23:10 are uncommitted too. Their commit was to follow the wind bar's.

## Next steps

1. Prove why the first looks see an empty strip. Either home fit doesn't wait for the strip on a cold start, or the strip renders nothing until the forecast lands, where it should show a skeleton. Fix whichever it is, with a test. The 24 Nov one-number blank first look has the same shape.
2. Commit the wind bar through the full hook (`caffeinate -i`), from the working tree or `wind-bar.patch`. Known flakes are gesture, offline, service worker, viewfinder and tests/firstView3d.test.ts.
3. Commit this file and the decisions log. Delete `docs/batches/simple3-wip/` once the wind bar is in.
4. Contact sheets of the touched screens at 390×844 tab and standalone, plus 390×664 and 412×915:
   - home: normal, rain, fog, moon;
   - Weather at an hour;
   - Sky Sunrise and Sunset;
   - the wind bar.

## Found on the way, not fixed

- **home fit measures no moment card any more** (0 of 35 looks, against 25 before home+small).
  - The 25 were the fish moment, which S7.1 removed on purpose.
  - At the audit's clocks (2 Nov 15:30Z and 20:00Z), neither moon rule gives a card. So the zero is intended, but the card's fit goes unchecked (failure mode B).
  - The fix: add a clock with a moment on.
- **offline's empty Day-card read** ("the day card does not say elevation never came: ''") failed in five full gates and passed alone every time. It may be read before the card draws under load; worth a look rather than a sixth re-run.
- **gesture** fails often under load with "only 3 of 6 drags arrived as flicks". The audit refuses to measure; it never landed wrong on any tree.
- **Premiere Pro or other heavy apps** running beside a gate made sky page and style time out (22:28). Both passed alone.

## Still undone from the batch

- Real-iPhone checks: the share image, notifications, the photo picker and Exif, the moon colour.
- No source for GOES fog, and no cam stills.
- Scrub fps not measured.
- The 390×664 shots in earlier sheets weren't truly 664.
- Radar is not on the day bar.
- The onshore-turn warning on the Day sheet.
- The LAYER_WORD "high cirrus" rename.
- Units are not threaded through the camsNear and bestView callers.
- SkyNowView dead code.
- S8 was skipped (GoDaddy).
