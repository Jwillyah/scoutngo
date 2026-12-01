import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * ONE MOON (Batch SIMPLE-4, 3.1): the screens that print the moon's rise and
 * set read src/core/moonPass.ts, not a calendar day's first rise and set.
 * src/core/moonPass.test.ts asserts the core functions; these two components
 * pick the moon inline, so their source is held here.
 */
describe('the Sky card and the Fish tile read the one moon', () => {
  for (const f of ['src/components/SkyCard.tsx', 'src/components/TileHome.tsx']) {
    it(f, () => {
      const src = readFileSync(f, 'utf8')
      expect(src).toMatch(/moonPass\(/)
      expect(src).not.toMatch(/moonTimesOnLocalDay\(/)
    })
  }
})
