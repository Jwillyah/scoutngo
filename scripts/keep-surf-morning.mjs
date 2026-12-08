/*
 * KEEP THIS MORNING'S SURF FORECAST, AS THE PHONES GOT IT (SIMPLE-8). NOT in
 * the gate (nothing there reaches a live host, docs/gate.md); run by hand,
 * once each morning of the surf log, near when the phone was looked at.
 * Offline, it says so loudly and exits 0.
 *
 * Usage:  node scripts/keep-surf-morning.mjs [hr=YYYY-MM-DDTHH] [nolog]
 *   hr     the UTC hour to ask for (default: this hour). The cache takes an
 *          hour within 2 h of now (api/forecast.ts HOUR_SLACK_H), so at 8:10
 *          the 7 AM hour (hr=…T12) can still be asked, and the CDN may still
 *          hold what the phones got then.
 *   nolog  do not add rows to the morning log.
 *   site   another deployment to ask (default https://scoutngo.com).
 * Writes: tests/data/surf-mornings/<YYYY-MM-DD>-<HHMM>-<spot>/ for each spot
 *         of scripts/surf-morning-plan.ts KEPT_SPOT_IDS (local date and time):
 *           marine.json, wind.json, models.json  Open-Meteo's answer through
 *               https://scoutngo.com/api/forecast, the phone's own request
 *           home.json   /api/home for the square (what the home's first draw
 *               gets when this spot is the kept spot)
 *           <buoy>.txt, <buoy>.spec   NDBC realtime2, the last 24 h, for the
 *               buoys the surf call reads there (nearestBuoys)
 *           meta.json   the hour, every URL, each answer's x-vercel-cache and
 *               age, when it was fetched
 *         and a row per spot in docs/batches/run-queue-3.md's morning log
 *         (S2.2), "ours", "Surfline" and the buoy left for the person.
 *
 * HONEST ABOUT WHAT IT KEPT. x-vercel-cache HIT or STALE: the CDN's copy for
 * that square, request and hour, the answer the phones there got (from the
 * CDN region this machine reached; Vercel keeps a copy per region). MISS:
 * nobody had asked it this hour there (or the copy had expired), so this is
 * Open-Meteo's answer now, not one a phone saw. The buoy files are NDBC's
 * now: /api/buoy is not cached, a phone gets the same file.
 *
 * Sends nothing about the user: the spots are public beaches from the app's
 * own list, the coordinates the 0.05° square the phone itself sends, and only
 * `User-Agent: ScoutNGo (+https://github.com/Jwillyah/scoutngo)`.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { HOUR_SLACK_H } from '../api/forecast.ts'
import { addLogRows, FORECAST_PARTS, folderFor, isMorning, localClock, morningPlan, NDBC_KEEP_H, SITE, trimNdbc, utcHour } from './surf-morning-plan.ts'

const UA = 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)'
const LOG = 'docs/batches/run-queue-3.md'
const arg = (k) => process.argv.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1)
const now = new Date()
const hrArg = arg('hr')
const hrAt = hrArg === undefined ? now : new Date(`${hrArg}:00:00Z`)
if (!Number.isFinite(hrAt.getTime()) || Math.abs(hrAt.getTime() - now.getTime()) > HOUR_SLACK_H * 3_600_000) {
  console.log(`hr=${hrArg}: expected YYYY-MM-DDTHH within ${HOUR_SLACK_H} h of now (the cache keys nothing else).`)
  process.exit(1)
}
const hr = utcHour(hrAt)
const site = (arg('site') ?? SITE).replace(/\/$/, '')

try {
  await fetch(`${site}/`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10_000) })
} catch (e) {
  console.log(`\n!!! SURF MORNING NOT KEPT: offline (${e?.cause?.code ?? e?.message ?? e}). Nothing was fetched or written.\n`)
  process.exit(0)
}

/** One GET, each URL once per run (two spots share a square). */
const asked = new Map()
function get(url) {
  if (!asked.has(url)) {
    asked.set(
      url,
      (async () => {
        const t0 = Date.now()
        try {
          const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(25_000) })
          const body = await r.text()
          const h = (k) => r.headers.get(k)
          return { url, status: r.status, cache: h('x-vercel-cache'), age: h('age') === null ? null : Number(h('age')), date: h('date'), lastModified: h('last-modified'), fetchedAt: new Date(t0).toISOString(), ms: Date.now() - t0, bytes: body.length, body }
        } catch (e) {
          return { url, status: 'failed', error: String(e?.cause?.code ?? e?.message ?? e), fetchedAt: new Date(t0).toISOString(), body: null }
        }
      })(),
    )
  }
  return asked.get(url)
}

