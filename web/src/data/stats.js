const EARTH_RADIUS_KM = 6371

function toRad(deg) {
  return (deg * Math.PI) / 180
}

// 球面距离（km），用于相邻打卡点里程估算
export function haversineKm(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a))
}

function hasCoords(it) {
  return typeof it.lat === 'number' && typeof it.lng === 'number'
}

// items 需按行程顺序（day/time）排好；里程为相邻有坐标点的球面距离之和
export function computeTripStats(items) {
  const cities = new Set()
  let pointCount = 0
  let distanceKm = 0
  const days = new Set()
  let prev = null

  for (const it of items) {
    pointCount += 1
    if (it.city && it.city.trim()) cities.add(it.city.trim())
    if (it.day) days.add(it.day)
    if (hasCoords(it)) {
      if (prev) {
        distanceKm += typeof it.manual_km === 'number' ? it.manual_km : haversineKm(prev.lat, prev.lng, it.lat, it.lng)
      }
      prev = it
    }
  }

  const sortedDays = [...days].sort()
  let travelDays = 0
  if (sortedDays.length) {
    const first = new Date(sortedDays[0])
    const last = new Date(sortedDays[sortedDays.length - 1])
    travelDays = Math.round((last - first) / 86400000) + 1
  }

  return { cityCount: cities.size, pointCount, travelDays, distanceKm }
}

export function formatDistance(km) {
  if (km >= 100) return `${Math.round(km)} km`
  return `${km.toFixed(1)} km`
}
