/*
 * TIDES-1 3, THE CHECK (offline, no network): EOT20's turns, summed on the
 * phone's own code (src/core/tidePredict.ts) at the node the phone would pick
 * (src/core/eot20Tile.ts), against NOAA's published highs and lows for 14
 * days (tests/fixtures/tides/, scripts/tides/fetch-noaa-validation.mjs).
 * Writes the table to measurements/ and each station's result to
 * src/data/eot20Checks.ts, which the tide selector reads (a failed station's
 * area keeps NOAA only). tests/eot20Validation.test.ts recomputes it.
 *
 *   node scripts/tides/validate-eot20.ts tests/fixtures/tides/noaa-validation-20261225-20270107.json
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { PASS_METRES, PASS_MINUTES, PASS_SHARE } from '../../src/core/tideValidate.ts'
import { validateAgainstNoaa, type NoaaFixture } from '../../src/core/eot20Check.ts'
import { tideHeight } from '../../src/core/tidePredict.ts'

const fixturePath = process.argv[2] ?? 'tests/fixtures/tides/noaa-validation-20261225-20270107.json'
const out = process.argv[3] ?? 'measurements/2026-12-tides-eot20.md'
const fixture = JSON.parse(readFileSync(fixturePath, 'utf8')) as NoaaFixture
const readTile = (name: string) => {
  const b = readFileSync(`public/tides/eot20/${name}.bin`)
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
}
const rows = validateAgainstNoaa(fixture, readTile)
/* The bias (Bias m): NOAA's own seasonal constituents (SA, SSA) over the same window, the sea level a gauge sees in this season and an altimetry tide atlas mostly does not. */
const seasonal = (id: string): number | null => {
  const s = (fixture as NoaaFixture & { stations: { id: string; harcon?: { name: string; amp: number; phaseGmt: number }[] }[] }).stations.find((x) => x.id === id)
  const long = (s?.harcon ?? []).filter((c) => /^(SA|SSA)$/i.test(c.name)).map((c) => ({ name: c.name, amp: c.amp, phase: c.phaseGmt }))
  if (long.length === 0) return null
  const t0 = Date.parse(`${fixture.begin.slice(0, 4)}-${fixture.begin.slice(4, 6)}-${fixture.begin.slice(6, 8)}T00:00:00Z`)
  const t1 = Date.parse(`${fixture.end.slice(0, 4)}-${fixture.end.slice(4, 6)}-${fixture.end.slice(6, 8)}T23:00:00Z`)
  let sum = 0
  let n = 0
  for (let t = t0; t <= t1; t += 3_600_000, n += 1) sum += tideHeight(long, new Date(t))
  return sum / n
}
const f = (v: number | null, d: number) => (v === null ? '-' : v.toFixed(d))
const lines = [
  '# EOT20 model tide against NOAA predictions (TIDES-1 3)',
  '',
  `Run: node scripts/tides/validate-eot20.ts ${fixturePath}`,
  `NOAA: high/low predictions ${fixture.begin} to ${fixture.end}, datum MSL, metres, GMT (scripts/tides/fetch-noaa-validation.mjs).`,
  'Model: EOT20 ocean tide, 17 constituents, at the node the phone picks (src/core/eot20Tile.ts, nearest open node), summed by src/core/tidePredict.ts.',
  `Pass: a turn within ${PASS_MINUTES} min and ${PASS_METRES} m; a station when ${Math.round(PASS_SHARE * 100)}% of its turns pass.`,
  '',
  '| Station | Kind | Node km | Turns | Passed | Share | Time median / p90 min | Height median / p90 m | Bias m | NOAA SA+SSA m | Result |',
  '|---|---|---|---|---|---|---|---|---|---|---|',
  ...rows.map((r) =>
    r.check === null
      ? `| ${r.name} | ${r.kind} | - | ${r.turns} | - | - | - | - | - | - | no node |`
      : `| ${r.name} | ${r.kind} | ${f(r.nodeKm, 1)} | ${r.check.turns} | ${r.check.passed} | ${(r.check.share * 100).toFixed(0)}% | ${f(r.check.medianMin, 1)} / ${f(r.check.p90Min, 1)} | ${f(r.check.medianM, 3)} / ${f(r.check.p90M, 3)} | ${f(r.check.biasM, 3)} | ${f(seasonal(r.id), 3)} | ${r.check.pass ? 'pass' : 'fail'} |`,
  ),
  '',
  'Bias m is model minus NOAA, metres. It follows NOAA SA+SSA m (NOAA\'s own seasonal terms over the window, mean): in late December a gauge sees the sea about 0.1 m under its mean, and EOT20\'s SA and SSA are a few centimetres. Heights of a model tide are drawn as a shape and never written as a depth (src/core/modelTide.ts).',
  "EOT20's SA phase is lagged against pyTMD's SA argument (h minus the solar perigee); the tile builder converts it to the h-only argument the predictor and NOAA use (scripts/tides/build-eot20-tiles.py SOLAR_PERIGEE_DEG). Taken as is, every station read higher still.",
  'Bays, inlets and harbours (Sewells Point, Oregon Inlet Marina, Hatteras, San Juan) may fail: their areas keep NOAA only (src/data/eot20Checks.ts).',
  '',
]
writeFileSync(out, lines.join('\n'))
const checks = [
  '/* Written by scripts/tides/validate-eot20.ts (TIDES-1 3) from ' + out + '. Do not edit by hand. */',
  "export interface Eot20Check { id: string; name: string; lat: number; lon: number; pass: boolean }",
  'export const EOT20_CHECKS: readonly Eot20Check[] = [',
  ...rows.map((r) => `  { id: '${r.id}', name: '${r.name}', lat: ${r.lat}, lon: ${r.lon}, pass: ${r.check?.pass === true} },`),
  ']',
  '',
]
writeFileSync('src/data/eot20Checks.ts', checks.join('\n'))
console.log(lines.join('\n'))
