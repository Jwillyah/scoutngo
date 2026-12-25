/**
 * A sunrise or sunset's slot in an hourly strip: the sun on the horizon, an arrow up or down. One icon for Home's
 * weather strip and the Weather page's hourly row (SIMPLE-8d-2i, 8: the Weather page drew a full sun at 4:52 PM in an
 * overcast, rainy row).
 */
export function SunSlotIcon({ rising, className = 'hwtile__icon hwtile__icon--sun' }: { rising: boolean; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" data-sun-slot={rising ? 'rise' : 'set'}>
      <path d="M6 17a6 6 0 0 1 12 0" />
      <path d="M3 17h18" />
      <path d={rising ? 'M12 4v6M9.5 6.5L12 4l2.5 2.5' : 'M12 4v6M9.5 7.5L12 10l2.5-2.5'} />
    </svg>
  )
}
