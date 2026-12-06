import { describe, expect, it } from 'vitest'
import { OPTIC_TAG_MAX, opticTag } from './opticTag.ts'
import { TEST_KIT } from '../test/testKit.ts'

/*
 * THE SHIPPED KIT, SPELLED OUT. These are the tags that will actually appear
 * on the map, so they are asserted literally rather than by a rule: a rule
 * that produced "SIGMA 2" would pass a rule-shaped test.
 */
describe('the test kit shortens to something readable', () => {
  const EXPECTED: Record<string, string> = {
    '28-75mm f2.8': '28-75',
    '30mm prime': '30MM',
    '70-200mm f2.8': '70-200',
    '200-600mm': '200-600',
    '10-18mm f4': '10-18',
    'Mavic 3 Pro wide': 'MAVIC 3',
    'Mavic 3 Pro 70mm': 'MAVIC 3',
    'Mavic 3 Pro tele': 'MAVIC 3',
  }

  for (const [name, tag] of Object.entries(EXPECTED)) {
    it(`"${name}" becomes "${tag}"`, () => {
      expect(opticTag(name)).toBe(tag)
    })
  }

  /* Every optic in the kit really is covered above, so none goes untested. */
  it('covers the whole kit', () => {
    const names = [
      ...TEST_KIT.lenses.map((lens) => lens.name),
      ...TEST_KIT.drones.flatMap((drone) => drone.cameras.map((camera) => camera.name)),
    ]
    expect(names.sort()).toEqual(Object.keys(EXPECTED).sort())
  })
})

/*
 * THE FOCAL LENGTH DOES THE DISTINGUISHING, which is what makes it safe to
 * drop the words that would otherwise tell two optics apart. The plate shows
 * tag and focal together, so that pair has to be unique within a platform.
 */
describe('tag plus focal length is unambiguous', () => {
  const plate = (name: string, focal: number) => `${opticTag(name)} ${focal}`

  it('tells the two Sigmas apart', () => {
    expect(plate('28-75mm f2.8', 28)).not.toBe(plate('30mm prime', 30))
  })

  it('tells the aircraft cameras apart', () => {
    expect(plate('Mavic 3 Pro wide', 24)).toBe('MAVIC 3 24')
    expect(plate('Mavic 3 Pro 70mm', 70)).toBe('MAVIC 3 70')
  })

  /* SIMPLE-5 G1: the generic list names lenses by spec alone, "70-200mm f/2.8". */
  it('gives a spec-only name its range, never "70-200M"', () => {
    expect(opticTag('70-200mm f/2.8')).toBe('70-200')
    expect(opticTag('100-400mm f/4.5-5.6')).toBe('100-400')
    expect(opticTag('10-18mm f/4 (APS-C)')).toBe('10-18')
    expect(opticTag('35mm f/1.8')).toBe('35MM')
    expect(opticTag('Sigma 28-75 f2.8')).toBe('SIGMA')
  })

  it('keeps every shipped optic distinct on its own platform', () => {
    const ground = TEST_KIT.lenses.map((lens) => plate(lens.name, lens.minFocalLength))
    const air = TEST_KIT.drones.flatMap((drone) =>
      drone.cameras.map((camera) => plate(camera.name, camera.equiv35)),
    )
    expect(new Set(ground).size).toBe(ground.length)
    expect(new Set(air).size).toBe(air.length)
  })
})

describe('it stays short enough for the map', () => {
  it('never exceeds the cap', () => {
    for (const name of ['Canon RF 100-500mm f4.5-7.1 L IS USM', 'Averyverylongbrandname']) {
      expect(opticTag(name).length).toBeLessThanOrEqual(OPTIC_TAG_MAX)
    }
  })

  /* The cap is doing something: a long name really is being cut. */
  it('cuts a long name rather than passing it through', () => {
    expect(opticTag('Averyverylongbrandname')).not.toBe('AVERYVERYLONGBRANDNAME')
    expect(opticTag('Averyverylongbrandname')).toBe('AVERYVE')
  })
})

describe('it invents nothing', () => {
  /* An unnamed optic gets an empty tag, not a made-up one. */
  it('gives an empty name an empty tag', () => {
    expect(opticTag('')).toBe('')
    expect(opticTag('   ')).toBe('')
  })

  /* A name that is nothing BUT a focal length has no brand to show. */
  it('does not fabricate a brand from a bare focal length', () => {
    expect(opticTag('50mm')).toBe('50MM')
  })

  it('keeps a single-word name whole', () => {
    expect(opticTag('Laowa')).toBe('LAOWA')
  })
})
