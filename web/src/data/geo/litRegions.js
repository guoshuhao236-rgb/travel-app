// 足迹点亮地图：把足迹坐标匹配到国家 / 中国省份，返回需要点亮的区域名集合。
// 注意坐标系：足迹存的是 GCJ-02（腾讯瓦片），世界国家 GeoJSON 是 WGS84，
// 中国省份 GeoJSON（阿里 DataV）是 GCJ-02。匹配世界国家前需把足迹转回 WGS84。

import worldCountries from './world-countries.json'
import chinaProvinces from './china-provinces.json'
import { gcj02ToWgs84 } from '../../map/coord'

// 射线法：判断点 [lng, lat] 是否在单个环内
function pointInRing(lng, lat, ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside
    }
  }
  return inside
}

// 判断点是否在 geometry（Polygon / MultiPolygon）内；Polygon 的洞（第二个及以后的环）需排除
function pointInGeometry(lng, lat, geometry) {
  if (!geometry) return false
  const polygons = geometry.type === 'Polygon'
    ? [geometry.coordinates]
    : geometry.type === 'MultiPolygon'
      ? geometry.coordinates
      : []
  for (const rings of polygons) {
    if (!rings.length) continue
    if (!pointInRing(lng, lat, rings[0])) continue
    let inHole = false
    for (let h = 1; h < rings.length; h += 1) {
      if (pointInRing(lng, lat, rings[h])) {
        inHole = true
        break
      }
    }
    if (!inHole) return true
  }
  return false
}

// 中国英文名 → 中文名（用于把世界国家里的 China 排除，改用省份点亮）
const CHINA_NAMES = new Set(['China', 'People\'s Republic of China', '中国'])

/**
 * @param {Array<{lat:number,lng:number}>} footprints 足迹列表（GCJ-02）
 * @returns {{countries:Set<string>, provinces:Set<string>, matched:number}}
 */
export function computeLitRegions(footprints) {
  const countries = new Set()
  const provinces = new Set()
  let matched = 0

  for (const fp of footprints) {
    if (typeof fp.lat !== 'number' || typeof fp.lng !== 'number') continue

    // 先判断是否在中国境内（省份数据为 GCJ-02，直接用）
    let inChina = false
    for (const f of chinaProvinces.features) {
      if (pointInGeometry(fp.lng, fp.lat, f.geometry)) {
        const name = f.properties.name
        if (name && name !== '中国') {
          provinces.add(name)
          matched += 1
          inChina = true
          break
        }
      }
    }
    if (inChina) continue

    // 不在中国：转回 WGS84 后匹配世界国家
    const [wLng, wLat] = gcj02ToWgs84(fp.lng, fp.lat)
    for (const f of worldCountries.features) {
      const name = f.properties.name
      if (CHINA_NAMES.has(name)) continue
      if (pointInGeometry(wLng, wLat, f.geometry)) {
        countries.add(name)
        matched += 1
        break
      }
    }
  }

  return { countries, provinces, matched }
}

export { worldCountries, chinaProvinces }
