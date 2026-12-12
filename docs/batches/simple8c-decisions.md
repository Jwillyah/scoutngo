# SIMPLE-8c · decisions after the run (11 Dec evening)

Jwilly's answers to the run's questions (docs/batches/batch-simple8c.md).

1. **Off chip:** keep Off in the map's chip row; remove More › Off. Done:
   the layer bar's row is Wind · Radar · Clouds · Off as well, and ⋯ has no
   "Layers off" (`MORE_MENU_OFF`, src/config/flags.ts, off).
2. **Satellite rain estimate:** stays hidden.
3. **Town first everywhere, hotels included:** "Dewey Beach · Atlantic View
   Hotel", "Coronado · Hotel del Coronado" (src/core/curatedNames.ts).
4. **20% rain rule** on the 7-day rows and the storm outlook too: kept.
5. **Surf:** no LBI beach factor. Groundswell starts at 12 s (as built).
   "Big swell possible" only 4+ days out (`WATCH_FROM_DAYS`,
   src/core/swellWatch.ts).
6. **Traffic cams:** a contact sheet of the 14 cams for Jwilly to tick. No
   lens heading exists for any of them (VDOT's `direction` is the lanes, not
   the lens; docs/cams.md, Batch M); the stills were taken after dark and the
   James River Bridge five said "stream not available". Re-shoot in daylight.
7. **Safari line and Debug log:** as they are.
8. **Drone tile at the largest text:** one tile per row, full width.

## For the next batch

### Long-period under-call (formula fix)

Tue 15 Dec, Long Beach Island: our week said 6–8 ft, Surfline 8–12 ft. The
SIMPLE-8c surf run checked it (Open-Meteo Marine run of 11 Dec 10:46, LBI
39.66, −74.10, facing 115°): Hs 7.8 ft, Tp 9.7 s, driving swell 2.32 m at
8.4 s from 153°. Our face 5.8 ft (period share 0.86, direction ~0.88, factor
1); Komar's breaker height for the same sea 10.0 ft.

What is wrong in the formula, to fix next batch:
- `periodShare` is flat at 1.0 from 11 s up (11, 12, 14, 16 s all 1.0) while
  Komar's ratio grows 1.45 → 1.62 from 12 to 16 s. Long-period groundswell
  gets no credit for its period.
- The flatness was deliberate (BEACH_CAP, 10 Nov, Virginia Beach: Komar
  over-called a 12 s swell), so the fix must hold the VB case: a period
  weight that grows past 12 s, checked against both the 10 Nov VB day and
  Tue 15 Dec at LBI.
- Decided: no beach factor for LBI. The fix is the formula, not the beach.
- Log Tue's actual surf (Jwilly may shoot it) as the check.
