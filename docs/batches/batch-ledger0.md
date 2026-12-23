# Batch LEDGER-0 · start the public record now (23 Dec)

Why now: if the ledger starts at launch, the record page launches empty. If it starts this week, we launch with 2–3 weeks of graded calls, misses included. This batch is only the data. The page comes later from the approved mockup (design canvas, "OUR RECORD" section).

Follow claude/our-record-engine.md (docs/design/our-record-engine.md in the repo). Launch scope only. The model proposes, code computes: every grade is code, never a model.

## Rules (don't re-open)
- **Public record spots only, never user pins:**
  - 1st St Jetty;
  - Sandbridge;
  - Lynnhaven (sky);
  - Kitty Hawk;
  - Outer Banks Pier;
  - LBI.
- **The workflow writes only to public/record/.**
  - A check step fails the run if the commit touches anything else.
  - The token has contents:write and nothing more (no secrets, no other scopes).
- **No user data, ever.** Phone ratings stay on the phone. A tester export is a later, opt-in feature.
- Everything in public/record/ is CC BY 4.0. Add a LICENSE note in that folder.
- No em dashes in any text.

## 1 · Freeze the calls
- Add a scheduled GitHub Action (.github/workflows/record.yml) that runs the app's real forecast code for the 6 spots. It runs headless in Node; reuse the same functions the app uses, never a copy.
- Freeze at three lead times: 72 h, 24 h and 6 h before each event, on a cron that covers them.
- **What gets frozen:**
  - sunrise and sunset sky calls (score, range like "1, could be 2", the color window, facing);
  - surf (size range, rating, period, direction at the 1st St, Sandbridge, Kitty Hawk, OBX Pier and LBI spots);
  - wind (speed, gust, direction class), air temperature and rain chance at the event times;
  - tide (next high and low, times and heights);
  - moonrise (time, direction, % lit, cloud toward the moon).
- One JSON file per spot per event: public/record/calls/YYYY-MM-DD/<spot>-<event>.json. Each holds every lead time it has so far, plus the commit SHA and the model run times used.
- Never overwrite a frozen lead. A later run only adds the next lead. A test fails if an existing lead changes.

## 2 · Automatic truth
A nightly job fetches what really happened into public/record/truth/YYYY-MM-DD/:
- **Wind, temperature, rain:** the nearest ASOS/METAR station (the same station picker the app uses), the hourly obs at the event times.
- **Tide:** NOAA CO-OPS observed water level for the spot's own station.
- **Surf:** NDBC/CDIP buoy readings, run through the app's own buoy-to-beach transform. Labelled "buoy-derived", not "observed at the beach".
- **Moon:** rise time and direction are exact math, so they're not graded. Visibility is graded from cloud at the moon's bearing (satellite or station) once that exists. Until then, leave it pending.
- **Sky:** manual for now (section 3).

## 3 · Manual grades (sky, and surf at the beach)
- Add public/record/grades/manual.json: date, spot, event, grade (1–5 for sky; size range in ft for surf), a note, and source "by eye" (one value only, never a name or how it was seen).
- Add a tiny script, npm run grade -- 2026-12-23 lynnhaven sunset 1 "clear, clean gradient", that appends a line to a local, gitignored queue (see Addendum A). Never straight into public/record/.
- **Backfill from the truth logs** (docs/design/truth-*.md) for 11–22 Dec.
  - These were never frozen, so mark them backfilled: true, with the call as replayed from the archived forecasts.
  - Show them separately, never mixed into the frozen scores.

## 4 · Grade in code
A nightly script writes public/record/scores.json and public/record/scores.csv.
- **Grading:**
  - Sky: within ±1, and the "worth going" hit rate (call ≥3 vs truth ≥3). A range call counts as a hit if the truth falls inside the range.
  - Surf: mean error in ft, share within one size step, bias, and skill vs the raw model at the beach cell.
  - Wind: mean error in kt, direction class right or wrong.
  - Temperature: share within 3°F.
  - Rain: Brier score.
  - Tide: time error in minutes, height error.
- Per category: the 30-day hit %, sample size, and bias. Split by lead time (6 / 24 / 72 h).
- Each miss gets a cause tag chosen by rules: handoff cell, overcast cap, sky floor, models disagreed, timing, inland station, missing data, data miss (no model had it).
- Unit tests for every grade function with fixtures (including the 21 and 22 Dec rows).

## 5 · Proof
- Run the workflow by hand once (workflow_dispatch) and commit today's first frozen calls.
- Show the JSON for Lynnhaven sunset 23 Dec, and the backfilled 22 Dec sunset row graded as a miss.
- Confirm the path check fails a run that touches a file outside public/record/.

## Report (under 10 lines)
Workflow schedule, files written today, the backfill count, the path check result, anything parked.

ADDENDUM A · PRIVACY OF THE TESTER (23 Dec, overrides anything above)
The record must never work as a log of where one person was and when.
- `npm run grade` writes to docs/private/grade-queue.json (gitignored). Nothing goes public at grade time.
- `npm run grade:publish` (run weekly, by hand) moves queue entries that are 7+ days old into public/record/grades/manual.json, in one commit, entries sorted by date, not by when they were graded. Newer entries stay in the queue. Commit message: "record: weekly grades", nothing else.
- Public human grades carry: date, spot, event, grade, an optional short note, source "by eye". No name, no photo, no EXIF, no clock time finer than the event, no "on site vs cam" field.
- No photos in public/record/ at all. Page wording is "All sky calls", never "and photos".
- Machine truth (wind, temp, rain, tide, buoy surf) and the frozen calls still publish nightly from the workflow; they say nothing about any person.
- Grep check in the test suite: fails if public/record/ or any commit message in it contains any word from docs/private/denylist.txt (gitignored; the user fills it in, skip the check if it's missing), an email, GPS coordinates finer than 2 decimals, or a time-of-grading field.
- Tests: a grade made today is absent from public/record/ after grade:publish; a grade 8 days old is present; the queue file is gitignored.
