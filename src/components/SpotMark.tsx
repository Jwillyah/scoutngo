import { spotMarkSvg } from '../core/spotMark.ts'

/*
 * THE SPOT'S MARK IN AN SVG (SIMPLE-8c, 8): the planner's and the Weather
 * map's dot and ring (src/core/spotMark.ts), centred on (x, y). It replaced
 * Color tonight's blue square.
 */
export function SpotMark({ x, y, className = 'spotmark' }: { x: number; y: number; className?: string }) {
  const s = spotMarkSvg()
  return (
    <g className={className} transform={`translate(${x} ${y})`} data-spot-mark aria-hidden="true">
      <rect className="spotmark__edge" x={s.edge.x} y={s.edge.y} width={s.edge.w} height={s.edge.w} rx={s.edge.rx} strokeWidth={s.edge.stroke} />
      <rect className="spotmark__ring" x={s.ring.x} y={s.ring.y} width={s.ring.w} height={s.ring.w} rx={s.ring.rx} strokeWidth={s.ring.stroke} />
      <circle className="spotmark__dot" r={s.dot.r} />
    </g>
  )
}
