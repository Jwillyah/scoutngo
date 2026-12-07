/*
 * LIVE SMOKE CHECK: SEARCH WORLDWIDE (SIMPLE-6, H11: "El Zonte el salvador"
 * said "Nothing found by that name", 6 Dec 4:57 PM).
 * NOT IN THE GATE: it reaches live hosts (Photon, Nominatim). The orchestrator
 * runs it before a push.
 *
 * Usage:  node scripts/live-world-search.mjs            the 15 world spots, typed alone and with their
 *                                                       country (30 searches), through the spot picker's own
 *                                                       path (tests/searchAddressRun.ts); prints hit/miss.
 *         node scripts/live-world-search.mjs --record   the same, and saves every answer to
 *                                                       tests/fixtures/world-search.json (what
 *                                                       tests/worldSearch.test.ts replays) and the table to
 *                                                       measurements/<today>-world-search.md
 * Exits:  0 when each set (alone, with country) finds 14 of 15 or better, or offline (a loud warning,
 *         nothing checked); 1 otherwise.
 *
 * A spot is found when one of the first three rows is named like it and lies
 * within the tolerance of a reference point read off a map (tests/worldSearchRun.ts).
 *
 * WHAT LEAVES THE MACHINE: the typed words, as the app sends them, and the
 * project's identification and nothing else (CLAUDE.md, Privacy). Nominatim is
 * asked no faster than one a second, by the app's own clock (src/lib/search.ts).
 */
import { mkdirSync, writeFileSync } from 'node:fs'

const { recordingFetch } = await import('../tests/searchPlacesRun.ts')
const { runPicker } = await import('../tests/searchAddressRun.ts')
const { judgeWorld, worldQueries, WORLD_SPOTS, REF_SOURCE, TOP } = await import('../tests/worldSearchRun.ts')
const { markNominatim } = await import('../src/lib/search.ts')

const UA = 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)'
const BAR = 14
const record = process.argv.includes('--record')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const realFetch = globalThis.fetch
const YELLOW = '\x1b[33m', RED = '\x1b[31m', GREEN = '\x1b[32m', OFF = '\x1b[0m'

try {
  const r = await realFetch('https://photon.komoot.io/api/?q=norfolk&limit=1', { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) })
  if (!r.ok) throw new Error(String(r.status))
} catch (e) {
  console.log(`${YELLOW}WARNING: the live services did not answer (${e}). Offline, so nothing was checked. Exiting 0: this check cannot run without a network.${OFF}`)
  process.exit(0)
}

const rows = []
for (const c of worldQueries()) {
  const into = {}
  globalThis.fetch = recordingFetch(realFetch, into, UA)
  markNominatim(0)
  const t0 = Date.now()
  const run = await runPicker(c.query)
  const v = judgeWorld(WORLD_SPOTS[c.spot], run)
  rows.push({ c: { ...c, responses: into }, v, ms: Date.now() - t0 })
  console.log(`${v.pass ? `${GREEN}HIT ${OFF}` : `${RED}MISS${OFF}`} ${c.id.padEnd(4)} ${c.query.padEnd(28)} ${v.why}`)
  await sleep(1500) // Nominatim asks for at most one request a second; a search can send several
}
globalThis.fetch = realFetch

const bare = rows.filter((r) => r.c.id.startsWith('w'))
const withCountry = rows.filter((r) => r.c.id.startsWith('c'))
const hits = (set) => set.filter((r) => r.v.pass).length
console.log(`\nName alone:        ${hits(bare)}/${bare.length}  (bar ${BAR}/15, in the first ${TOP} rows)`)
console.log(`Name with country: ${hits(withCountry)}/${withCountry.length}  (bar ${BAR}/15, in the first ${TOP} rows)`)

if (record) {
  const today = new Date().toISOString().slice(0, 10)
  const fixture = {
    recorded: new Date().toISOString(),
    userAgent: UA,
    note: 'Saved answers of Photon and Nominatim for the 15 world spots (scripts/live-world-search.mjs --record). Each key is the request the spot picker asked.',
    cases: rows.map((r) => r.c),
  }
  writeFileSync(new URL('../tests/fixtures/world-search.json', import.meta.url), `${JSON.stringify(fixture)}\n`)
  mkdirSync(new URL('../measurements/', import.meta.url), { recursive: true })
  const md = [
    `# Search worldwide: 15 spots, alone and with their country (${today})`,
    '',
    `Run: \`node scripts/live-world-search.mjs --record\` on ${new Date().toISOString()}, live Photon and Nominatim, the spot picker's own path (tests/searchAddressRun.ts), first run: no location, no saved spots. Identification on every request: ${UA}.`,
    `A hit: one of the first ${TOP} rows named like the spot, within its tolerance of ${REF_SOURCE} (tests/worldSearchRun.ts).`,
    '',
    `- Name alone: ${hits(bare)}/${bare.length} (bar ${BAR}/15)`,
    `- Name with country: ${hits(withCountry)}/${withCountry.length} (bar ${BAR}/15)`,
    '',
    '| id | query | result | hit | ms |',
    '|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.c.id} | ${r.c.query} | ${r.v.why.replace(/\|/g, '/')} | ${r.v.pass ? 'yes' : 'NO'} | ${r.ms} |`),
    '',
  ].join('\n')
  writeFileSync(new URL(`../measurements/${today}-world-search.md`, import.meta.url), md)
  console.log(`\nwrote tests/fixtures/world-search.json and measurements/${today}-world-search.md`)
}

process.exit(hits(bare) >= BAR && hits(withCountry) >= BAR ? 0 : 1)
