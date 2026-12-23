/*
 * BUILDS src/data/marineZones.json, the NWS coastal and Great Lakes marine
 * zones' outlines, simplified, for src/core/marineReach.ts (SIMPLE-8d-2g 4a;
 * Jwilly: "near" is within 40 km of the edge of a marine zone polygon, the
 * distance to the polygon, not its centre, decided on the phone).
 *
 * Usage:  node scripts/build-marine-zones.mjs <folder with mzDDmmYY.shp and .dbf>
 *
 * The shapefile is the NWS's own, by hand, once:
 *   https://www.weather.gov/gis/MarineZones  ->  mz16ap26.zip (16 Apr 2026)
 * downloaded and unzipped into a folder of its own. This script makes no
 * request. Run it again when the NWS publishes a new set.
 *
 * What it keeps: each zone's id (the UGC, "ANZ656") and its rings, each ring
 * simplified (Douglas-Peucker) to TOLERANCE_KM and its points rounded to
 * DECIMALS places of a degree, kept as whole steps of that, each point
 * the difference from the one before (src/core/marineReach.ts zoneRings
 * reads them back). Holes (islands inside a zone) are dropped: a spot on
 * one reads as inside, 0 km, where it was a few km from the hole's edge.
 * A ring that simplifies to under 4 points is dropped when its zone kept
 * another ring, else kept as its box. Tolerance and decimals: MZ_TOL_KM,
 * MZ_DECIMALS (MZ_HOLES=1 keeps holes). The error that adds to a distance is at most the
 * tolerance plus the rounding, said in the file as `errorKm`.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/* 5 km (SIMPLE-8d-2h step 1, 23 Dec: the file under about 60 KB; it was 1 km and 183 KB). */
const TOLERANCE_KM = Number(process.env.MZ_TOL_KM ?? 5)
const DECIMALS = Number(process.env.MZ_DECIMALS ?? 2)
const KEEP_HOLES = process.env.MZ_HOLES === '1'

const dir = process.argv[2]
if (dir === undefined) throw new Error('usage: node scripts/build-marine-zones.mjs <folder with the mz shapefile>')
const base = readdirSync(dir).find((f) => /^mz.*\.shp$/i.test(f))
if (base === undefined) throw new Error(`no mz*.shp in ${dir}`)
const name = base.replace(/\.shp$/i, '')
const shp = readFileSync(join(dir, `${name}.shp`))
const dbf = readFileSync(join(dir, `${name}.dbf`))

/* The DBF: the zone ids, one record per shape, in the same order. */
function dbfRecords(b) {
  const count = b.readUInt32LE(4)
  const headLen = b.readUInt16LE(8)
  const recLen = b.readUInt16LE(10)
  const fields = []
  for (let p = 32; b[p] !== 0x0d; p += 32) fields.push({ name: b.toString('latin1', p, p + 11).replace(/\0.*$/, ''), len: b[p + 16] })
  const out = []
  for (let i = 0; i < count; i += 1) {
    let p = headLen + i * recLen + 1
    const rec = {}
    for (const f of fields) {
      rec[f.name] = b.toString('latin1', p, p + f.len).trim()
      p += f.len
    }
    out.push(rec)
  }
  return out
}

/* The SHP: polygons (5), their rings as [lon, lat] points. */
function shpShapes(b) {
  const shapes = []
  let p = 100
  while (p < b.length) {
    const len = b.readInt32BE(p + 4) * 2
    const c = p + 8
    const type = b.readInt32LE(c)
    if (type === 0) shapes.push([])
    else {
      if (type !== 5 && type !== 15 && type !== 25) throw new Error(`shape type ${type}`)
      const nParts = b.readInt32LE(c + 36)
      const nPoints = b.readInt32LE(c + 40)
      const parts = []
      for (let i = 0; i < nParts; i += 1) parts.push(b.readInt32LE(c + 44 + i * 4))
      const pts = c + 44 + nParts * 4
      const rings = parts.map((s, i) => {
        const e = i + 1 < nParts ? parts[i + 1] : nPoints
        const ring = []
        for (let k = s; k < e; k += 1) ring.push([b.readDoubleLE(pts + k * 16), b.readDoubleLE(pts + k * 16 + 8)])
        return ring
      })
      shapes.push(rings)
    }
    p = c + len
  }
  return shapes
}

