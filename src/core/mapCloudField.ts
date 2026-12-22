/*
 * THE FORECAST CLOUD AS A SOFT FIELD (Batch NOW, Section 4: "draw it as a
 * smooth, soft field, not grid squares"). The model's cover at the grid's
 * points (src/core/cloudGrid.ts, 5 x 5 over 150 km), interpolated between
 * them (bilinear), its opacity by cover: nothing under FIELD_FROM_PCT, rising
 * to FIELD_MAX_ALPHA at 100%, and nothing at its outer edge (edgeFeather,
 * SIMPLE-8 1.5). The map blurs it once more as it draws. The
 * label says it is a forecast ("Forecast · Sat 1 AM"): the softness no
 * longer tells it from the satellite's photograph, the words do.
 *
 * Arithmetic only: an RGBA buffer the map turns into an image.
 */
export const FIELD_PX = 64
export const FIELD_FROM_PCT = 10
export const FIELD_MAX_ALPHA = 0.7

/** Opacity for a cover, 0-1. */
export function fieldAlpha(cover: number | null): number {
  if (cover === null || !Number.isFinite(cover) || cover <= FIELD_FROM_PCT) return 0
  return Math.min(1, (cover - FIELD_FROM_PCT) / (100 - FIELD_FROM_PCT)) * FIELD_MAX_ALPHA
}

/**
 * `grid[row][col]`, row 0 the north, cover % (null where not said). The
 * field spans the grid's cells edge to edge; each pixel's cover is the
 * bilinear blend of the four cell centres round it (a missing one leaves
 * its weight out). Returns RGBA, white.
 */
export function cloudFieldPixels(grid: readonly (readonly (number | null)[])[], px = FIELD_PX, opacity = 1): Uint8ClampedArray {
  const rows = grid.length
  const cols = grid[0]?.length ?? 0
  const out = new Uint8ClampedArray(px * px * 4)
  if (rows === 0 || cols === 0) return out
  for (let y = 0; y < px; y += 1) {
    /* Pixel centre in cell units, cell centres at 0.5, 1.5 ... */
    const gy = Math.min(rows - 1, Math.max(0, ((y + 0.5) / px) * rows - 0.5))
    const r0 = Math.floor(gy)
    const r1 = Math.min(rows - 1, r0 + 1)
    const fy = gy - r0
    for (let x = 0; x < px; x += 1) {
      const gx = Math.min(cols - 1, Math.max(0, ((x + 0.5) / px) * cols - 0.5))
      const c0 = Math.floor(gx)
      const c1 = Math.min(cols - 1, c0 + 1)
      const fx = gx - c0
      let sum = 0
      let wsum = 0
      for (const [r, c, w] of [
        [r0, c0, (1 - fx) * (1 - fy)],
        [r0, c1, fx * (1 - fy)],
        [r1, c0, (1 - fx) * fy],
        [r1, c1, fx * fy],
      ] as const) {
        const v = grid[r]?.[c] ?? null
        if (v === null || w === 0) continue
        sum += v * w
        wsum += w
      }
      const cover = wsum === 0 ? null : sum / wsum
      const i = (y * px + x) * 4
      out[i] = 255
      out[i + 1] = 255
      out[i + 2] = 255
      /* SIMPLE-8, 1.5: faded to nothing at the field's own edge, never a square's hard side. */
      /* SIMPLE-8d-2, 1: round, so the field has no side and no corner at all (roundFeather). */
      out[i + 3] = Math.round(fieldAlpha(cover) * roundFeather(x, y, px) * opacity * 255)
    }
  }
  return blurAlpha(out, px, BLUR_PASSES)
}

/*
 * THE FIELD'S EDGE, FEATHERED (SIMPLE-8, 1.5; 8 Dec, the clouds map at Wed
 * 5 AM: "a big grey square block covered Hampton Roads"). The field is the
 * model's 5 x 5 grid, 150 km a side, drawn as one image. Bilinear blending
 * stops at the outer cell centres and holds their value out to the image's
 * edge, and the blur keeps it (a pixel past the edge is not counted, not
 * counted as clear): a sky the model has evenly covered, the high deck at
 * 5 AM, drew as one solid square with straight sides, edge alpha equal to
 * the middle's. Now the outer FEATHER_SHARE of the field on every side
 * fades to nothing (smoothstep), so the cloud has no edge the forecast does
 * not have.
 */
export const FEATHER_SHARE = 0.18

/** 0 at the field's outer edge, rising smoothly to 1 at FEATHER_SHARE of the field in from it. */
export function edgeFeather(x: number, y: number, px: number, share = FEATHER_SHARE): number {
  const d = Math.min(x + 0.5, px - x - 0.5, y + 0.5, px - y - 0.5) / px
  const t = Math.max(0, Math.min(1, d / share))
  return t * t * (3 - 2 * t)
}

