/*
 * THE BACKFILL, 11-22 DEC (LEDGER-0, 3). Never frozen, so every row is
 * backfilled: true and scored apart from the frozen calls. Only the record's
 * sky spot, Lynnhaven, at sunset: the truth logs and the replays have no row
 * at the other five spots' own coordinates, and Lynnhaven's view (WSW) does
 * not face a sunrise (src/core/record/spots.ts facesSun), so the 22 Dec
 * sunrise is not a Lynnhaven event.
 *
 * THE CALL is the replay from the archived forecasts (Open-Meteo's
 * Historical Forecast API, the runs as issued) through the code of the day,
 * as the measurement files' tables give it: for 21 and 22 Dec the "before"
 * column, the code that was live that evening, which matched the call the
 * truth logs saw on screen ("Flat 1" on the 21st, "A little" 2 on the 22nd).
 * For 11-14 Dec the replay of 19 Dec, the oldest kept; what the phones showed
 * on those evenings was not kept. Today's code replays the same days in
 * tests/skyReplay.test.ts.
 *
 * THE TRUTH is the by-eye grade from the truth logs and batch notes, with the
 * source "by eye" and nothing else about who saw it or how.
 *
 * THE HOLD (Addendum A): like any by-eye grade, a row goes public only when
 * its date is 7 or more days old (src/core/record/queue.ts ripeOn). It
 * lives in scripts/, not src/: the rows name their source files, and src/
 * holds no file path in a string (tests/noPathsInUserText.test.ts). The 21
 * and 22 Dec rows publish themselves on 28 and 29 Dec.
 */
import { ripeOn } from '../../src/core/record/queue.ts'
import type { BackfillRow } from '../../src/core/record/scores.ts'

const M19 = 'measurements/2026-12-19-sky-replay.md (Lynnhaven column)'
const M21 = 'measurements/2026-12-22-sky-replay-21-22.md (before, a798c1f)'
const M22 = 'measurements/2026-12-22-sky-replay-22-sunset.md (before, 6ed3e63)'

const row = (date: string, call: [number, number], truth: [number, number], evidence: BackfillRow['evidence'], callFrom: string, truthFrom: string): BackfillRow => ({
  date,
  spot: 'lynnhaven',
  event: 'sunset',
  what: 'sky',
  backfilled: true,
  call: { lo: call[0], hi: call[1] },
  truth: { lo: truth[0], hi: truth[1] },
  evidence,
  callFrom,
  truthFrom,
})

/* No satellite frame, no gap read and no line stations were kept for any replay: missing data, said where it is the only rule left. */
export const BACKFILL_ROWS: readonly BackfillRow[] = [
  /* Fire, 4+. Called Maybe 3 with 1 of 5 models lighting it; a Go needs the gap seen open, and nothing that could see it was kept. */
  row('2026-12-11', [3, 3], [4, 5], { floor: false, capped: false, anyModelCloud: true, agree: 1, of: 5, missing: true }, M19, 'docs/batches/batch-simple8d2c.md (11 Dec, 4+)'),
  /* 3. Called 1, "no clouds to catch the light": the high cloud on Lynnhaven's line was 0-7% over its first 50 km in every model but ECMWF. */
  row('2026-12-12', [1, 1], [3, 3], { floor: false, capped: false, anyModelCloud: true, agree: null, of: null, missing: true }, M19, 'docs/batches/batch-simple8d2c.md (12 Dec, 3)'),
  /* Overcast, 1-2. Called Maybe 3, 1 of 5 models. */
  row('2026-12-13', [3, 3], [1, 2], { floor: false, capped: false, anyModelCloud: true, agree: 1, of: 5, missing: true }, M19, 'docs/batches/batch-simple8d2c.md (13 Dec, 1-2)'),
  /* Rain, 1. Called Skip 1, a lid of cloud. */
  row('2026-12-14', [1, 1], [1, 1], { floor: false, capped: false, anyModelCloud: true, agree: null, of: null, missing: true }, M19, 'measurements/2026-12-19-sky-replay.md (14 Dec, 1)'),
  /* 2-2.5, pastel on thin high streaks. Called Flat 1; no model had any cloud on the line. */
  row('2026-12-21', [1, 1], [2, 2.5], { floor: false, capped: false, anyModelCloud: false, agree: 0, of: 5, missing: true }, M21, 'docs/design/truth-2026-12-21.md (21 Dec sunset, 2-2.5)'),
  /* 1, completely clear. Called "A little" 2: the sky floor's clear line ("a pastel glow") over ICON's low band, which the airport's CLR answered. */
  row('2026-12-22', [2, 2], [1, 1], { floor: true, capped: false, anyModelCloud: true, agree: null, of: null, missing: true }, M22, 'docs/batches/batch-simple8d2e.md (22 Dec sunset, 1)'),
]

/** The rows public on `today`: 7 or more days old. */
export const backfillPublic = (today: string): BackfillRow[] => BACKFILL_ROWS.filter((r) => ripeOn(r.date, today))
