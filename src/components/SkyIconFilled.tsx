import type { ReactNode } from 'react'
import type { SkyIcon as HourIcon } from '../core/homeDay.ts'
import type { SkyIcon as DayIcon } from '../core/weatherWords.ts'

/*
 * THE GLASS PAGE'S SKY ICONS, FILLED (SIMPLE-8, 3.1 and 4.3). 8 Dec 10:12 PM
 * and 9 Dec 7:25 AM: the Weather page's hour strip drew the home's line
 * icons (src/components/SkyIconSvg.tsx) with no fill or stroke of their own,
 * so the browser filled them black, on navy: the clouds could not be seen.
 * These are Apple's kind: a yellow sun, a white cloud, blue rain, a white
 * moon, each part filled in its own colour (src/styles/weather-glass.css
 * .skyfill__*, colours from src/styles/tokens.css). The hour strip and the
 * 7 days both draw them. Decorative: the words beside them carry the sky.
 */
type Icon = HourIcon | DayIcon

const CLOUD = 'M6.5 18h11a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.6 1.3A3.4 3.4 0 0 0 6.5 18z'
const CLOUD_HIGH = 'M6.5 14h11a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.6 1.3A3.4 3.4 0 0 0 6.5 14z'
const RAYS = 'M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8'

const PARTS: Record<Icon, ReactNode> = {
  sun: (
    <>
      <circle className="skyfill__sun" cx="12" cy="12" r="4.6" />
      <path className="skyfill__ray" d={RAYS} />
    </>
  ),
  moon: <path className="skyfill__moon" d="M15 4a8 8 0 1 0 5 14A7 7 0 0 1 15 4z" />,
  partly: (
    <>
      <circle className="skyfill__sun" cx="9" cy="9" r="3.6" />
      <path className="skyfill__ray" d="M9 2.5v1.5M2.5 9H4M4.4 4.4l1 1M13.6 4.4l-1 1" />
      <path className="skyfill__cloud" d="M8 19.5h9.5a3.5 3.5 0 0 0 .3-7A5 5 0 0 0 8.5 13.5 3 3 0 0 0 8 19.5z" />
    </>
  ),
  part: (
    <>
      <circle className="skyfill__sun" cx="9" cy="9" r="3.6" />
      <path className="skyfill__ray" d="M9 2.5v1.5M2.5 9H4M4.4 4.4l1 1M13.6 4.4l-1 1" />
      <path className="skyfill__cloud" d="M8 19.5h9.5a3.5 3.5 0 0 0 .3-7A5 5 0 0 0 8.5 13.5 3 3 0 0 0 8 19.5z" />
    </>
  ),
  'partly-night': (
    <>
      <path className="skyfill__moon" d="M11 3a5 5 0 0 0 4 7.8A5 5 0 0 1 11 3z" />
      <path className="skyfill__cloud" d="M7 19.5h9.5a3.5 3.5 0 0 0 .3-7A5 5 0 0 0 7.5 13.5 3 3 0 0 0 7 19.5z" />
    </>
  ),
  cloud: <path className="skyfill__cloud" d={CLOUD} />,
  fog: <path className="skyfill__ray skyfill__fog" d="M4 9h16M3 13h18M5 17h14" />,
  drizzle: (
    <>
      <path className="skyfill__cloud" d={CLOUD_HIGH} />
      <path className="skyfill__rain" d="M9 17.5v1.2M13 17.5v1.2M17 17.5v1.2" />
    </>
  ),
  rain: (
    <>
      <path className="skyfill__cloud" d={CLOUD_HIGH} />
      <path className="skyfill__rain" d="M8.5 16.5l-1 3M12.5 16.5l-1 3M16.5 16.5l-1 3" />
    </>
  ),
  snow: (
    <>
      <path className="skyfill__cloud" d={CLOUD_HIGH} />
      <path className="skyfill__snow" d="M9 18h.01M13 18h.01M17 18h.01M11 21h.01M15 21h.01" />
    </>
  ),
  storm: (
    <>
      <path className="skyfill__cloud" d={CLOUD_HIGH} />
      <path className="skyfill__bolt" d="M12.5 14l-3 4.5h3l-2 4 5-5.5h-3l1.5-3z" />
    </>
  ),
}

export function SkyIconFilled({ icon, className }: { icon: Icon; className: string }) {
  return (
    <svg className={`skyfill ${className}`} viewBox="0 0 24 24" aria-hidden="true" data-sky-icon={icon}>
      {PARTS[icon]}
    </svg>
  )
}
