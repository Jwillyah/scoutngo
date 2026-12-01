/*
 * THE RADAR'S PAST FRAMES AND ITS COLOURS, FROM THE LIVE SERVICES
 * (Batch SIMPLE-4, Sections 2.2 and 2.3).
 *
 * Usage:  node scripts/measure-radar-frames.mjs
 * Writes: measurements/<today>-radar-frames.md
 * Exits:  0 written; 2 could not look (a service did not answer).
 *
 * Four questions, each answered from the services, not the code:
 *
 *   past     Do Iowa State's composite tiles exist for past times, and are
 *            they different pictures? One zoom 7 tile over the eastern US at
 *            the newest scan, 10, 60 and 120 minutes before it, and 10 after
 *            (which cannot exist yet): status, bytes, md5, how long each took.
 *   list     LibreWXR's frame list: how many scans, how far apart, how many
 *            nowcast frames.
 *   light    Of the echo pixels on Iowa State's tiles, how many are under
 *            20 dBZ (drizzle, clutter, clear-air echo): the share the map
 *            drew as full colour before 2.3.
 *   scheme   LibreWXR's colour scheme 0 against its scheme 2 bands and
 *            against Iowa State's dBZ on the same pixels: the formula the
 *            phone paints with (src/lib/worldRain.ts rainDbz).
 *
 * Identifies itself as the app does where a service asks (CLAUDE.md); sends
 * map tile numbers only, nothing about anyone.
 */
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { N0Q_PALETTE, n0qDbz } from '../src/data/n0qPalette.ts'
import { RADAR_TILES, RADAR_VALID_URL } from '../src/lib/stormData.ts'
import { RAIN_MAPS } from '../src/lib/worldRain.ts'

const HEADERS = { 'User-Agent': 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)' }
/* Zoom 7 over the Tennessee Valley, and zoom 5 tiles across the eastern US: coarse cells, no place. */
const PAST_TILE = [7, 33, 49]
const WIDE_TILES = [[5, 8, 13], [5, 9, 13], [5, 8, 12], [5, 9, 12], [5, 7, 12], [5, 7, 13], [5, 8, 11], [5, 9, 11]]

const get = async (url) => {
  const t0 = Date.now()
  const r = await fetch(url, { headers: HEADERS })
  const b = Buffer.from(await r.arrayBuffer())
  return { status: r.status, ms: Date.now() - t0, b }
}
const stamp = (d) => d.toISOString().replace(/[-:T]/g, '').slice(0, 12)
const md5 = (b) => createHash('md5').update(b).digest('hex').slice(0, 10)

