import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LINE_ICON_PX, LINE_ICON_STROKE_PX, LineIcon, type LineIconId } from './LineIcons.tsx'

const LINE_ICON_IDS: LineIconId[] = ['wind', 'wave', 'buoy', 'water', 'aperture', 'sunset', 'low', 'high', 'horizon', 'thermo', 'drop', 'drops', 'sun', 'eye', 'moon', 'gauge', 'averages']

/* SIMPLE-8, 3.2: one line icon set (src/components/LineIcons.tsx), 17 px at a 1.6 px stroke, the token's colour, decorative. */
describe('the line icons', () => {
  it('every icon: 17 px, a 1.6 px stroke at that size, no fill, currentColor, aria-hidden, drawn', () => {
    for (const id of LINE_ICON_IDS) {
      const h = renderToStaticMarkup(<LineIcon id={id} />)
      expect(h).toContain(`data-line-icon="${id}"`)
      expect(h).toContain(`width="${LINE_ICON_PX}" height="${LINE_ICON_PX}"`)
      expect(h).toContain('fill="none" stroke="currentColor"')
      expect(h).toContain('aria-hidden="true"')
      const sw = Number(/stroke-width="([^"]+)"/.exec(h)?.[1])
      expect((sw * LINE_ICON_PX) / 24).toBeCloseTo(LINE_ICON_STROKE_PX, 1)
      expect(h).toMatch(/<(path|circle)/)
    }
  })
})
