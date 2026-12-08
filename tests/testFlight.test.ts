import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DRONE_FLY_LABS_ONLY } from '../src/config/flags.ts'
import { flyDoor } from '../src/core/dronePage.ts'

/*
 * SIMPLE-5 addendum 3, D2: "a Test flight button on Drone › Preflight (the
 * existing Fly view, not a new feature) … Show the button and let the guard
 * decide per device." The door was "Plan the flight", only while Labs was on,
 * so an iPhone (Labs off by default) never saw it.
 */
describe('D2 · Test flight on Drone › Preflight', () => {
  it('the old door’s flag is off', () => {
    expect(DRONE_FLY_LABS_ONLY).toBe(false)
  })

  it('"Test flight" on every phone, Labs on or off', () => {
    expect(flyDoor(true, false)?.label).toBe('Test flight')
    expect(flyDoor(false, false)?.label).toBe('Test flight')
    expect(flyDoor(false, false)?.note).toMatch(/off on this phone/)
  })

  it('the old door with its flag: "Plan the flight", only with Labs on', () => {
    expect(flyDoor(true, true)?.label).toBe('Plan the flight')
    expect(flyDoor(false, true)).toBeNull()
  })

  it('the Drone page draws the door from flyDoor in both layouts, not from Labs', () => {
    const src = readFileSync('src/components/DronePage.tsx', 'utf8')
    expect(src).toContain('const door = flyDoor(labs3D, DRONE_FLY_LABS_ONLY)')
    expect(src.match(/data-test-flight/g)?.length).toBe(2)
    expect(src).not.toMatch(/isPf && labs3D \?/)
  })

  it('the tap goes to startFly, whose guards decide: Labs off says so, a failed phone gets the memory card, no WebGL 2 says so', () => {
    const src = readFileSync('src/components/PlanMode.tsx', 'utf8')
    expect(src).toMatch(/setPendingFly\(false\)[\s\S]{0,400}if \(labs3D \|\| !DRONE_FLY_LABS_ONLY\) startFly\(false\)/)
    expect(src).toMatch(/const startFly = \(record: boolean\) => \{[\s\S]{0,200}if \(no3D\(\(\) => startFly\(record\)\)\) return/)
    expect(src).toMatch(/const no3D = [\s\S]{0,200}setThreeDNote\(LABS_OFF_NOTE\)[\s\S]{0,200}readFailed3D\(\)[\s\S]{0,200}setMemoryCard/)
  })
})
