import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import 'leaflet.markercluster/dist/MarkerCluster.css'
import 'leaflet.markercluster/dist/MarkerCluster.Default.css'
import 'leaflet.markercluster'
import { loadLastLocation, saveLastLocation, DEFAULT_CENTER, DEFAULT_ZOOM } from '../map/useGeolocation'
import { tencentTileLayer, toLatLng } from '../map/tiles'
import { listFootprints } from '../data/footprints'
import { listTrips, getTrip, listTripItems } from '../data/repository'
import { haversineKm, formatDistance } from '../data/stats'
import TripRouteMap from '../components/TripRouteMap'
import GlobeIntro from '../components/GlobeIntro'

// 腾讯公开瓦片免 Key、国内直连；Leaflet 用 <img> 渲染，不依赖 WebGL。坐标为 GCJ-02。
// 首页总览只显示点位（聚合 + 类型图标），不画连线；连线仅在单趟行程路线图中出现。
const TYPE_ICON = { 景点: '🏞️', 美食: '🍜', 住宿: '🏨', 交通: '🚉', 其他: '📍' }
const CHINA_CENTER = [35.5, 105]
const CHINA_ZOOM = 4

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]),
  )
}

function hasCoords(v) {
  return typeof v.lat === 'number' && typeof v.lng === 'number'
}

function overviewStats(list) {
  const cities = new Set()
  const trips = new Set()
  const days = new Set()
  let pointCount = 0
  let distanceKm = 0
  for (const v of list) {
    pointCount += 1
    if (v.city && v.city.trim()) cities.add(v.city.trim())
    if (v.trip_id != null) trips.add(v.trip_id)
    if (v.start_date) days.add(v.start_date)
  }
  const dated = list.filter((v) => v.start_date && hasCoords(v)).sort((a, b) => a.start_date.localeCompare(b.start_date))
  let prev = null
  for (const v of dated) {
    if (prev) distanceKm += haversineKm(prev.lat, prev.lng, v.lat, v.lng)
    prev = v
  }
  return { cityCount: cities.size, pointCount, tripCount: trips.size, travelDays: days.size, distanceKm }
}