/* A PNG reader for any bit depth: LibreWXR's few-colour tiles are 1 to 4 bit palettes, which src/lib/png.ts does not read. */
function decode(buf) {
  let p = 8
  let w = 0
  let h = 0
  let depth = 8
  let ct = 6
  let plte = null
  let trns = null
  const idat = []
  while (p < buf.length) {
    const len = buf.readUInt32BE(p)
    const type = buf.toString('ascii', p + 4, p + 8)
    const d = buf.subarray(p + 8, p + 8 + len)
    if (type === 'IHDR') [w, h, depth, ct] = [d.readUInt32BE(0), d.readUInt32BE(4), d[8], d[9]]
    if (type === 'PLTE') plte = d
    if (type === 'tRNS') trns = d
    if (type === 'IDAT') idat.push(d)
    p += 12 + len
  }
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct]
  const stride = Math.ceil((w * ch * depth) / 8)
  const bpp = Math.max(1, (ch * depth) >> 3)
  const raw = inflateSync(Buffer.concat(idat))
  const rows = new Uint8Array(stride * h)
  let prev = new Uint8Array(stride)
  for (let y = 0; y < h; y += 1) {
    const f = raw[y * (stride + 1)]
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
    const cur = new Uint8Array(stride)
    for (let i = 0; i < stride; i += 1) {
      const a = i >= bpp ? cur[i - bpp] : 0
      const up = prev[i]
      const c = i >= bpp ? prev[i - bpp] : 0
      let v = line[i]
      if (f === 1) v += a
      else if (f === 2) v += up
      else if (f === 3) v += (a + up) >> 1
      else if (f === 4) {
        const q = a + up - c
        v += Math.abs(q - a) <= Math.abs(q - up) && Math.abs(q - a) <= Math.abs(q - c) ? a : Math.abs(q - up) <= Math.abs(q - c) ? up : c
      }
      cur[i] = v & 255
    }
    rows.set(cur, y * stride)
    prev = cur
  }
  const sample = (y, x, c) => {
    if (depth === 8) return rows[y * stride + x * ch + c]
    const bit = (x * ch + c) * depth
    return (rows[y * stride + (bit >> 3)] >> (8 - depth - (bit & 7))) & ((1 << depth) - 1)
  }
  const data = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const k = (y * w + x) * 4
      if (ct === 3) {
        const i = sample(y, x, 0)
        data.set([plte[i * 3], plte[i * 3 + 1], plte[i * 3 + 2], trns !== null && i < trns.length ? trns[i] : 255], k)
      } else if (ct === 0 || ct === 4) {
        const g = sample(y, x, 0) * (255 / ((1 << depth) - 1))
        data.set([g, g, g, ct === 4 ? sample(y, x, 1) : 255], k)
      } else data.set([sample(y, x, 0), sample(y, x, 1), sample(y, x, 2), ct === 6 ? sample(y, x, 3) : 255], k)
    }
  }
  return { w, h, data }
}

const PALETTE = new Map(N0Q_PALETTE.map((rgb, i) => [rgb, i]))
const iemDbz = (px, k) => {
  if (px.data[k + 3] === 0) return null
  const i = PALETTE.get((px.data[k] << 16) | (px.data[k + 1] << 8) | px.data[k + 2])
  return i === undefined || i === 0 ? null : n0qDbz(i)
}

