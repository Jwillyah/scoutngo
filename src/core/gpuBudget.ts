/*
 * WHAT THE 3D VIEW PUTS ON THE GPU, BY OUR OWN COUNT (Batch FIX, Section
 * 0.3). WebKit tells a page nothing about its memory, so the app adds up what
 * it creates: every texture (4 bytes a pixel, a third more with mipmaps),
 * every geometry's buffers, the shadow map, and the canvas's own drawing
 * buffer (colour and depth, times the antialias samples). It is a lower
 * bound: the driver's own overhead is not counted. Settings › Debug shows it
 * as "3D memory 82 MB of 150"; src/core/lite3d.ts holds the cap.
 */
export interface GpuTexture {
  width: number
  height: number
  mipmaps: boolean
}

export interface GpuCount {
  textures: readonly GpuTexture[]
  /** Byte lengths of every vertex attribute and index buffer. */
  buffers: readonly number[]
  /** The shadow map's side in pixels, or 0 with shadows off. */
  shadowPx: number
  /** The canvas: CSS pixels, the pixel ratio, and the antialias samples (1 without). */
  canvas: { width: number; height: number; dpr: number; samples: number }
}

export const MB = 1e6

export const textureBytes = (t: GpuTexture): number => Math.round(Math.max(0, t.width) * Math.max(0, t.height) * 4 * (t.mipmaps ? 4 / 3 : 1))

/** The drawing buffer: RGBA colour plus a 4-byte depth-stencil, per sample, plus the resolved colour when antialiased. */
export function canvasBytes(c: GpuCount['canvas']): number {
  const px = Math.round(c.width * c.dpr) * Math.round(c.height * c.dpr)
  const samples = Math.max(1, c.samples)
  return px * 8 * samples + (samples > 1 ? px * 4 : 0)
}

export function gpuBytes(c: GpuCount): number {
  const tex = c.textures.reduce((sum, t) => sum + textureBytes(t), 0)
  const buf = c.buffers.reduce((sum, b) => sum + Math.max(0, b), 0)
  /* A depth shadow map: 4 bytes a texel. */
  const shadow = c.shadowPx * c.shadowPx * 4
  return tex + buf + shadow + canvasBytes(c.canvas)
}

/** "3D memory 82 MB of 150", or with no cap (not an iPhone) "3D memory 82 MB". */
export function memoryLine(bytes: number, capBytes: number | null): string {
  const mb = Math.round(bytes / MB)
  return capBytes === null ? `3D memory ${mb} MB` : `3D memory ${mb} MB of ${Math.round(capBytes / MB)}`
}

/** Over the cap? Never with no cap. */
export const overBudget = (bytes: number, capBytes: number | null): boolean => capBytes !== null && bytes > capBytes

/*
 * THE BUDGET IS A WALL, NOT A HINT (Batch SIMPLE-4, Section 0). Over the cap
 * the view used to drop its pixel ratio and carry on, whatever the count did
 * next. Now: over once, it shrinks (pixel ratio 1, the fine square gone);
 * still over at the next count, it stops, and says so ("3D needs more memory
 * than this phone allows"). Never over with no cap (not an iPhone).
 */
export type BudgetStep = 'ok' | 'shrink' | 'stop'
export const budgetStep = (bytes: number, capBytes: number | null, shrunk: boolean): BudgetStep => (!overBudget(bytes, capBytes) ? 'ok' : shrunk ? 'stop' : 'shrink')

/** A mid or far ring tile's picture, pixels a side (src/three/world/ground.ts). */
export const RING_TILE_PX = 256

/**
 * The least a view can be opened with, by the same count: every ring tile's
 * picture, the near picture (mipmapped), and the canvas at pixel ratio 1 with
 * 4x antialiasing. If that is over the cap the view would go over however it
 * shrank, so it is not opened at all.
 */
export function floorBytes(f: { ringTiles: number; nearPx: number; width: number; height: number }): number {
  const ring = Math.max(0, f.ringTiles) * textureBytes({ width: RING_TILE_PX, height: RING_TILE_PX, mipmaps: true })
  const near = textureBytes({ width: f.nearPx, height: f.nearPx, mipmaps: true })
  return ring + near + canvasBytes({ width: f.width, height: f.height, dpr: 1, samples: 4 })
}
