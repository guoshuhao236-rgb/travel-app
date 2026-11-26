// 统一足迹视图：足迹(visits) + 行程中"已到访"的日程(trip_items)
// 一处定义口径、多处消费，避免记录页/地图/列表各写一套合并逻辑导致数据不一致。
// 只做读取聚合，不往 visits 里复制行程数据：行程改了各处立刻跟着变，
// 也不会出现同一地点被复制成两条记录的问题。"想去"的日程始终不进足迹。
import { listVisits, listAllTripItems, listTrips } from './repository'

export const VISITED = '已到访'

function fromVisit(v) {
  return {
    key: 'v' + v.id,
    kind: 'visit',
    id: v.id,
    place_name: v.place_name || '',
    city: v.city || '',
    lat: v.lat,
    lng: v.lng,
    start_date: v.start_date || '',
    end_date: v.end_date || '',
    status: v.status || VISITED,
    type: v.type || '其他',
    tags: v.tags || [],
    notes: v.notes || '',
    cost: v.cost ?? null,
    trip_id: v.trip_id ?? null,
    tripName: '',
    href: `/visits/${v.id}`,
  }
}

function fromTripItem(it, tripNames) {
  return {
    key: 't' + it.id,
    kind: 'trip',
    id: it.id,
    place_name: it.place || it.activity || '未命名地点',
    city: it.city || '',
    lat: it.lat,
    lng: it.lng,
    start_date: it.day || '',
    end_date: '',
    status: VISITED,
    type: '其他',
    tags: [],
    notes: it.activity || '',
    cost: null,
    trip_id: it.trip_id,
    tripName: tripNames[it.trip_id] || '',
    href: `/trips/${it.trip_id}`,
    transport: it.transport || '',
    manual_km: it.manual_km ?? null,
    time: it.time || '',
  }
}

// 返回按开始日期倒序的足迹数组；行程"已到访"日程与手动补录足迹同构
export async function listFootprints() {
  const [visits, items, trips] = await Promise.all([
    listVisits(),
    listAllTripItems(),
    listTrips(),
  ])
  const tripNames = {}
  for (const t of trips) tripNames[t.id] = t.name
  const out = visits.map(fromVisit)
  for (const it of items) {
    if ((it.status || VISITED) !== VISITED) continue
    out.push(fromTripItem(it, tripNames))
  }
  return out.sort((a, b) => (b.start_date || '').localeCompare(a.start_date || ''))
}
