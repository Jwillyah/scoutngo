import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import EYE_SVG from '../assets/brand/eye.svg?raw'
import { eyeParts, SMALL_EYE_PX, BRAND_TAGLINE } from '../lib/brandMark.ts'
import { BrandMark } from './BrandMark.tsx'
import { Wordmark } from './Wordmark.tsx'
import { Landing } from './Landing.tsx'
import { HowPage } from './HowPage.tsx'
import { AboutSheet } from './AboutSheet.tsx'

/* Batch BRAND: one <BrandMark>, one <Wordmark>, in every place the old pin or the text logo was. */
const eye = eyeParts(EYE_SVG)

describe('<BrandMark>', () => {
  it('draws the master eye on the orange tile', () => {
    const html = renderToStaticMarkup(<BrandMark size={64} />)
    for (const d of eye.curves) expect(html).toContain(d)
    expect(html).toContain('#e8620f')
    expect(html).toContain('aria-hidden="true"')
  })
  it('thickens the curves under the small size, and keeps the dot', () => {
    expect(renderToStaticMarkup(<BrandMark size={64} />)).not.toContain('stroke-width')
    const small = renderToStaticMarkup(<BrandMark size={SMALL_EYE_PX - 1} />)
    expect(small).toContain('stroke-width')
    expect(small).toContain('<circle')
  })
  it('the mark alone, white or navy, has no tile', () => {
    expect(renderToStaticMarkup(<BrandMark variant="white" />)).not.toContain('linearGradient')
    expect(renderToStaticMarkup(<BrandMark variant="navy" />)).toContain('fill="#09264d"')
  })
})

describe('<Wordmark>', () => {
  it('is "ScoutNGo", exact capitals, with "Go" in the brand orange class', () => {
    const html = renderToStaticMarkup(<Wordmark />)
    expect(html).toBe('<span class="wordmark">ScoutN<span class="wordmark__go">Go</span></span>')
  })
})

describe('where the mark shows', () => {
  it('the cover: the mark, the wordmark, the tagline', () => {
    const html = renderToStaticMarkup(<Landing onDismiss={() => {}} />)
    expect(html).toContain('class="brandmark"')
    expect(html).toContain('class="wordmark"')
    expect(html).toContain(BRAND_TAGLINE)
  })
  it('How it works and About', () => {
    for (const html of [renderToStaticMarkup(<HowPage onBack={() => {}} />), renderToStaticMarkup(<AboutSheet onHow={() => {}} />)]) {
      expect(html).toContain('class="brandmark"')
      expect(html).toContain('class="wordmark"')
    }
  })
})
