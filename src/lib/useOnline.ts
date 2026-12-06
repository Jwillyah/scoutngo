import { useEffect, useState } from 'react'
import { offlineForSure } from './connectivity.ts'
import { isOnline, onConnectivity } from './netState.ts'

/**
 * Whether there is a connection, as the venue bar's quiet mark shows it.
 *
 * NOT navigator.onLine ALONE, and not the last request either: see
 * src/lib/connectivity.ts. Offline is the app's own origin failing a check
 * twice; one source refusing says nothing about the others, and the first
 * success anywhere clears it.
 */
export function useOnline(): boolean {
  const [online, setOnline] = useState(isOnline)
  useEffect(() => onConnectivity(setOnline), [])
  return online
}

const deviceOnline = (): boolean => typeof navigator === 'undefined' || navigator.onLine !== false

/**
 * Whether the HOME may say it is online (Addendum 5, F1): offline only when the
 * phone says so AND the app's own check failed (src/lib/connectivity.ts
 * offlineForSure). Redrawn on the check's changes and on the phone's own
 * online/offline events. Other screens keep useOnline: the map on a mountain
 * (radio on, nothing answering) still says its offline line.
 */
export function useHomeOnline(): boolean {
  const checkOk = useOnline()
  const [device, setDevice] = useState(deviceOnline)
  useEffect(() => {
    const on = () => setDevice(deviceOnline())
    window.addEventListener('online', on)
    window.addEventListener('offline', on)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', on)
    }
  }, [])
  return !offlineForSure(!checkOk, device)
}
