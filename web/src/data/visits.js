import { listVisits } from './repository'

// 从 IndexedDB 读取真实足迹（V1-02 的 mock 已替换）
export function getVisits() {
  return listVisits()
}

export function visitsAsGeoJSON(visits) {
  return {
    type: 'FeatureCollection',
    features: visits.map((v) => ({
      type: 'Feature',
      id: v.id,
      geometry: { type: 'Point', coordinates: [v.lng, v.lat] },
      properties: {
        place_name: v.place_name,
        status: v.status,
        start_date: v.start_date,
        end_date: v.end_date,
      },
    })),
  }
}