const ran = new Date()
const lines = []
const say = (s = '') => {
  console.log(s)
  lines.push(s)
}
try {
  const v = await get(RADAR_VALID_URL)
  const valid = new Date(JSON.parse(v.b.toString()).meta.valid)
  if (!Number.isFinite(valid.getTime())) throw new Error('no composite time')
  const list = JSON.parse((await get(RAIN_MAPS)).b.toString())
  say(`# The radar's past frames and its colours (Batch SIMPLE-4, Sections 2.2 and 2.3)`)
  say()
  say(`Run ${ran.toISOString()} by scripts/measure-radar-frames.mjs, from the live services.`)
  say(`Parameters: Iowa State tile z/x/y ${PAST_TILE.join('/')} (past frames); zoom 5 tiles ${WIDE_TILES.map((t) => t.slice(1).join('/')).join(', ')} (light share, scheme); LibreWXR's three newest scans.`)
  say()
  say(`## past: Iowa State's composite at past times`)
  say()
  say(`Newest scan ${valid.toISOString()}.`)
  say()
  say('```')
  for (const m of [0, -10, -60, -120, 10]) {
    const at = new Date(valid.getTime() + m * 60_000)
    const r = await get(`${RADAR_TILES}/ridge::USCOMP-N0Q-${stamp(at)}/${PAST_TILE.join('/')}.png`)
    say(`${String(m).padStart(5)} min  ${stamp(at)}  HTTP ${r.status}  ${String(r.b.length).padStart(6)} bytes  md5 ${md5(r.b)}  ${r.ms} ms`)
  }
  say('```')
  say()
  say(`## list: LibreWXR's frames`)
  say()
  const past = list.radar?.past ?? []
  const now = list.radar?.nowcast ?? []
  const gaps = past.slice(1).map((f, i) => (f.time - past[i].time) / 60)
  say(`${past.length} scans, ${Math.min(...gaps)} to ${Math.max(...gaps)} minutes apart, from ${new Date(past[0].time * 1000).toISOString()} to ${new Date(past.at(-1).time * 1000).toISOString()}; ${now.length} nowcast frames to ${now.length > 0 ? new Date(now.at(-1).time * 1000).toISOString() : 'none'}.`)
  say()
  say(`## light: how much of Iowa State's echo is under 20 dBZ`)
  say()
  let echo = 0
  let light = 0
  const decade = new Map()
  for (const t of WIDE_TILES) {
    const r = await get(`${RADAR_TILES}/ridge::USCOMP-N0Q-${stamp(valid)}/${t.join('/')}.png`)
    if (r.status !== 200) continue
    const px = decode(r.b)
    for (let k = 0; k < px.data.length; k += 4) {
      const d = iemDbz(px, k)
      if (d === null) continue
      echo += 1
      if (d < 20) light += 1
      const key = Math.floor(d / 10) * 10
      decade.set(key, (decade.get(key) ?? 0) + 1)
    }
  }
  say(`${echo} echo pixels; ${light} under 20 dBZ (${echo === 0 ? 0 : Math.round((light / echo) * 100)}%).`)
  say()
  say('```')
  for (const [d, n] of [...decade.entries()].sort((a, b) => a[0] - b[0])) say(`${String(d).padStart(4)} to ${d + 10} dBZ  ${n}`)
  say('```')
  say()
  say(`## scheme: LibreWXR's scheme 0 against scheme 2 and Iowa State`)
  say()
  const bands = new Map()
  const pairs = new Map()
  for (const f of past.slice(-3)) {
    const at = new Date(f.time * 1000)
    for (const t of WIDE_TILES) {
      const [a, c, b] = await Promise.all([
        get(`${list.host}${f.path}/256/${t.join('/')}/0/0_0.png`),
        get(`${list.host}${f.path}/256/${t.join('/')}/2/0_0.png`),
        get(`${RADAR_TILES}/ridge::USCOMP-N0Q-${stamp(at)}/${t.join('/')}.png`),
      ])
      if (a.status !== 200 || b.status !== 200 || c.status !== 200) continue
      const A = decode(a.b)
      const B = decode(b.b)
      const C = decode(c.b)
      for (let k = 0; k < A.data.length; k += 4) {
        if (A.data[k + 3] === 0) continue
        const val = A.data[k]
        const band = `${C.data[k]},${C.data[k + 1]},${C.data[k + 2]}`
        const r0 = bands.get(band) ?? [Infinity, -Infinity, 0]
        bands.set(band, [Math.min(r0[0], val), Math.max(r0[1], val), r0[2] + 1])
        const d = iemDbz(B, k)
        if (d !== null) pairs.set(val, [...(pairs.get(val) ?? []), d])
      }
    }
  }
  say(`Scheme 2's colour bands, as scheme 0 values (each band is 5 dB wide from 10 dBZ, so value - 32 = dBZ):`)
  say()
  say('```')
  for (const [band, [lo, hi, n]] of [...bands.entries()].sort((a, b) => a[1][0] - b[1][0])) say(`rgb(${band})  values ${lo} to ${hi}  (${n} px)`)
  say('```')
  say()
  say(`Iowa State's dBZ on the same pixel, median, for scheme 0 values with 50 or more pixels:`)
  say()
  say('```')
  const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
  for (const val of [...pairs.keys()].sort((a, b) => a - b)) {
    const xs = pairs.get(val)
    if (xs.length >= 50) say(`value ${val} (value - 32 = ${val - 32} dBZ)  Iowa State median ${median(xs)} dBZ  (${xs.length} px)`)
  }
  say('```')
  const date = ran.toLocaleDateString('en-CA')
  const out = `measurements/${date}-radar-frames.md`
  writeFileSync(new URL(`../${out}`, import.meta.url), `${lines.join('\n')}\n`)
  console.log(`\nwrote ${out}`)
} catch (e) {
  console.log(`=== RADAR FRAMES: could not look: ${e?.message ?? e} ===`)
  process.exit(2)
}
