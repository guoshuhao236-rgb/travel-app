// 免 Key 地理编码：Photon（komoot 托管的开源 OSM 数据服务），输入/输出坐标均为 WGS-84。
// 调用方负责 GCJ-02 <-> WGS-84 转换（见 coord.js）。失败/无结果返回 null，由调用方提示。
const BASE = 'https://photon.komoot.io'
const TIMEOUT_MS = 6000

async function getJSON(url) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, { signal: ctrl.signal })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

// 坐标 -> 地址（地点 + 城市）。lng/lat 为 WGS-84。
export async function reverseGeocode(lng, lat) {
  const data = await getJSON(`${BASE}/reverse?lon=${lng}&lat=${lat}&limit=1`)
  const p = data?.features?.[0]?.properties
  if (!p) return null
  const city = p.city || (p.type === 'city' ? p.name : '') || p.state || ''
  const place = (p.type === 'city' ? '' : p.name) || p.district || p.locality || ''
  if (!place && !city) return null
  return { place, city }
}

// 地址 -> 坐标（WGS-84 [lng, lat]）。无结果返回 null。
export async function forwardGeocode(query) {
  const data = await getJSON(`${BASE}/api/?q=${encodeURIComponent(query)}&limit=1`)
  const coords = data?.features?.[0]?.geometry?.coordinates
  if (!Array.isArray(coords) || coords.length < 2) return null
  return { lng: coords[0], lat: coords[1] }
}