/** What the answer is, in words, for the meta and the log. */
const seen = (a) =>
  a.status !== 200 ? `not kept (${a.status}${a.error ? ` ${a.error}` : ''})` : a.cache === 'HIT' || a.cache === 'STALE' ? `the CDN's copy (${a.cache}, ${a.age ?? '?'} s old): what phones in the square got` : `${a.cache ?? 'no x-vercel-cache'}: asked fresh now, not a copy a phone saw`

const plan = morningPlan(hrAt, site)
const clock = localClock(now)
const rows = []
for (const p of plan) {
  const dir = folderFor(now, p.spot.id)
  mkdirSync(dir, { recursive: true })
  const meta = {
    spot: { id: p.spot.id, name: p.spot.name, at: p.spot.at, facing: p.spot.facing },
    square: p.square,
    hr,
    asked: now.toISOString(),
    local: `${clock.date} ${clock.time} ${'America/New_York'}`,
    morning: isMorning(clock.hour),
    note: 'cache HIT or STALE: the CDN copy for this square, request and hour (per CDN region), what phones there got; MISS: asked fresh now, not a copy a phone saw. Buoy files: NDBC realtime2 as posted at the fetch, cut to the last ' + NDBC_KEEP_H + ' h.',
    forecast: {},
    home: null,
    buoys: [],
  }
  for (const part of FORECAST_PARTS) {
    const a = await get(p.forecast[part].url)
    if (a.status === 200) writeFileSync(`${dir}/${part}.json`, a.body)
    const { body: _b, ...rest } = a
    meta.forecast[part] = { request: p.forecast[part].request, ...rest, file: a.status === 200 ? `${part}.json` : null, kept: seen(a) }
  }
  const h = await get(p.home)
  if (h.status === 200) writeFileSync(`${dir}/home.json`, h.body)
  {
    const { body: _b, ...rest } = h
    meta.home = { ...rest, file: h.status === 200 ? 'home.json' : null, kept: seen(h) }
  }
  for (const b of p.buoys) {
    const [t, s] = await Promise.all([get(b.txt), get(b.spec)])
    const one = { id: b.id }
    for (const [ext, a] of [['txt', t], ['spec', s]]) {
      if (a.status === 200) writeFileSync(`${dir}/${b.id}.${ext}`, trimNdbc(a.body, now))
      const { body: _b, cache: _c, age: _a, ...rest } = a
      one[ext] = { ...rest, file: a.status === 200 ? `${b.id}.${ext}` : null }
    }
    meta.buoys.push(one)
  }
  writeFileSync(`${dir}/meta.json`, `${JSON.stringify(meta, null, 2)}\n`)
  const m = meta.forecast.marine
  console.log(`${dir}\n  marine ${m.kept}\n  wind   ${meta.forecast.wind.kept}\n  models ${meta.forecast.models.kept}\n  home   ${meta.home.kept}\n  buoys  ${meta.buoys.map((b) => `${b.id} ${b.txt.status}/${b.spec.status}`).join(', ')}`)
  const words = (a) => (a.status !== 200 ? 'not kept' : a.cache === 'HIT' || a.cache === 'STALE' ? `${a.cache}, ${a.age === null ? 'age not said' : `${Math.round(a.age / 60)} min old`}` : `${a.cache ?? '?'} (fresh)`)
  rows.push({
    day: clock.day,
    time: clock.time,
    spot: p.spot.name,
    notes: `kept ${dir}/ (marine ${words(m)}, wind ${words(meta.forecast.wind)}, hr ${hr}Z)${meta.morning ? '' : '; not a morning'}`,
  })
}

if (!process.argv.includes('nolog')) {
  const md = readFileSync(LOG, 'utf8')
  const out = addLogRows(md, rows)
  if (out === null) console.log(`\n!!! ${LOG}: the morning log's table was not found; no rows added.`)
  else {
    writeFileSync(LOG, out)
    console.log(`\n${rows.length} rows added to ${LOG}; fill in "ours", "Surfline" and the buoy.`)
  }
}
if (!isMorning(clock.hour)) console.log(`\nNote: ${clock.time} is not a morning; kept anyway.`)