function typeIcon(v, highlight) {
  const dark = document.documentElement.classList.contains('dark')
  if (highlight) {
    const background = dark ? '#d4af37' : 'linear-gradient(135deg,#0ea5e9,#8b5cf6)'
    const border = dark ? '#f4ecdb' : '#fff'
    const color = dark ? '#1a1509' : '#fff'
    return L.divIcon({
      className: '',
      html:
        `<div style="width:30px;height:30px;border-radius:50%;background:${background};border:2px solid ${border};` +
        `box-shadow:0 2px 8px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;font-size:15px;color:${color}">★</div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
      popupAnchor: [0, -15],
    })
  }
  const emoji = TYPE_ICON[v.type] || '📍'
  const ring = dark ? '#d4af37' : v.status === '想去' ? '#f59e0b' : '#10b981'
  const background = dark ? '#16130d' : '#fff'
  const emojiFilter = dark ? 'filter:grayscale(1) brightness(1.6);' : ''
  return L.divIcon({
    className: '',
    html:
      `<div style="width:30px;height:30px;border-radius:50%;background:${background};border:2px solid ${ring};` +
      `box-shadow:0 1px 4px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;font-size:16px;${emojiFilter}">${emoji}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -15],
  })
}

function TripMode({ tripId }) {
  const navigate = useNavigate()
  const [trip, setTrip] = useState(null)
  const [items, setItems] = useState(null)

  useEffect(() => {
    let alive = true
    Promise.all([getTrip(tripId), listTripItems(tripId)]).then(([t, its]) => {
      if (!alive) return
      setTrip(t)
      setItems(its)
    })
    return () => { alive = false }
  }, [tripId])

  return (
    <div className="relative h-dvh w-full bg-[var(--bg-base)] md:h-full">
      {items ? (
        <TripRouteMap items={items} fullScreen />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-3">
          <span className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-[color:var(--accent)]" />
          <p className="text-sm text-ink-dim">加载路线中…</p>
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[1000] p-3">
        <div className="glass-panel pointer-events-auto inline-flex flex-wrap items-center gap-1.5 p-1.5">
          <button onClick={() => navigate(`/trips/${tripId}`)} className="btn btn-ghost btn-sm">
            ← 返回行程
          </button>
          <button onClick={() => navigate('/map')} className="btn btn-secondary btn-sm">
            总览地图
          </button>
          {trip && (
            <span className="chip self-center px-2.5 py-1.5">{trip.name} · 路线</span>
          )}
        </div>
      </div>
    </div>
  )
}

export default function MapPage() {
  const [searchParams] = useSearchParams()
  const tripId = searchParams.get('trip')
  return tripId ? <TripMode tripId={tripId} /> : <OverviewMap />
}

function OverviewMap() {
  const navigate = useNavigate()
  const location = useLocation()
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const clusterRef = useRef(null)
  const meMarkerRef = useRef(null)
  const pickRef = useRef(false)
  const highlightRef = useRef(false)

  const [footprints, setFootprints] = useState([])
  const [trips, setTrips] = useState([])
  const [showFilters, setShowFilters] = useState(false)
  const [year, setYear] = useState('')
  const [month, setMonth] = useState('')
  const [tripFilter, setTripFilter] = useState('')
  const [tagFilter, setTagFilter] = useState('')
  const [picking, setPicking] = useState(false)
  // 首屏地球只是遮罩：底下的 Leaflet 照常初始化，点击后立即撤掉，不做二次加载
  const [showGlobe, setShowGlobe] = useState(() => !location.state?.skipIntro)

  // 总览点位统一取自 data/footprints.js：足迹 + 行程"已到访"日程（"想去"不同步到地图）
  // 行程日程无坐标时不进地图统计，保持原有口径
  const points = useMemo(
    () => footprints.filter((f) => f.kind !== 'trip' || hasCoords(f)),
    [footprints],
  )

  const years = useMemo(() => {
    const set = new Set()
    for (const v of points) if (v.start_date) set.add(v.start_date.slice(0, 4))
    return [...set].sort().reverse()
  }, [points])

  const allTags = useMemo(() => {
    const set = new Set()
    for (const v of points) for (const t of v.tags || []) if (t) set.add(t)
    return [...set].sort()
  }, [points])

  const filtered = useMemo(() => {
    return points.filter((v) => {
      const d = v.start_date || ''
      if (year && d.slice(0, 4) !== year) return false
      if (month) {
        if (year ? d.slice(0, 7) !== `${year}-${month}` : d.slice(5, 7) !== month) return false
      }
      if (tripFilter && String(v.trip_id ?? '') !== tripFilter) return false
      if (tagFilter && !(v.tags || []).includes(tagFilter)) return false
      return true
    })
  }, [points, year, month, tripFilter, tagFilter])

  const filterActive = !!(year || month || tripFilter || tagFilter)
  const stats = useMemo(() => overviewStats(filtered), [filtered])
  const thisYear = String(new Date().getFullYear())
  const yearCount = useMemo(
    () => points.filter((v) => (v.start_date || '').startsWith(thisYear)).length,
    [points, thisYear],
  )

  function setMe(lng, lat, zoom) {
    const map = mapRef.current
    if (!map) return
    if (meMarkerRef.current) meMarkerRef.current.remove()
    const dark = document.documentElement.classList.contains('dark')
    meMarkerRef.current = L.circleMarker([lat, lng], {
      radius: 8,
      color: dark ? '#f4ecdb' : '#ffffff',
      weight: 3,
      fillColor: dark ? '#d4af37' : '#2563eb',
      fillOpacity: 1,
    }).addTo(map)
    if (zoom) map.setView([lat, lng], zoom)
    saveLastLocation(lng, lat)
  }

  function togglePick() {
    const next = !pickRef.current
    pickRef.current = next
    setPicking(next)
  }

  function fitView() {
    const map = mapRef.current
    const cluster = clusterRef.current
    if (!map || !cluster) return
    const bounds = cluster.getBounds()
    if (bounds.isValid()) {
      map.fitBounds(bounds, { paddingTopLeft: [30, 150], paddingBottomRight: [30, 90], maxZoom: 13 })
    }
  }

  function resetView() {
    const map = mapRef.current
    if (map) map.setView(CHINA_CENTER, CHINA_ZOOM)
  }

  function clearFilters() {
    setYear('')
    setMonth('')
    setTripFilter('')
    setTagFilter('')
  }

  useEffect(() => {
    const map = L.map(containerRef.current, {
      center: toLatLng(loadLastLocation() ?? DEFAULT_CENTER),
      zoom: DEFAULT_ZOOM,
      zoomControl: false,
      attributionControl: false,
    })
    mapRef.current = map
    L.control.zoom({ position: 'topright' }).addTo(map)
    tencentTileLayer().addTo(map)
    clusterRef.current = L.markerClusterGroup({
      maxClusterRadius: 50,
      showCoverageOnHover: false,
      iconCreateFunction: (cluster) => {
        const n = cluster.getChildCount()
        if (highlightRef.current) {
          return L.divIcon({
            className: '',
            html:
              `<div style="width:38px;height:38px;border-radius:50%;background:linear-gradient(135deg,#0ea5e9,#8b5cf6);border:2px solid #fff;` +
              `box-shadow:0 2px 8px rgba(15,60,100,.35);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:13px">${n}</div>`,
            iconSize: [38, 38],
            iconAnchor: [19, 19],
          })
        }
        const size = n < 10 ? 'small' : n < 100 ? 'medium' : 'large'
        return L.divIcon({
          className: 'marker-cluster marker-cluster-' + size,
          html: `<div><span>${n}</span></div>`,
          iconSize: [40, 40],
        })
      },
    }).addTo(map)

    map.on('click', (e) => {
      if (!pickRef.current) return
      setMe(e.latlng.lng, e.latlng.lat)
      pickRef.current = false
      setPicking(false)
    })

    Promise.all([listFootprints(), listTrips()]).then(([fs, ts]) => {
      setFootprints(fs)
      setTrips(ts)
    })

    return () => {
      map.remove()
      mapRef.current = null
      clusterRef.current = null
    }
  }, [])

  useEffect(() => {
    const cluster = clusterRef.current
    if (!cluster) return
    highlightRef.current = filterActive
    cluster.clearLayers()
    const markers = []
    for (const v of filtered) {
      if (!hasCoords(v)) continue
      const dateText = v.end_date ? `${v.start_date} ~ ${v.end_date}` : v.start_date || '未填日期'
      const tripName = v.tripName || ''
      const detailHref = v.kind === 'trip' ? `/trips/${v.trip_id}` : `/visits/${v.id}`
      const detailLabel = v.kind === 'trip' ? '查看行程 →' : '查看详情 →'
      const m = L.marker([v.lat, v.lng], { icon: typeIcon(v, filterActive) }).bindPopup(
        `<div style="font-size:13px;line-height:1.7;min-width:170px">` +
          `<strong>${esc(v.place_name)}</strong><br/>` +
          `${esc(v.type || '景点')} · ${esc(v.status)}<br/>` +
          `日期：${esc(dateText)}<br/>` +
          (tripName ? `行程：${esc(tripName)}<br/>` : '') +
          (v.city ? `城市：${esc(v.city)}<br/>` : '') +
          (v.notes ? `<span style="color:var(--text-faint)">${esc(v.notes)}</span><br/>` : '') +
          `<a href="${detailHref}" style="color:var(--accent)">${detailLabel}</a></div>`,
      )
      markers.push(m)
    }
    cluster.addLayers(markers)
    fitView()
  }, [filtered, filterActive])

  const btn = 'btn btn-ghost btn-sm'
  const selectCls = 'input px-2.5 py-1.5 text-xs'

  return (
    <div className="relative h-dvh w-full bg-[var(--bg-base)] md:h-full">
      <div ref={containerRef} className="absolute inset-0 z-0" />

      <div className="pointer-events-none absolute inset-x-0 top-0 z-[1000] flex flex-col gap-2 p-3">
        <div className="glass-panel pointer-events-auto flex flex-wrap items-center gap-1.5 p-1.5">
          <button onClick={() => navigate('/records')} className="btn btn-ghost btn-icon-sm" aria-label="返回" title="返回">
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <button onClick={() => navigate('/visits/new')} className="btn btn-primary btn-sm">
            + 补录
          </button>
          <button onClick={() => navigate('/records')} className={btn}>足迹列表</button>
          <button
            onClick={() => setShowFilters((s) => !s)}
            className={`btn btn-sm ${showFilters ? 'btn-active' : 'btn-ghost'}`}
          >
            筛选
          </button>
          <button
            onClick={togglePick}
            className={`btn btn-sm ${picking ? 'btn-success' : 'btn-ghost'}`}
          >
            {picking ? '取消定位' : '手动定位'}
          </button>
        </div>

        {showFilters && (
          <div className="glass-panel pointer-events-auto grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-4">
            <label className="flex flex-col gap-1 text-[0.6875rem] font-medium text-ink-faint">
              年份
              <select value={year} onChange={(e) => setYear(e.target.value)} className={selectCls}>
                <option value="">全部</option>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[0.6875rem] font-medium text-ink-faint">
              月份
              <select value={month} onChange={(e) => setMonth(e.target.value)} className={selectCls}>
                <option value="">全部</option>
                {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((m) => (
                  <option key={m} value={m}>{Number(m)} 月</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[0.6875rem] font-medium text-ink-faint">
              行程
              <select value={tripFilter} onChange={(e) => setTripFilter(e.target.value)} className={selectCls}>
                <option value="">全部</option>
                {trips.map((t) => <option key={t.id} value={String(t.id)}>{t.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[0.6875rem] font-medium text-ink-faint">
              标签
              <select value={tagFilter} onChange={(e) => setTagFilter(e.target.value)} className={selectCls}>
                <option value="">全部</option>
                {allTags.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <button onClick={clearFilters} className="btn btn-secondary btn-sm col-span-2 sm:col-span-4">
              重置筛选
            </button>
          </div>
        )}

      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-[1000] flex flex-col gap-2 sm:right-auto sm:max-w-md">
        <div className="glass-panel pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-[0.6875rem] text-ink-dim">
          <span>城市 <strong className="font-semibold text-ink">{stats.cityCount}</strong></span>
          <span>点位 <strong className="font-semibold text-ink">{stats.pointCount}</strong></span>
          <span>行程 <strong className="font-semibold text-ink">{stats.tripCount}</strong></span>
          <span>天数 <strong className="font-semibold text-ink">{stats.travelDays}</strong></span>
          <span>里程 <strong className="font-semibold text-ink">{formatDistance(stats.distanceKm)}</strong></span>
          <span className="font-semibold text-accent">今年 {yearCount}</span>
          <span className="ml-auto flex items-center gap-1.5">
            <button onClick={fitView} className="btn btn-ghost btn-sm">适配点位</button>
            <button onClick={resetView} className="btn btn-secondary btn-sm">重置全国</button>
          </span>
        </div>
      </div>

      {showGlobe && <GlobeIntro onEnter={() => navigate('/world-map')} />}
    </div>
  )
}
