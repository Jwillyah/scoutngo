/*
 * THE WORDMARK'S FONT: Manrope ExtraBold, the seven letters of "ScoutNGo" and nothing else.
 *
 * Usage:  node scripts/make-wordmark-font.mjs <Manrope[wght].ttf>
 * Needs:  hb-subset (HarfBuzz) on the PATH.
 * Writes: public/fonts/manrope-wordmark.woff2
 *
 * Source: Google Fonts' own repository, ofl/manrope/Manrope[wght].ttf
 * (github.com/google/fonts), SIL Open Font License 1.1, the licence beside it
 * in src/assets/brand/Manrope-OFL.txt. The download is a one-off by hand; the
 * app never asks a font host for anything (tests/brandFont.test.ts).
 *
 * TWO STEPS. hb-subset pins the weight axis at 800 (ExtraBold), keeps the
 * letters S c o u t N G and the kerning, and drops the hinting. Then this
 * file wraps the result as WOFF2 with the null transform on every table
 * (glyf and loca as version 3, the rest as version 0), one Brotli stream:
 * the format every browser that reads WOFF2 accepts, with no encoder to
 * install. At this size the glyf transform would save a few bytes at most.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { brotliCompressSync, constants } from 'node:zlib'

export const WORDMARK_LETTERS = 'ScoutNG'
export const WORDMARK_WEIGHT = 800

/** WOFF2's variable-length unsigned integer. */
function base128(n) {
  const out = []
  do {
    out.unshift(n & 0x7f)
    n = Math.floor(n / 128)
  } while (n > 0)
  for (let i = 0; i < out.length - 1; i++) out[i] |= 0x80
  return out
}

/** An sfnt (TrueType) file as WOFF2, every table untransformed. */
export function sfntToWoff2(sfnt) {
  const flavor = sfnt.readUInt32BE(0)
  const n = sfnt.readUInt16BE(4)
  const tables = []
  for (let i = 0; i < n; i++) {
    const at = 12 + i * 16
    const tag = sfnt.toString('latin1', at, at + 4)
    const offset = sfnt.readUInt32BE(at + 8)
    const length = sfnt.readUInt32BE(at + 12)
    tables.push({ tag, data: sfnt.subarray(offset, offset + length) })
  }
  /* loca follows glyf directly in the directory, as the format asks. */
  tables.sort((a, b) => (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0))
  const loca = tables.findIndex((t) => t.tag === 'loca')
  if (loca >= 0) {
    const [l] = tables.splice(loca, 1)
    tables.splice(tables.findIndex((t) => t.tag === 'glyf') + 1, 0, l)
  }
  const dir = []
  for (const t of tables) {
    const version = t.tag === 'glyf' || t.tag === 'loca' ? 3 : 0
    dir.push(63 | (version << 6), ...Buffer.from(t.tag, 'latin1'), ...base128(t.data.length))
  }
  const stream = brotliCompressSync(Buffer.concat(tables.map((t) => t.data)), {
    params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_FONT },
  })
  const pad4 = (x) => (x + 3) & ~3
  const sfntSize = 12 + 16 * n + tables.reduce((s, t) => s + pad4(t.data.length), 0)
  const headLen = 48 + dir.length
  const total = pad4(headLen + stream.length)
  const out = Buffer.alloc(total)
  out.write('wOF2', 0, 'latin1')
  out.writeUInt32BE(flavor, 4)
  out.writeUInt32BE(total, 8)
  out.writeUInt16BE(n, 12)
  out.writeUInt32BE(sfntSize, 16)
  out.writeUInt32BE(stream.length, 20)
  out.writeUInt16BE(1, 24)
  Buffer.from(dir).copy(out, 48)
  stream.copy(out, headLen)
  return out
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const src = process.argv[2]
  if (!src) throw new Error('usage: node scripts/make-wordmark-font.mjs <Manrope[wght].ttf>')
  const dir = mkdtempSync(join(tmpdir(), 'wordmark-'))
  const ttf = join(dir, 'sub.ttf')
  execFileSync('hb-subset', [src, `--text=${WORDMARK_LETTERS}`, `--variations=wght=${WORDMARK_WEIGHT}`, '--layout-features=kern', '--no-hinting', '-o', ttf])
  const woff2 = sfntToWoff2(readFileSync(ttf))
  writeFileSync('public/fonts/manrope-wordmark.woff2', woff2)
  console.log(`  public/fonts/manrope-wordmark.woff2  ${woff2.length} bytes  (${WORDMARK_LETTERS}, wght ${WORDMARK_WEIGHT})`)
}
