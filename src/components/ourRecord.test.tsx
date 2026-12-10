/*
 * SIMPLE-8, 4.2: "Our record", the public page's file and its honest words
 * (src/core/ourRecord.ts, src/lib/ourRecordData.ts, src/components/OurRecordPage.tsx).
 * The job that writes the file is not built (docs/our-record.md, open question 1).
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { OUR_RECORD_SCHEMA, recordView, RECORD_SECTIONS, validateOurRecord, type OurRecordFile } from '../core/ourRecord.ts'
import { fetchOurRecord, recordUrl } from '../lib/ourRecordData.ts'
import { OUR_RECORD_PAGE } from '../config/flags.ts'

vi.mock('./Page.tsx', () => ({ Page: ({ children }: { children: unknown }) => children }))
const { OurRecordPage } = await import('./OurRecordPage.tsx')

const FILE: OurRecordFile = {
  schema: OUR_RECORD_SCHEMA,
  region: 'midatl',
  generated: '2026-12-09T07:30:00Z',
  window: { from: '2026-11-10', to: '2026-12-09', days: 30 },
  spots: ['Virginia Beach', 'Sandbridge'],
  sections: [
    { id: 'tide', exact: { hits: 52, of: 60 }, oneStep: { hits: 59, of: 60 }, need: 30, unit: 'tides', days: ['hit', 'near', 'miss', null], misses: ['8 Dec · high called 6:12 AM · came 6:41 AM'] },
    { id: 'surf', exact: { hits: 7, of: 12 }, oneStep: { hits: 11, of: 12 }, need: 30, unit: 'days', days: [], misses: [] },
  ],
}

describe('Our record: the file', () => {
  it('a good file reads back; anything malformed is no file', () => {
    expect(validateOurRecord(JSON.parse(JSON.stringify(FILE)))?.sections.length).toBe(2)
    expect(validateOurRecord({ ...FILE, schema: 'other' })).toBeNull()
    expect(validateOurRecord({ ...FILE, sections: [{ ...FILE.sections[0], exact: { hits: 9, of: 3 } }] })).toBeNull()
    expect(validateOurRecord({ ...FILE, sections: [{ ...FILE.sections[0], id: 'vibes' }] })).toBeNull()
    expect(validateOurRecord(null)).toBeNull()
  })

  it('every section in order; a rate only with enough samples, with its count; a missing section is not scored', () => {
    const v = recordView(FILE)
    expect(v.map((s) => s.id)).toEqual([...RECORD_SECTIONS])
    expect(v.find((s) => s.id === 'tide')?.line).toBe('87% exact · 98% within one step · 60 tides')
    expect(v.find((s) => s.id === 'surf')?.line).toBe('12 of 30 days scored')
    expect(v.find((s) => s.id === 'fog')?.line).toBe('Not scored yet')
  })

  it('one fixed URL per region, nothing about the phone in it; a file that is not there is null', async () => {
    expect(recordUrl('midatl')).toBe('/record/v1/midatl/latest.json')
    const asked: string[] = []
    const f = vi.fn(async (u: string | URL | Request) => {
      asked.push(String(u))
      return new Response('Not found', { status: 404 })
    }) as unknown as typeof fetch
    expect(await fetchOurRecord('midatl', f)).toBeNull()
    expect(asked).toEqual(['/record/v1/midatl/latest.json'])
  })

  it('off until Jwilly places the job and the page', () => {
    expect(OUR_RECORD_PAGE).toBe(false)
  })
})

describe('Our record: the page', () => {
  it('no file: "No record yet", and no rate anywhere', () => {
    const html = renderToStaticMarkup(<OurRecordPage file={null} onClose={() => {}} />)
    expect(html).toContain('No record yet')
    expect(html).not.toMatch(/\d+%/)
    expect(html).not.toContain('data-record-section')
  })

  it('a file: each section, its line, its days and its latest misses', () => {
    const html = renderToStaticMarkup(<OurRecordPage file={FILE} onClose={() => {}} />)
    expect([...html.matchAll(/data-record-section="([a-z]+)"/g)].map((m) => m[1])).toEqual([...RECORD_SECTIONS])
    expect(html).toContain('87% exact')
    expect(html).toContain('12 of 30 days scored')
    expect(html).toContain('8 Dec · high called 6:12 AM · came 6:41 AM')
    expect(html.match(/rec__day--/g)?.length).toBe(4)
  })
})
