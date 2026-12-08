import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CreditsBody } from './CreditsPage.tsx'
import { HowPage } from './HowPage.tsx'

/* Batch SIMPLE-7, S2.7: the How page and Data & credits as drawn, no file path in them (the same pattern as tests/noPathsInUserText.test.ts, which reads every string in src). */
const PATH_LIKE = /(?<![/\w.-])(?:src|tests|scripts|api|public|docs)\/[\w./-]*|\b[\w-]+\.(?:tsx?|mjs)\b/
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('no file paths on the How page or Data & credits (S2.7)', () => {
  it('the pattern sees the 7 Dec leak', () => {
    expect(PATH_LIKE.test('The wind: the same forecast (src/core/nowcast.ts).')).toBe(true)
  })
  it('the How page and Data & credits, as drawn', () => {
    const how = text(renderToStaticMarkup(<HowPage onBack={() => {}} />))
    expect(how).toContain('Sun azimuth and altitude')
    expect(how).not.toMatch(PATH_LIKE)
    const credits = text(renderToStaticMarkup(<CreditsBody />))
    expect(credits).toContain('without warranty')
    expect(credits).not.toMatch(PATH_LIKE)
  })
})
