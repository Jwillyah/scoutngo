import { useId } from 'react'
import '../styles/brand.css'
import EYE_SVG from '../assets/brand/eye.svg?raw'
import { BRAND_INK, BRAND_TILES, EYE_SHARE, GLOSS, MASTER, SMALL_EYE_PX, SMALL_EYE_STROKE, TILE_RADIUS, eyeParts, eyeTransform, type BrandVariant } from '../lib/brandMark.ts'

/*
 * THE MARK (batch BRAND): the white eye on the orange tile, or the eye alone.
 * One component everywhere the app shows its logo; the eye is read out of the
 * one master, src/assets/brand/eye.svg, and the tile from src/lib/brandMark.ts,
 * the same numbers scripts/make-icons.mjs paints the Home Screen icon from.
 * Decoration: the name next to it, or the page, says what it is.
 */
const EYE = eyeParts(EYE_SVG)

export function BrandMark({ size = 40, variant = 'orange', className }: { size?: number; variant?: BrandVariant; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const tile = variant === 'orange' || variant === 'blue' ? BRAND_TILES[variant] : null
  const ink = variant === 'navy' ? BRAND_INK.navy : BRAND_INK.white
  const small = size < SMALL_EYE_PX
  return (
    <svg className={['brandmark', className].filter(Boolean).join(' ')} width={size} height={size} viewBox={`0 0 ${MASTER} ${MASTER}`} aria-hidden="true" focusable="false">
      {tile ? (
        <>
          <defs>
            <linearGradient id={`${id}t`} x1="0.1" y1="0" x2="0.9" y2="1">
              <stop offset="0" stopColor={tile.light} />
              <stop offset="0.5" stopColor={tile.middle} />
              <stop offset="1" stopColor={tile.dark} />
            </linearGradient>
            <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity={GLOSS.top} />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width={MASTER} height={MASTER} rx={TILE_RADIUS} fill={`url(#${id}t)`} />
          <rect x={GLOSS.x} y={GLOSS.y} width={GLOSS.w} height={GLOSS.h} rx={GLOSS.rx} fill={`url(#${id}g)`} />
        </>
      ) : null}
      <g transform={eyeTransform(tile ? EYE_SHARE : 1)} fill={ink}>
        {EYE.curves.map((d) => (
          <path key={d} d={d} {...(small ? { stroke: ink, strokeWidth: SMALL_EYE_STROKE, strokeLinejoin: 'round' as const } : {})} />
        ))}
        <circle cx={EYE.dot.cx} cy={EYE.dot.cy} r={EYE.dot.r} />
      </g>
    </svg>
  )
}