/*
 * THE GREY SQUARE AROUND THE MARKER (SIMPLE-8d-2, 1; 14 Dec, "the lighter
 * rectangle east of VB"). The 21 Dec dry run's Rain › Live and Rain › 24 h at
 * zoom 6 (the fixture's overcast grid) drew a lighter square about 300 px a
 * side centred on the marker: this field, the model's 5 x 5 grid 150 km a
 * side, faint white under the rain (CLOUD_UNDER_RAIN). edgeFeather fades each
 * side, but a square faded at its sides is still a square, its corners and
 * straight sides plain at any zoom where the whole field is on screen; over
 * the dark sea east of Virginia Beach its east side was the "rectangle".
 * Now the fade is round: whole within ROUND_INNER of the field's half-width
 * from its centre, nothing at the half-width, so no side, corner or seam.
 */
export const ROUND_INNER = 0.45
/** 1 within ROUND_INNER of the centre (in half-widths), falling smoothly to 0 at the half-width and past it (the corners). */
export function roundFeather(x: number, y: number, px: number, inner = ROUND_INNER): number {
  const h = px / 2
  const r = Math.hypot(x + 0.5 - h, y + 0.5 - h) / h
  const t = Math.max(0, Math.min(1, (r - inner) / (1 - inner)))
  return 1 - t * t * (3 - 2 * t)
}

/** Box-blur passes over the alpha once interpolated: the soft edge (a canvas filter is not on every phone's Safari). */
export const BLUR_PASSES = 2

export function blurAlpha(buf: Uint8ClampedArray, px: number, passes: number): Uint8ClampedArray {
  let a = buf
  for (let p = 0; p < passes; p += 1) {
    const next = new Uint8ClampedArray(a)
    for (let y = 0; y < px; y += 1) {
      for (let x = 0; x < px; x += 1) {
        let sum = 0
        let n = 0
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const xx = x + dx
            const yy = y + dy
            if (xx < 0 || yy < 0 || xx >= px || yy >= px) continue
            sum += a[(yy * px + xx) * 4 + 3]
            n += 1
          }
        }
        next[(y * px + x) * 4 + 3] = Math.round(sum / n)
      }
    }
    a = next
  }
  return a
}

/** The cells as rows, north first, west to east, and the field's corners [lon, lat] (top-left, top-right, bottom-right, bottom-left): each cell centre half a step in from the edge. */
export function fieldGrid(cells: readonly { at: { lat: number; lon: number }; cover: number | null }[]): { grid: (number | null)[][]; corners: [[number, number], [number, number], [number, number], [number, number]] } | null {
  if (cells.length < 4) return null
  const lats = [...new Set(cells.map((c) => c.at.lat.toFixed(4)))].map(Number).sort((a, b) => b - a)
  const n = Math.round(Math.sqrt(cells.length))
  if (n * n !== cells.length) return null
  const rows = [...cells].sort((a, b) => b.at.lat - a.at.lat).reduce<{ at: { lat: number; lon: number }; cover: number | null }[][]>((acc, c, i) => {
    const r = Math.floor(i / n)
    ;(acc[r] ??= []).push(c)
    return acc
  }, [])
  for (const r of rows) r.sort((a, b) => a.at.lon - b.at.lon)
  void lats
  const north = rows[0].reduce((s, c) => s + c.at.lat, 0) / n
  const south = rows[n - 1].reduce((s, c) => s + c.at.lat, 0) / n
  const west = rows.reduce((s, r) => s + r[0].at.lon, 0) / n
  const east = rows.reduce((s, r) => s + r[n - 1].at.lon, 0) / n
  const dLat = (north - south) / (n - 1) / 2
  const dLon = (east - west) / (n - 1) / 2
  const N = north + dLat
  const S = south - dLat
  const W = west - dLon
  const E = east + dLon
  return { grid: rows.map((r) => r.map((c) => c.cover)), corners: [[W, N], [E, N], [E, S], [W, S]] }
}

/** Within this many hours after now, the last frame fades into the forecast. */
export const CROSSFADE_H = 3
/** The forecast's share, 0 at now to 1 at CROSSFADE_H ahead. */
export const forecastShare = (hoursAhead: number): number => Math.max(0, Math.min(1, hoursAhead / CROSSFADE_H))

/*
 * THE FORECAST RAIN, A BLUE TINT (SIMPLE-8c, 3; board docs/mockups/map3r.png).
 * The model's rain at the same 25 points as the cloud (src/lib/forecast.ts
 * fetchCloudGrid, one request), drawn the way the cloud is drawn (bilinear,
 * feathered, blurred) but in one blue, never the radar's green-to-red, so a
 * forecast is not mistaken for radar at a glance. Nothing under
 * RAIN_FIELD_FROM_MMH; its opacity rises to RAIN_FIELD_MAX_ALPHA at
 * RAIN_FIELD_FULL_MMH. A cell the model said nothing for is left out, never
 * drawn as dry or wet.
 */