/* Douglas-Peucker in km, on a flat projection at the ring's own latitude. */
function simplify(ring, tolKm) {
  if (ring.length < 4) return ring
  const lat0 = ring.reduce((s, q) => s + q[1], 0) / ring.length
  const kx = 111.32 * Math.cos((lat0 * Math.PI) / 180)
  const ky = 110.57
  const xy = ring.map(([lon, lat]) => [lon * kx, lat * ky])
  const keep = new Uint8Array(ring.length)
  keep[0] = 1
  keep[ring.length - 1] = 1
  const stack = [[0, ring.length - 1]]
  while (stack.length > 0) {
    const [a, z] = stack.pop()
    const [ax, ay] = xy[a]
    const [zx, zy] = xy[z]
    const dx = zx - ax
    const dy = zy - ay
    const L = dx * dx + dy * dy
    let far = -1
    let farD = 0
    for (let i = a + 1; i < z; i += 1) {
      const [px, py] = xy[i]
      const t = L === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L))
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
      if (d > farD) {
        farD = d
        far = i
      }
    }
    if (far >= 0 && farD > tolKm) {
      keep[far] = 1
      stack.push([a, far], [far, z])
    }
  }
  return ring.filter((_, i) => keep[i] === 1)
}

/* Twice the signed area, shoelace: the shapefile's outer rings run clockwise (positive here), its holes anticlockwise (negative). */
function signedArea(ring) {
  let a = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) a += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1])
  return -a
}

const f = 10 ** DECIMALS
const round = (x) => Math.round(x * f) / f
const records = dbfRecords(dbf)
const shapes = shpShapes(shp)
if (records.length !== shapes.length) throw new Error(`${records.length} records, ${shapes.length} shapes`)

const zones = []
let pointsIn = 0
let pointsOut = 0
for (let i = 0; i < shapes.length; i += 1) {
  const id = records[i].ID
  if (!/^[A-Z]{3}\d{3}$/.test(id ?? '')) throw new Error(`zone id ${JSON.stringify(id)}`)
  const rings = []
  for (const ring of shapes[i]) {
    pointsIn += ring.length
    if (!KEEP_HOLES && signedArea(ring) < 0) continue
    const s = simplify(ring, TOLERANCE_KM).map(([lon, lat]) => [round(lon), round(lat)])
    let dedup = s.filter((q, k) => k === 0 || q[0] !== s[k - 1][0] || q[1] !== s[k - 1][1])
    /* A ring too small to survive the tolerance: its box instead, so no zone is lost (a box holds the ring, so near stays near). */
    if (dedup.length < 4) {
      const lons = ring.map((q) => q[0])
      const lats = ring.map((q) => q[1])
      const w = Math.floor(Math.min(...lons) * f) / f
      const e = Math.ceil(Math.max(...lons) * f) / f
      const so = Math.floor(Math.min(...lats) * f) / f
      const n = Math.ceil(Math.max(...lats) * f) / f
      /* A speck of a zone that kept a ring already: dropped (within the error of that zone's reach). */
      if (rings.length > 0) continue
      dedup = [[w, so], [w, n], [e, n], [e, so], [w, so]]
    }
    pointsOut += dedup.length
    /* Whole steps of 10^-DECIMALS degree, the first point as it is and each next one as its difference: [lon0, lat0, dlon, dlat, ...]. */
    const q = dedup.map(([lon, lat]) => [Math.round(lon * f), Math.round(lat * f)])
    rings.push(q.flatMap(([x, y], k) => (k === 0 ? [x, y] : [x - q[k - 1][0], y - q[k - 1][1]])))
  }
  if (rings.length > 0) zones.push({ id, rings })
}
zones.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
/* Rounding moves a point at most half a step each way: the diagonal of that, km. */
const errorKm = Math.round((TOLERANCE_KM + Math.hypot(0.5 / f, 0.5 / f) * 111.32) * 100) / 100
const file = { source: `NWS marine zones, ${name} (https://www.weather.gov/gis/MarineZones)`, toleranceKm: TOLERANCE_KM, decimals: DECIMALS, errorKm, zones }
writeFileSync('src/data/marineZones.json', `${JSON.stringify(file)}\n`)
console.log(`${name}: ${shapes.length} shapes, ${zones.length} zones, ${pointsIn} points -> ${pointsOut}, error up to ${errorKm} km, ${JSON.stringify(file).length} bytes`)
