# Full moon headline: moonrise at Virginia Beach against the USNO, 23 December 2026

**Date:** 2026-12-22
**Script:** `scripts/measure-moonrise-usno.mjs`
**Place:** 36.85, -75.98, sea level, America/New_York (EST, UTC-5)
**Day:** 2026-12-23, asked at local noon
**suncalc:** 2.0.2, through `src/core/fullMoonHeadline.ts` (rise: `moonTimesOnLocalDay`; sunset: `getTimes` at local noon)
**Reference:** US Naval Observatory, API from file, one request at 2026-12-22T17:34:58Z, User-Agent "ScoutNGo (+https://github.com/Jwillyah/scoutngo)": https://aa.usno.navy.mil/api/rstt/oneday?date=2026-12-23&coords=36.85,-75.98&tz=-5
**Tolerance:** 5 min

| | ours | USNO | ours − USNO |
|---|---|---|---|
| moonrise | 4:22 PM (4:22:00 PM) | 16:22 | 0.0 min |
| sunset | 4:52 PM (4:52:12 PM) | 16:52 | 0.2 min |
| rise before sunset | 30 min | 30 min | 0 min |
| lit at rise | 99.8% | 100% (the day) | |
| full moon | | 20:28 | |

Bearing at the rise: 55.0° NE.

The line: "Full moon rises 4:22 PM NE, 30 min before sunset."

Within 5 min on both.
