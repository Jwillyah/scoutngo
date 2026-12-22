import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/*
 * SIMPLE-8d-2c, 1: the one surface audit measured the shoot card on this
 * machine's clock, and the card says different things at different hours,
 * so the same commit read 1610 px at 16:55 and 1743 px (over its 1688 px
 * limit) at 08:22. An audit whose verdict depends on the hour it runs is
 * shape B in docs/failure-modes.md. Each audit named here measures something
 * that moves with the hour, so it sets the page's clock before it loads the
 * app (scripts/daytimeClock.mjs).
 */
const ROOT = join(__dirname, '..')
const PINNED = ['scripts/audit-surface.mjs', 'scripts/audit-offline.mjs']

describe('audits that measure time-dependent cards run on a fixed page clock', () => {
  for (const file of PINNED) {
    it(`${file} pins the clock before its first page load`, () => {
      const src = readFileSync(join(ROOT, file), 'utf8')
      const pin = src.indexOf('await pinDaytime(send')
      const firstLoad = src.search(/await load\(|Page\.navigate/)
      expect(pin, 'pinDaytime(send) is called').toBeGreaterThan(-1)
      expect(firstLoad, 'the audit loads a page').toBeGreaterThan(-1)
      expect(pin).toBeLessThan(firstLoad)
    })
  }
})
