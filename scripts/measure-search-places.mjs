/*
 * THE 30-QUERY SEARCH RUN (SIMPLE-5, S4/B4), AGAINST THE LIVE SERVICES.
 *
 * Usage:  node scripts/measure-search-places.mjs            live run of the 30 (10 businesses, 10 beaches and
 *                                                           parks, 10 street addresses) and of 30 street addresses;
 *                                                           prints a table, writes nothing. NOT part of the gate.
 *         node scripts/measure-search-places.mjs --record   the same, and saves every answer to
 *                                                           tests/fixtures/search-places.json (what the unit test
 *                                                           replays) and the table to measurements/<today>-search-places.md
 *         --offline-ok is implied: with no network it prints a warning and exits 0.
 *
 * Every query goes through the spot picker's own path (tests/searchAddressRun.ts):
 * the words parsed on the phone, the geocoders asked with the typed words and
 * (when a town was typed) that town's centre to 2 decimals, the answer ranked.
 * Nominatim is asked no faster than one a second by the app's own clock
 * (src/lib/search.ts). Every request carries the project identity and nothing
 * else (tests/requestIdentity.test.ts).
 *
 * TRUTH. Addresses: Virginia's statewide address points (VGIN, the cities' own
 * points). A case passes when the first address row is that house on that
 * street AND within 300 m of the point. Businesses: a result named like the
 * business, within 15 km of the town typed. Beaches and parks: a result named
 * like the place within 8 km of a reference point typed in here by hand from
 * a map: approximate, which is why the tolerance is 8 km, not a boundary.
 */
import { mkdirSync, writeFileSync } from 'node:fs'

const { judge, recordingFetch, runPicker } = await import('../tests/searchPlacesRun.ts')
const { markNominatim } = await import('../src/lib/search.ts')

const UA = 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)'
const record = process.argv.includes('--record')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const realFetch = globalThis.fetch
const VGIN = 'https://vginmaps.vdem.virginia.gov/arcgis/rest/services/VA_Base_Layers/VA_Address_Points/FeatureServer/0/query'

try {
  const r = await realFetch('https://photon.komoot.io/api/?q=norfolk&limit=1', { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) })
  if (!r.ok) throw new Error(String(r.status))
} catch (e) {
  console.log(`WARNING: the live services did not answer (${e}). Offline, so nothing was run. Exiting 0: this check cannot run without a network.`)
  process.exit(0)
}

const VB = { lat: 36.85, lon: -75.98 }
const NORFOLK = { lat: 36.85, lon: -76.29 }
const BUSINESSES = [
  ['Zekes restaurant Virginia beach', 'zeke', VB],
  ['coach house virginia beach', 'coach house', VB],
  ['chichos pizza va beach', 'chicho', VB],
  ['watermans surf grill virginia beach', 'waterman', VB],
  ['rudees restaurant virginia beach', "rudee'?s", VB],
  ['doumars norfolk', "doumar'?s", NORFOLK],
  ['tautogs restaurant virginia beach', 'tautog', VB],
  ['lynnhaven fish house', 'lynnhaven fish', VB],
  ['hot tuna bar and grill va beach', 'hot tuna', VB],
  ['the jewish mother virginia beach', 'jewish mother', VB],
].map(([query, name, ref], i) => ({ id: `b${i + 1}`, kind: 'business', query, name, ref, refSource: 'the town typed (src/core/placeQuery.ts), 15 km', toleranceM: 15000, responses: {} }))
const MAP = 'a reference point read off a map by hand: approximate'
const PARKS = [
  ['Sandbridge Beach Virginia Beach', 'sandbridge', { lat: 36.7236, lon: -75.9367 }],
  ["Chic's Beach Virginia Beach", "chic", { lat: 36.92, lon: -76.06 }],
  ['Ocean View Beach Park Norfolk', 'ocean view', { lat: 36.9591, lon: -76.2338 }],
  ['First Landing State Park', 'first landing', { lat: 36.9112, lon: -76.042 }],
  ['mount trashmore park virginia beach', 'trashmore', { lat: 36.8355, lon: -76.1418 }],
  ['Back Bay National Wildlife Refuge', 'back bay', { lat: 36.6738, lon: -75.9334 }],
  ['Little Island Park Virginia Beach', 'little island', { lat: 36.73, lon: -75.93 }],
  ['Buckroe Beach Hampton', 'buckroe', { lat: 37.0422, lon: -76.2938 }],
  ['Norfolk Botanical Garden', 'botanical', { lat: 36.9012, lon: -76.2085 }],
  ['Grandview Beach Hampton', 'grandview', { lat: 37.0766, lon: -76.2895 }],
].map(([query, name, ref], i) => ({ id: `p${i + 1}`, kind: 'park', query, name, ref, refSource: MAP, toleranceM: 8000, responses: {} }))

