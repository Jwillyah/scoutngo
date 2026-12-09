/*
 * THE 15-PLACE SEARCH LIST (SIMPLE-8, 4.14), AGAINST THE LIVE SERVICES.
 *
 * Usage:  node scripts/record-search.mjs            live run of the 15; prints the table, writes nothing.
 *         node scripts/record-search.mjs --record   the same, and saves every answer to
 *                                                   tests/fixtures/search-list-<today>.json (what
 *                                                   tests/searchList.test.ts replays) and the table to
 *                                                   measurements/<today>-search-list.md
 * NOT part of the gate: a measuring script. With no network it says so and exits 0.
 *
 * Each query runs the picker's own search (tests/searchListRun.ts) as typed,
 * without Enter. The app asks Photon and Nominatim through its function
 * (api/geocode.ts), which is not deployed from here, so this asks the same
 * upstream URL the function would ask, from this machine, with the headers
 * the function sends: the project's User-Agent and Accept-Language: en. The
 * Census geocoder is reached through api/census.ts itself. Nominatim is asked
 * no faster than one a second (the app's own clock, src/lib/search.ts), and
 * 2 s pass between queries. Nothing personal in any request, and the only
 * position sent is what the app itself sends: the centre of a town typed
 * ("Virginia Beach", "Salisbury"), to 2 decimals, from the table in
 * src/core/placeQuery.ts. Never the current spot.
 *
 * TIME TO THE FIRST RESULT. A row found on the phone (a pasted position, one
 * of our spots) counts as ~0 ms (the ranking's own time is printed). A row
 * that needs the network: the first Photon round trip from this machine, as
 * measured here. The picker waits 250 ms after the last key before it asks,
 * which is on top, and said beside it.
 */
import { mkdirSync, writeFileSync } from 'node:fs'

const { LIST, FROM, runList, judgeList } = await import('../tests/searchListRun.ts')
const { requestKey, hrefOf } = await import('../tests/geocodeKey.ts')
const census = await import('../api/census.ts')
const { PHOTON_TIMEOUT_MS, NOMINATIM_TIMEOUT_MS } = await import('../api/geocode.ts')
const { markNominatim } = await import('../src/lib/search.ts')

const UA = 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)'
const record = process.argv.includes('--record')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const realFetch = globalThis.fetch

try {
  const r = await realFetch('https://nominatim.openstreetmap.org/status?format=json', { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) })
  if (!r.ok) throw new Error(String(r.status))
} catch (e) {
  console.log(`WARNING: the live services did not answer (${e}). Offline, so nothing was run. Exiting 0: this check cannot run without a network.`)
  process.exit(0)
}

/** fetch for one query: /api/geocode asked of its upstream directly, timed and saved; /api/census through the function. */
function recorder(into, times) {
  const f = async (input, init) => {
    const href = hrefOf(input)
    if (href.startsWith('/api/census')) return census.POST(new Request('https://app.test/api/census', { method: 'POST', body: String(init?.body ?? ''), headers: { 'content-type': 'application/json' } }))
    const k = requestKey(input, init)
    const t0 = performance.now()
    let r
    try {
      /* The function's own time limits (api/geocode.ts): a stalled service is "did not answer", as the app would see it. */
      r = await realFetch(k, { signal: AbortSignal.timeout(k.startsWith('https://photon') ? PHOTON_TIMEOUT_MS : NOMINATIM_TIMEOUT_MS), headers: { Accept: 'application/json', 'Accept-Language': 'en', 'User-Agent': UA } })
    } catch (e) {
      times.push({ url: k, ms: Math.round(performance.now() - t0), status: 'failed' })
      throw e
    }
    const body = r.ok ? await r.clone().json() : null
    times.push({ url: k, ms: Math.round(performance.now() - t0), status: r.status })
    if (r.ok) into[k] = body
    return r
  }
  return f
}

const rows = []
for (const c of LIST) {
  const into = {}
  const times = []
  globalThis.fetch = recorder(into, times)
  markNominatim(0)
  const t0 = performance.now()
  const run = await runList(c.query)
  const total = Math.round(performance.now() - t0)
  globalThis.fetch = realFetch
  globalThis.fetch = realFetch
  const v = judgeList(c, run)
  const photon = times.find((t) => t.url.startsWith('https://photon.komoot.io/'))
  /* A network row shows when the whole question has its answer (the picker waits for geocodeAsk): the search's own time, Photon's round trip said beside it. */
  const photonSaid = photon === undefined ? 'Photon not asked' : photon.status === 200 ? `Photon ${photon.ms} ms` : `Photon did not answer in ${photon.ms} ms`
  const first = run.firstFrom === 'phone' ? `~0 ms (on the phone; found in ${run.localMs} ms)` : run.firstFrom === 'network' ? `${total} ms + 250 ms pause (${photonSaid})` : 'no result'
  rows.push({ c, v, run, times, total, first, responses: into })
  console.log(`${v.pass ? 'HIT ' : 'MISS'} ${c.id.padEnd(4)} ${c.query.slice(0, 44).padEnd(44)} ${first.padEnd(36)} ${v.top.join(' | ')}`)
  for (const t of times) console.log(`       ${String(t.ms).padStart(5)} ms ${t.status} ${t.url.slice(0, 110)}`)
  await sleep(2000)
}

