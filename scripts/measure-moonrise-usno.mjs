/*
 * THE FULL MOON HEADLINE'S RISE AGAINST THE US NAVAL OBSERVATORY
 * (Batch SIMPLE-8d-2c, 6.2).
 *
 * Usage:  node scripts/measure-moonrise-usno.mjs [usno.json]
 * Writes: measurements/<today>-moonrise-usno.md
 * Exits:  0 when src/core/fullMoonHeadline.ts's rise and sunset for
 *         23 Dec 2026 at Virginia Beach are each within 5 min of the USNO's;
 *         1 when they are not; 2 when the headline did not fire.
 *
 * THE REFERENCE. One request, made by hand on 22 Dec 2026 at 17:34:58 UTC
 * with the house User-Agent and nothing else:
 *   https://aa.usno.navy.mil/api/rstt/oneday?date=2026-12-23&coords=36.85,-75.98&tz=-5
 * It answered (API 4.0.1) moonrise 16:22, sunset 16:52, Full Moon 20:28,
 * 100% lit, EST. Those are kept below so this script never reaches a live
 * host; pass the saved JSON to read it from the file instead.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fullMoonHeadline } from '../src/core/fullMoonHeadline.ts'
import { formatClock, zonedTimeToUtc } from '../src/core/timezone.ts'

const VB = { lat: 36.85, lon: -75.98 }
const TZ = 'America/New_York'
const DATE = '2026-12-23'
const TOLERANCE_MIN = 5
const ASKED = '2026-12-22T17:34:58Z'
const URL = `https://aa.usno.navy.mil/api/rstt/oneday?date=${DATE}&coords=${VB.lat},${VB.lon}&tz=-5`

let usno = { rise: '16:22', set: '16:52', full: '20:28', lit: '100%', api: '4.0.1' }
if (process.argv[2] !== undefined) {
  const d = JSON.parse(readFileSync(process.argv[2], 'utf8')).properties.data
  usno = {
    rise: d.moondata.find((x) => x.phen === 'Rise').time,
    set: d.sundata.find((x) => x.phen === 'Set').time,
    full: d.closestphase.time,
    lit: d.fracillum,
    api: 'from file',
  }
}

/* Noon on the day: the headline's own day, before the rise. */
const noon = zonedTimeToUtc(DATE, '12:00', TZ)
const h = fullMoonHeadline(noon, VB.lat, VB.lon, TZ)
if (h === null) {
  console.error('the headline did not fire on', DATE)
  process.exit(2)
}
const usnoRise = zonedTimeToUtc(DATE, usno.rise, TZ)
const usnoSet = zonedTimeToUtc(DATE, usno.set, TZ)
const riseOff = (h.rise.getTime() - usnoRise.getTime()) / 60_000
const setOff = (h.sunset.getTime() - usnoSet.getTime()) / 60_000
const usnoLead = Math.round((usnoSet.getTime() - usnoRise.getTime()) / 60_000)
const ok = Math.abs(riseOff) <= TOLERANCE_MIN && Math.abs(setOff) <= TOLERANCE_MIN
const clock = (d) => formatClock(d, TZ, 12)
const exact = (d) => new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(d)

const lines = [
  '# Full moon headline: moonrise at Virginia Beach against the USNO, 23 December 2026',
  '',
  `**Date:** ${new Date().toLocaleDateString('en-CA')}`,
  '**Script:** `scripts/measure-moonrise-usno.mjs`',
  `**Place:** ${VB.lat}, ${VB.lon}, sea level, ${TZ} (EST, UTC-5)`,
  `**Day:** ${DATE}, asked at local noon`,
  '**suncalc:** 2.0.2, through `src/core/fullMoonHeadline.ts` (rise: `moonTimesOnLocalDay`; sunset: `getTimes` at local noon)',
  `**Reference:** US Naval Observatory, API ${usno.api}, one request at ${ASKED}, User-Agent "ScoutNGo (+https://github.com/Jwillyah/scoutngo)": ${URL}`,
  `**Tolerance:** ${TOLERANCE_MIN} min`,
  '',
  '| | ours | USNO | ours − USNO |',
  '|---|---|---|---|',
  `| moonrise | ${clock(h.rise)} (${exact(h.rise)}) | ${usno.rise} | ${riseOff.toFixed(1)} min |`,
  `| sunset | ${clock(h.sunset)} (${exact(h.sunset)}) | ${usno.set} | ${setOff.toFixed(1)} min |`,
  `| rise before sunset | ${h.leadMinutes} min | ${usnoLead} min | ${h.leadMinutes - usnoLead} min |`,
  `| lit at rise | ${(h.lit * 100).toFixed(1)}% | ${usno.lit} (the day) | |`,
  `| full moon | | ${usno.full} | |`,
  '',
  `Bearing at the rise: ${h.azimuth.toFixed(1)}° ${h.compass}.`,
  '',
  `The line: "${h.text}"`,
  '',
  ok ? `Within ${TOLERANCE_MIN} min on both.` : `OUT OF TOLERANCE.`,
  '',
]
const out = `measurements/${new Date().toLocaleDateString('en-CA')}-moonrise-usno.md`
writeFileSync(out, lines.join('\n'))
console.log(lines.join('\n'))
console.log('wrote', out)
process.exit(ok ? 0 : 1)
