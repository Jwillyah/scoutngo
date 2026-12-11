import { useCallback, useLayoutEffect, useMemo, useRef } from 'react'
import { homePlans, type Spot } from './spots.ts'

/*
 * SIMPLE-8b 1.3: THE HOME'S DOOR INTO THE PLANNER IN SHOOT MODE, AND YOUR PLANS.
 *
 * Its props are made here, stable from render to render: the list only when the
 * saved spots change, the two taps once. Written inline in App (a new array and
 * two new closures on every render of a 3,500-line component), the Weather tile's
 * tap painted its page ~30 ms later at 4x CPU, its longest task 100 -> 150 ms
 * (tap paint, 10 Dec; scripts/audit-tap-paint.mjs).
 */
export interface HomePlanDoor {
  onPlanShoot: () => void
  plans: { id: string; name: string; meta: string }[]
  onOpenPlan: (id: string) => void
}

export function useHomePlanDoor(spots: readonly Spot[], open: { planShoot: () => void; openPlan: (spot: Spot) => void }): HomePlanDoor {
  const latest = useRef({ spots, open })
  useLayoutEffect(() => {
    latest.current = { spots, open }
  })
  const plans = useMemo(() => homePlans(spots), [spots])
  const onPlanShoot = useCallback(() => latest.current.open.planShoot(), [])
  const onOpenPlan = useCallback((id: string) => {
    const spot = latest.current.spots.find((sp) => sp.id === id)
    if (spot !== undefined) latest.current.open.openPlan(spot)
  }, [])
  return useMemo(() => ({ onPlanShoot, plans, onOpenPlan }), [onPlanShoot, plans, onOpenPlan])
}
