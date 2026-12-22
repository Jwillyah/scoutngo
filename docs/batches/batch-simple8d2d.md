# Batch SIMPLE-8d-2d · gate cleanup + parked patches (22 Dec)

Continues 8d-2c (main at ed8684d). Max 2 agents, one gate at a time, hard stop at 2 h, wait if load is over 6.

## Rules
Same as 8d-1. The model proposes, code computes; one selector per number; hide, don't delete.

## 1 · Gate load first
Evidence: measurements/2026-12-22-gate-load.md. Peak load 22.8 on 12 cores with nothing else running. The CPU goes to:
- Chrome's GPU process, about 240%;
- WebKit, 79%;
- Spotlight, 79%;
- ReportCrash, 38%, because WebKit faults on close.

Gates took 25–30 min; 4–9 min of that were timing-audit reruns.

Fixes:
- Run the browser audits with the GPU off (software rendering) and fewer parallel workers.
- Find and fix the WebKit fault on close so ReportCrash stops firing.
- Exclude the repo's test output folders from Spotlight indexing. If that needs a password, don't run it: give me the exact command in the report.
- Run the timing audits last, alone, as one pass that takes the median of 3 runs.
- Report gate time and peak load, before vs after.

## 2 · Re-gate the parked patches with the new gate
- **5.1 + 5.2 (Weather page).** It was refused at 15:10: tap paint failed twice, and the Weather tile's page took 233 ms against a 230 ms ceiling. If it's still over 230 with the timing audits running alone, find the slow part. Don't raise the ceiling.
- **5.3 (world-zoom clouds).** Done, never gated.
- **6.3 (freshness line).** Type-check the draft first, then gate it.

## 3 · 5.4 radar seams
Diagnose only. Report the cause, don't fix.

## 4 · Parked
Section 4 of 8d-2c (TV tower cams, Settings, day sheet, calendar) stays parked. It moves to the polish batch.

## Report (under 12 lines)
Gate before/after, what landed, what's still parked, the 5.4 cause.