/* Addresses: [typed, municipality, number, street name, type, pre-direction]. The typed forms vary on purpose: no commas, spelled out, no state, no zip, a typo. */
const CITY = { 'Virginia Beach': 'Virginia Beach City', Norfolk: 'Norfolk City', Chesapeake: 'Chesapeake City', Portsmouth: 'Portsmouth City', Hampton: 'Hampton City', 'Newport News': 'Newport News City', Suffolk: 'Suffolk City' }
const ADDRESS_SEEDS = [
  ['2401 Courthouse Dr Virginia Beach VA', 'Virginia Beach', '2401', 'COURTHOUSE'],
  ['717 General Booth Boulevard Va Beach', 'Virginia Beach', '717', 'GENERAL BOOTH'],
  ['425 E Pinner Street Suffolk VA 23434', 'Suffolk', '425', 'PINNER'],
  ['810 Union St Norfolk', 'Norfolk', '810', 'UNION'],
  ['114 Settlers Landing Rd Hampton VA', 'Hampton', '114', 'SETTLERS LANDING'],
  ['2506 Warwik Blvd Newport News', 'Newport News', '2506', 'WARWICK'],
  ['1605 Great Bridge Blvd Chesapeake VA', 'Chesapeake', '1605', 'GREAT BRIDGE'],
  ['6039 High St Portsmouth VA', 'Portsmouth', '6039', 'HIGH'],
  ['150 Grandby St, Norfolk, VA 23510', 'Norfolk', '150', 'GRANBY'],
  ['245 W Olney Rd Norfolk VA', 'Norfolk', '245', 'OLNEY'],
  ['116 Colley Avenue Norfolk', 'Norfolk', '116', 'COLLEY'],
  ['5201 Mercury Blvd Hampton', 'Hampton', '5201', 'MERCURY'],
  ['4521 Battlefield Blvd, Chesapeake, VA', 'Chesapeake', '4521', 'BATTLEFIELD'],
  ['442 W Washington St, Suffolk', 'Suffolk', '442', 'WASHINGTON'],
  ['512 Atlantic Avenue Virginia Beach VA 23451', 'Virginia Beach', '512', 'ATLANTIC'],
  ['2506 Warwick Blvd, Newport News, VA 23607', 'Newport News', '2506', 'WARWICK'],
  ['150 Granby Street Norfolk VA', 'Norfolk', '150', 'GRANBY'],
  ['6039 High Street, Portsmouth', 'Portsmouth', '6039', 'HIGH'],
  ['5211 Mercury Boulevard Hampton VA 23666', 'Hampton', '5211', 'MERCURY'],
  ['1417 Great Bridge Blvd Chesapeake', 'Chesapeake', '1417', 'GREAT BRIDGE'],
]

