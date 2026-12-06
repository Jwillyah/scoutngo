/*
 * The home's own surf and wind words for its spot, kept in memory for the
 * spot picker's live line (src/core/spotLiveLine.ts). Written by the home
 * (src/components/TileHome.tsx), read by "Where do you go?" / "Find a spot".
 * Nothing is fetched here and nothing leaves the phone.
 */
import type { HomeLine } from '../core/spotLiveLine.ts'

let held: HomeLine | null = null

export function keepHomeLine(line: HomeLine | null): void {
  held = line
}

export const heldHomeLine = (): HomeLine | null => held