export const RAIN_FIELD_FROM_MMH = 0.1
export const RAIN_FIELD_FULL_MMH = 4
export const RAIN_FIELD_MAX_ALPHA = 0.9
/*
 * SIMPLE-8d-0, 3b: LIGHT RAIN MUST SHOW. Phone 13 Dec: "Dry here · rain stays
 * west" over a map with no rain drawn. The bubble read the grid's wet cell; the
 * paint drew it at 0.24 alpha (0.3 x 0.8 for 0.1-1 mm), took a third more
 * off at an outer cell (the field's edge feather reached past the outer cell
 * centres) and composited that light blue over the faint white cloud, where it
 * read as cloud. Now any rain the bubble counts (RAIN_FROM_MMH, the same
 * 0.1 mm) starts at RAIN_FIELD_MIN_ALPHA, each cell's alpha is blended (not
 * its millimetres, which a threshold then cut to nothing between dry cells),
 * and the feather stays outside the outer cells' centres, so every wet cell
 * is drawn, at its own place, where the bubble says.
 */
export const RAIN_FIELD_MIN_ALPHA = 0.6
/** The tint: a light sky blue (map3r's forecast rain), distinct from every radar colour. */
export const RAIN_FIELD_RGB: readonly [number, number, number] = [96, 165, 230]
export function rainAlpha(mmh: number | null): number {
  if (mmh === null || !Number.isFinite(mmh) || mmh < RAIN_FIELD_FROM_MMH) return 0
  return RAIN_FIELD_MIN_ALPHA + (RAIN_FIELD_MAX_ALPHA - RAIN_FIELD_MIN_ALPHA) * Math.min(1, (mmh - RAIN_FIELD_FROM_MMH) / (RAIN_FIELD_FULL_MMH - RAIN_FIELD_FROM_MMH))
}
export function rainFieldPixels(grid: readonly (readonly (number | null)[])[], px = FIELD_PX, opacity = 1): Uint8ClampedArray {
  const rows = grid.length
  const cols = grid[0]?.length ?? 0
  const out = new Uint8ClampedArray(px * px * 4)
  if (rows === 0 || cols === 0) return out
  /* 3b: feathered only outside the outer cells' centres (half a cell), never across a wet cell the bubble reads. */
  const feather = 0.5 / Math.max(rows, cols)
  for (let y = 0; y < px; y += 1) {
    const gy = Math.min(rows - 1, Math.max(0, ((y + 0.5) / px) * rows - 0.5))
    const r0 = Math.floor(gy)
    const r1 = Math.min(rows - 1, r0 + 1)
    const fy = gy - r0
    for (let x = 0; x < px; x += 1) {
      const gx = Math.min(cols - 1, Math.max(0, ((x + 0.5) / px) * cols - 0.5))
      const c0 = Math.floor(gx)
      const c1 = Math.min(cols - 1, c0 + 1)
      const fx = gx - c0
      let sum = 0
      let wsum = 0
      for (const [r, c, w] of [
        [r0, c0, (1 - fx) * (1 - fy)],
        [r0, c1, fx * (1 - fy)],
        [r1, c0, (1 - fx) * fy],
        [r1, c1, fx * fy],
      ] as const) {
        const v = grid[r]?.[c] ?? null
        if (v === null || w === 0) continue
        /* 3b: each cell's own alpha, then blended: a lone wet cell is a soft spot at full strength, not thresholded away between dry ones. */
        sum += rainAlpha(v) * w
        wsum += w
      }
      const i = (y * px + x) * 4
      out[i] = RAIN_FIELD_RGB[0]
      out[i + 1] = RAIN_FIELD_RGB[1]
      out[i + 2] = RAIN_FIELD_RGB[2]
      out[i + 3] = Math.round((wsum === 0 ? 0 : sum / wsum) * edgeFeather(x, y, px, feather) * opacity * 255)
    }
  }
  return blurAlpha(out, px, BLUR_PASSES)
}

/*
 * SIMPLE-8d-2b, 1: THE RAIN LAYER DRAWS RAIN ONLY. It drew the cells' cloud
 * faint white under the rain (CLOUD_UNDER_RAIN, 0.4, SIMPLE-8c 3) so
 * grey-but-dry read apart from clear; that glow is gone (Jwilly, 21 Dec). The
 * Clouds layer keeps its round-feathered field (cloudFieldPixels).
 */
/** The forecast rain's one image: the cells' rain in blue, nothing for their cloud. Null: too few cells for a grid. */
export function forecastRainPicture(cells: readonly { at: { lat: number; lon: number }; rain?: number | null }[], px = FIELD_PX): { pixels: Uint8ClampedArray; corners: [[number, number], [number, number], [number, number], [number, number]] } | null {
  const rain = fieldGrid(cells.map((c) => ({ at: c.at, cover: c.rain ?? null })))
  return rain === null ? null : { pixels: rainFieldPixels(rain.grid, px), corners: rain.corners }
}
