import type { PlanPosition } from '../core/shootPlan.ts'
import type { CameraPosition } from './plan.ts'

/*
 * THE PLAN'S POSITIONS ON THE BIG MAP (PLAN A SHOOT v2, 3; patch plan2-34).
 * The plan page works them out in code (src/core/planPositions.ts); "Open on
 * the big map ›" hands them to the planner as its own positions, marked
 * suggested, so the map draws the same numbered stands with their lenses. A
 * position with no lens (no kit) has nothing for the planner to draw a cone
 * with and is left off; the map then runs Suggest as before.
 *
 * The map works its own aim, light and cone from these coordinates (aimed at
 * the spot's pin, src/lib/plan.ts); nothing is carried over but where, which
 * lens and which focal length.
 */
const ROLE_SHOT: Record<string, string> = {
  lineup: 'The line-up: the pier end on the moon or the sun',
  long: 'The long lens on the moon or the sun',
  wide: 'The wide: the pier with the moon or the sun',
  mid: 'People at the waterline in front of the moon or the sun',
}

export function cameraPositions(placed: readonly PlanPosition[]): CameraPosition[] {
  return placed.flatMap((p) => {
    if (p.opticId === null || p.focalMm === null) return []
    const role = p.id.split('-').slice(1).join('-')
    return [
      {
        id: `plan-${p.id}`,
        number: p.n,
        at: { lat: p.at.lat, lon: p.at.lon },
        lensId: p.opticId,
        focalLength: p.focalMm,
        shot: ROLE_SHOT[role] ?? `Position ${p.n} from the plan`,
        risk: '',
        angleRationale: 'Placed in code from the pier, the moon or the sun, and the kit.',
        coversShot: null,
        platform: 'ground',
        shotType: 'framed',
        yawDegrees: 0,
        altitudeFeet: 0,
        moved: false,
        origin: 'suggested',
      },
    ]
  })
}
