import { useCallback, useState } from 'react'
import { wgs84ToGcj02 } from './coord'

export const DEFAULT_CENTER = [120.155, 30.274] // 杭州，定位失败且无历史位置时的兜底
export const DEFAULT_ZOOM = 12

const LAST_LOCATION_KEY = 'last_location'
const TIMEOUT_MS = 8000

export function loadLastLocation() {
  try {
    const raw = localStorage.getItem(LAST_LOCATION_KEY)
    if (!raw) return null
    const { lng, lat } = JSON.parse(raw)
    if (typeof lng === 'number' && typeof lat === 'number') return [lng, lat]
    return null
  } catch {
    return null
  }
}

export function saveLastLocation(lng, lat) {
  localStorage.setItem(LAST_LOCATION_KEY, JSON.stringify({ lng, lat }))
}

// status: 'idle' | 'locating' | 'success' | 'fallback'
export function useGeolocation() {
  const [status, setStatus] = useState('idle')

  const locate = useCallback(
    () =>
      new Promise((resolve) => {
        if (!navigator.geolocation) {
          setStatus('fallback')
          resolve(null)
          return
        }
        setStatus('locating')
        let settled = false
        const finishFallback = () => {
          if (settled) return
          settled = true
          setStatus('fallback')
          resolve(null)
        }
        const timer = setTimeout(finishFallback, TIMEOUT_MS + 1000)
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (settled) return
            settled = true
            clearTimeout(timer)
            const [longitude, latitude] = wgs84ToGcj02(pos.coords.longitude, pos.coords.latitude)
            saveLastLocation(longitude, latitude)
            setStatus('success')
            resolve([longitude, latitude])
          },
          () => {
            clearTimeout(timer)
            finishFallback()
          },
          { enableHighAccuracy: true, timeout: TIMEOUT_MS, maximumAge: 60000 },
        )
      }),
    [],
  )

  return { status, locate }
}