async function truth(city, number, street) {
  const where = `ADDRNUM = '${number}' AND STREET_NAME = '${street}' AND MUNICIPALITY = '${CITY[city]}' `
  const r = await (await realFetch(`${VGIN}?where=${encodeURIComponent(where)}&outFields=*&returnGeometry=false&f=json`, { headers: { 'User-Agent': UA } })).json()
  const f = (r.features ?? []).map((x) => x.attributes).filter((a) => Number.isFinite(a.LAT) && Number.isFinite(a.LONG) && !a.UNITID)
  if (f.length === 0) return null
  const a = f[0]
  const kind = [a.STREET_PREFIX, a.STREET_PREMOD, a.STREET_PRE_TYPE, a.STREET_NAME, a.STREET_TYPE, a.STREET_SUFFIX].filter((x) => x).join(' ')
  const title = kind.toLowerCase().replace(/\b[a-z]/g, (m) => m.toUpperCase())
  return { number, street: title, at: { lat: a.LAT, lon: a.LONG }, source: `VGIN Virginia Address Points (${CITY[city]}, ${f.length} point${f.length === 1 ? '' : 's'})` }
}

const addresses = []
for (const [i, [query, city, number, street]] of ADDRESS_SEEDS.entries()) {
  const t = await truth(city, number, street)
  if (t === null) {
    console.log(`  (no VGIN point for ${number} ${street}, ${city}: dropped from the set)`)
    continue
  }
  addresses.push({ id: `a${i + 1}`, kind: 'address', query, truth: t, refSource: t.source, toleranceM: 300, responses: {} })
}

/* Ten more, sampled from the county points (a fixed offset a town, so a re-run asks the same houses), typed in a rotation of the ways people type them. */
const abbr = { ST: 'St', AVE: 'Ave', RD: 'Rd', DR: 'Dr', BLVD: 'Blvd', LN: 'Ln', CT: 'Ct', PL: 'Pl', CIR: 'Cir', WAY: 'Way', PKWY: 'Pkwy' }
const spelled = { St: 'Street', Ave: 'Avenue', Rd: 'Road', Dr: 'Drive', Blvd: 'Boulevard', Ln: 'Lane', Ct: 'Court', Pl: 'Place' }
const towns = Object.keys(CITY)
for (let i = 0; i < 10; i += 1) {
  const city = towns[i % towns.length]
  const u = `${VGIN}?where=${encodeURIComponent(`MUNICIPALITY = '${CITY[city]}' AND ADDRCLASS = 'Residential' AND STREET_TYPE IS NOT NULL`)}&outFields=*&returnGeometry=false&resultOffset=${400 + i * 53}&resultRecordCount=20&orderByFields=OBJECTID&f=json`
  const rows = ((await (await realFetch(u, { headers: { 'User-Agent': UA } })).json()).features ?? []).map((x) => x.attributes).filter((a) => !a.UNITID && !a.ADDRNUMSUF && Number.isFinite(a.LAT) && a.STREET_NAME && abbr[a.STREET_TYPE])
  const a = rows[0]
  if (a === undefined) continue
  const t = await truth(city, String(a.ADDRNUM), a.STREET_NAME)
  if (t === null || !/^Virginia Beach|^Norfolk|^Chesapeake|^Portsmouth|^Hampton|^Newport|^Suffolk/.test(city)) continue
  const nm = a.STREET_NAME.toLowerCase().replace(/\b[a-z]/g, (m) => m.toUpperCase())
  const ty = abbr[a.STREET_TYPE]
  const pre = a.STREET_PREFIX ? `${a.STREET_PREFIX} ` : ''
  const styles = [`${a.ADDRNUM} ${pre}${nm} ${ty} ${city} VA`, `${a.ADDRNUM} ${pre}${nm} ${spelled[ty] ?? ty}, ${city}`, `${a.ADDRNUM} ${pre}${nm} ${ty}, ${city}, VA ${a.ZIP_5 ?? ''}`.trim(), `${a.ADDRNUM} ${pre}${nm} ${ty} ${city}`]
  addresses.push({ id: `a${addresses.length + 1}`, kind: 'address', query: styles[i % styles.length], truth: { ...t, street: [a.STREET_PREFIX, a.STREET_PREMOD, a.STREET_PRE_TYPE, a.STREET_NAME, a.STREET_TYPE, a.STREET_SUFFIX].filter((x) => x).join(' ').toLowerCase().replace(/\b[a-z]/g, (m) => m.toUpperCase()) }, refSource: t.source, toleranceM: 300, responses: {} })
}

