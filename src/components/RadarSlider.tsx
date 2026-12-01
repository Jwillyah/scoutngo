import { useEffect } from 'react'
import { carried } from '../core/shooterStorm.ts'
import { stormOnMap } from '../core/lightning.ts'
import type { CellCall } from '../core/stormCells.ts'
import type { Strike } from '../core/lightning.ts'
import { formatClock } from '../core/timezone.ts'
import { frameAsk, frameWords, newestIndex, type RadarFrame } from '../core/radarFrames.ts'
import { showRadar } from '../lib/radarLayer.ts'
import { showGuide } from '../lib/useBestView.ts'

/*
 * THE RADAR MAP'S TIME SLIDER (Batch K, Section 6; Batch SIMPLE-4, Section
 * 2.2). One step per frame, each frame at its own time, said beside it.
 * The scans carry the lightning of their quarter hour; the nowcast after
 * them is a projection, said so, with the tracked cells carried straight
 * along their motion. Every step asks the map for a frame: it never asks
 * for no radar, which used to take the whole layer off on Play's first tick.
 */
/* The slider's drawing is a layer: the map is not jumped to it on every step. */
const layered = (fc: GeoJSON.FeatureCollection): GeoJSON.FeatureCollection => ({ ...fc, features: fc.features.map((f) => ({ ...f, properties: { ...f.properties, layer: true } })) })

export function RadarSlider({ frames, i, onStep, calls, strikes, timeZone, loading = null }: { frames: readonly RadarFrame[]; i: number; onStep: (i: number) => void; calls: readonly CellCall[]; strikes: readonly Strike[]; timeZone: string; loading?: string | null }) {
  const frame = frames[Math.max(0, Math.min(frames.length - 1, i))]
  const ask = frameAsk(frames, i)
  const at = ask?.at.getTime() ?? frame.at.getTime()
  const m = ask?.minutes ?? 0
  const nowcast = ask?.projected === true
  useEffect(() => {
    const t = new Date(at)
    showRadar(t)
    if (!nowcast) {
      showGuide(layered(stormOnMap(strikes.filter((s) => s.frame.getTime() <= at + 15 * 60_000), m === 0 ? calls : [], t)))
    } else {
      const moved = calls.filter((c) => c.towardDeg !== null || c.over).map((c) => ({ ...c, at: carried(c, m) }))
      showGuide(layered(stormOnMap([], moved, t)))
    }
  }, [at]) // eslint-disable-line react-hooks/exhaustive-deps
  /* The radar stays on when the card goes: the layer is the Features sheet's to turn off (Batch K addendum, D). */
  const first = frames[0].at.getTime()
  const span = Math.max(1, frames[frames.length - 1].at.getTime() - first)
  const newest = frames[newestIndex(frames)]
  const ends: [number, string][] = [[first, `−${Math.round((newest.at.getTime() - first) / 3_600_000)} h`], [newest.at.getTime(), 'latest']]
  const last = frames[frames.length - 1]
  if (last.kind === 'nowcast') ends.push([last.at.getTime(), `+${Math.round((last.at.getTime() - newest.at.getTime()) / 60_000)} min`])
  return (
    <div className="rslide">
      <p className={`rslide__when num${nowcast ? ' rslide__when--proj' : ''}`} data-radar-frame={frame.at.toISOString()} aria-live="polite">
        {formatClock(frame.at, timeZone)} · {frameWords(frames, i)}
        {loading === null ? null : <span className="rslide__loading"> · {loading}</span>}
      </p>
      <input className="rslide__range" type="range" min={0} max={frames.length - 1} step={1} value={i} aria-label="Rain time: the past two hours of radar, then the nowcast" onChange={(e) => onStep(Number(e.target.value))} />
      {/* Each label where its moment is on the bar. */}
      <p className="rslide__ends rslide__ends--placed" aria-hidden="true">
        {ends.map(([t, word]) => (
          <span key={word} style={{ left: `${((t - first) / span) * 100}%` }}>
            {word}
          </span>
        ))}
      </p>
    </div>
  )
}
