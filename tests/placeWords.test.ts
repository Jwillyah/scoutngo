/* SIMPLE-8d-1d, 5.4: a share card, the day sheet picture and Our record never carry a house number; the home header says "near [town]". */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { hasHouseNumber, headerPlace, publicPlaceName } from '../src/core/placeWords.ts'
import { shareText } from '../src/core/fieldReports.ts'
import { parseReverse } from '../src/lib/search.ts'

/* What Nominatim names a house's point: src/lib/search.ts parseReverse gives the number and the road. */
const ADDRESS = parseReverse({ address: { house_number: '412', road: 'Atlantic Avenue', city: 'Virginia Beach' } }) ?? ''

describe('a place name other people see', () => {
  it('the reverse geocode can name a house', () => {
    expect(ADDRESS).toBe('412 Atlantic Avenue, Virginia Beach')
    expect(hasHouseNumber(ADDRESS)).toBe(true)
  })
  it('a share shows the town, never the number', () => {
    expect(publicPlaceName(ADDRESS)).toBe('Virginia Beach')
    expect(publicPlaceName('412-B Atlantic Ave')).toBe('Atlantic Ave')
    expect(publicPlaceName('#12 Ocean Rd')).toBe('Ocean Rd')
    const line = shareText({ name: ADDRESS, at: Date.UTC(2026, 11, 20, 15), size: '2-3', rating: 'fun' } as never)
    expect(line).not.toMatch(/\b412\b/)
    expect(line.startsWith('Virginia Beach · ')).toBe(true)
  })
  it('a beach, a pier, a numbered street name pass as they are', () => {
    for (const n of ['1st St Jetty', '17th Street Surf Shop', 'Rudee Inlet, Virginia Beach', 'Nags Head Pier', 'Sandbridge']) {
      expect(hasHouseNumber(n), n).toBe(false)
      expect(publicPlaceName(n)).toBe(n)
    }
  })
  it('the home header: "near [town]", the street on tap', () => {
    expect(headerPlace(ADDRESS)).toEqual({ shown: 'near Virginia Beach', street: '412 Atlantic Avenue' })
    expect(headerPlace('Nags Head Pier')).toEqual({ shown: 'Nags Head Pier', street: null })
    const home = readFileSync('src/components/TileHome.tsx', 'utf8')
    expect(home).toContain('headerPlace(placeName)')
    expect(home).toMatch(/\{streetShown && headName\.street !== null \? headName\.street : headName\.shown\}/)
  })
  it('the share sites go through it', () => {
    expect(readFileSync('src/components/DaySheetPage.tsx', 'utf8')).toContain('sub: `${publicPlaceName(spot.name)}')
    expect(readFileSync('src/components/SpotsPanel.tsx', 'utf8')).toContain('title: publicPlaceName(plan.name)')
    expect(readFileSync('src/components/OurRecordPage.tsx', 'utf8')).toContain('file.spots.map(publicPlaceName)')
  })
})
