import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CallStrip, StepMeter } from './SkyStep.tsx'

/* Batch SIMPLE-6, H12: the step drawn on Sky › Sunset (src/components/SkyStep.tsx). */
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()

describe('the step under the Sky call', () => {
  it('five dots filled to the step, read out as "3 of 5", and "could go 2–4" when the models split', () => {
    const html = renderToStaticMarkup(<StepMeter read={{ call: 'Maybe', agree: 2, of: 5 }} />)
    expect(text(html)).toBe('●●●○○ could go 2–4')
    expect(html).toContain('aria-label="3 of 5"')
    expect(html).toContain('data-sky-step="3"')
  })
  it('no confidence line when the models agree', () => {
    expect(text(renderToStaticMarkup(<StepMeter read={{ call: 'Skip', agree: 0, of: 5 }} />))).toBe('●○○○○')
  })
  it('nothing at all with no call', () => {
    expect(renderToStaticMarkup(<StepMeter read={null} />)).toBe('')
  })
})

describe('the strip of what this phone showed', () => {
  it('each kept hour, then now', () => {
    const html = renderToStaticMarkup(<CallStrip cells={[{ label: '3p', step: 3, at: 1 }, { label: '4p', step: 3, at: 2 }, { label: 'now', step: 2, at: 3 }]} />)
    expect(text(html)).toBe('3p ●●●○○ 4p ●●●○○ now ●●○○○')
    expect(html).toContain('data-call-strip')
  })
  it('none kept: no strip', () => {
    expect(renderToStaticMarkup(<CallStrip cells={[]} />)).toBe('')
  })
})