const first30 = [...BUSINESSES, ...PARKS, ...addresses.slice(0, 10)]
const all = [...BUSINESSES, ...PARKS, ...addresses]
const rows = []
let n = 0
for (const c of all) {
  const into = {}
  globalThis.fetch = recordingFetch(realFetch, into, UA)
  markNominatim(0)
  const t0 = Date.now()
  const run = await runPicker(c.query)
  const v = judge(c, run)
  c.responses = into
  rows.push({ c, v, ms: Date.now() - t0, run })
  n += 1
  console.log(`${v.pass ? 'PASS' : 'MISS'} ${c.id.padEnd(4)} ${c.query.padEnd(48)} ${v.why}`)
  await sleep(2000) // Nominatim asks for at most 1 request a second; a query can send several
}
globalThis.fetch = realFetch

const count = (set, pred = () => true) => rows.filter((r) => set.includes(r.c) && pred(r)).length
const mix = count(first30, (r) => r.v.pass)
const addrAll = addresses.length
const addrPass = count(addresses, (r) => r.v.pass)
const addrStreet = count(addresses, (r) => r.v.rightStreet === true)
console.log(`\nB4 mix (10 businesses, 10 beaches and parks, 10 addresses): ${mix}/${first30.length}  (bar 27/30)`)
console.log(`  businesses ${count(BUSINESSES, (r) => r.v.pass)}/${BUSINESSES.length}, parks ${count(PARKS, (r) => r.v.pass)}/${PARKS.length}, addresses ${count(addresses.slice(0, 10), (r) => r.v.pass)}/10`)
console.log(`S4 addresses only: ${addrPass}/${addrAll} within 300 m of the county's point; ${addrStreet}/${addrAll} the right house on the right street, any distance (bar 28/30 at 30 addresses)`)

if (record) {
  const today = new Date().toISOString().slice(0, 10)
  const fixture = {
    recorded: new Date().toISOString(),
    note: 'Saved answers of the live services for the 30-query search test (scripts/measure-search-places.mjs --record). Each key is the request asked; the Census geocoder is reached through api/census.ts, so its upstream URL is the key.',
    cases: all,
  }
  writeFileSync(new URL('../tests/fixtures/search-places.json', import.meta.url), `${JSON.stringify(fixture)}\n`)
  mkdirSync(new URL('../measurements/', import.meta.url), { recursive: true })
  const md = [
    `# Search: 30 queries and 30 addresses (${today})`,
    '',
    `Run: \`node scripts/measure-search-places.mjs --record\` on ${new Date().toISOString()}, live services (Photon, Nominatim, the Census geocoder through api/census.ts), the spot picker's own path (tests/searchAddressRun.ts). Identification on every request: ${UA}.`,
    '',
    `- B4 mix (10 businesses, 10 beaches and parks, 10 addresses): ${mix}/${first30.length} (bar 27/30)`,
    `- S4 addresses only: ${addrPass}/${addrAll} within 300 m of the county's own address point; ${addrStreet}/${addrAll} the right house on the right street at any distance (bar 28/30)`,
    '',
    '| id | query | result | pass | ms |',
    '|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.c.id} | ${r.c.query} | ${r.v.why.replace(/\|/g, '/')} | ${r.v.pass ? 'yes' : 'NO'} | ${r.ms} |`),
    '',
  ].join('\n')
  writeFileSync(new URL(`../measurements/${today}-search-places.md`, import.meta.url), md)
  console.log(`\nwrote tests/fixtures/search-places.json and measurements/${today}-search-places.md`)
}