const hits = rows.filter((r) => r.v.pass).length
const photonMs = rows.flatMap((r) => r.times.filter((t) => t.url.startsWith('https://photon.komoot.io/')).map((t) => t.ms)).sort((a, b) => a - b)
const median = photonMs.length === 0 ? null : photonMs[Math.floor(photonMs.length / 2)]
console.log(`\n${hits}/${rows.length} with the right place in the first three. Photon round trips: ${photonMs.length}, median ${median} ms, max ${photonMs.at(-1)} ms.`)

if (record) {
  const now = new Date()
  const today = now.toISOString().slice(0, 10)
  const fixture = {
    recorded: now.toISOString(),
    userAgent: UA,
    from: FROM,
    note: 'Saved answers of the live services for the 15-place search list (scripts/record-search.mjs --record). Each key is the upstream request /api/geocode would ask (or the Census URL api/census.ts asks).',
    cases: rows.map((r) => ({ id: r.c.id, query: r.c.query, responses: r.responses })),
  }
  writeFileSync(new URL(`../tests/fixtures/search-list-${today}.json`, import.meta.url), `${JSON.stringify(fixture)}\n`)
  mkdirSync(new URL('../measurements/', import.meta.url), { recursive: true })
  const md = [
    `# Search: the 15-place list (${today})`,
    '',
    `Run: \`node scripts/record-search.mjs --record\` at ${now.toISOString()}.`,
    '',
    '## Parameters',
    '',
    `- Machine: the development Mac, on WiFi. **Not on cellular**: that cannot be measured from this machine; a phone on cellular adds its own radio round trip and is not in these numbers.`,
    `- Requests: DIRECT from this machine to Photon (photon.komoot.io), Nominatim (nominatim.openstreetmap.org) and, for addresses, the Census geocoder (through api/census.ts run here). The app sends them through its own function, api/geocode.ts, which is not deployed yet: the URL asked is the one that function would ask, with its headers (User-Agent \`${UA}\`, Accept-Language: en). A deployed function adds the phone-to-Vercel leg and Vercel-to-Photon instead of this machine-to-Photon.`,
    `- Search: the picker's own (tests/searchListRun.ts), as typed without Enter (Photon; Nominatim only when Photon has not the name), ranked on the phone from a current spot at ${FROM.lat}, ${FROM.lon} (Virginia Beach). That spot is never sent.`,
    `- Time to the first result: ~0 ms when the first row comes from the phone (a pasted position, our own spots; the phone's own search, timed, is printed beside it); otherwise the whole search's time from this machine, every request it made in turn, which is when the picker shows the answer. The picker's 250 ms pause after the last key comes on top of a network row.`,
    `- Nominatim no faster than one a second; 2 s between queries.`,
    '',
    `## Result: ${hits} of ${rows.length} with the right place in the first three`,
    '',
    `Photon round trips this run: ${photonMs.length}, median ${median} ms, fastest ${photonMs[0]} ms, slowest ${photonMs.at(-1)} ms.`,
    '',
    '| # | query | right place in top 3? | top 3 | time to first result | every request (ms, status) |',
    '|---|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.c.id} | ${r.c.query.replace(/\|/g, '/')} | ${r.v.pass ? `yes, row ${r.v.at}` : `NO (${r.v.why.replace(/\|/g, '/')})`} | ${r.v.top.map((x) => x.replace(/\|/g, '/')).join('; ') || 'nothing'} | ${r.first} | ${r.times.map((t) => `${t.ms} ${t.status} ${new URL(t.url).host}`).join('; ') || 'none'} |`),
    '',
    'References: each case\'s reference point and tolerance are in tests/searchListRun.ts (read off a map by hand: approximate).',
    '',
  ].join('\n')
  writeFileSync(new URL(`../measurements/${today}-search-list.md`, import.meta.url), md)
  console.log(`\nwrote tests/fixtures/search-list-${today}.json and measurements/${today}-search-list.md`)
}
