import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { tencentTileLayer } from '../map/tiles'
import { haversineKm, formatDistance } from '../data/stats'

export const TRANSPORTS = ['自驾', '步行', '高铁', '飞机', '大巴']

const STYLE = {
  自驾: { color: '#2563eb', weight: 3 },
  步行: { color: '#94a3b8', weight: 2 },
  高铁: { color: '#7c3aed', weight: 3, dashArray: '2 6' },
  飞机: { color: '#0ea5e9', weight: 3, dashArray: '8 6' },
  大巴: { color: '#f59e0b', weight: 3 },
}
const SPEED = { 自驾: 80, 步行: 5, 高铁: 250, 飞机: 800, 大巴: 70 }

function hasCoords(it) {
  return typeof it.lat === 'number' && typeof it.lng === 'number'
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]),
  )
}

// 单趟行程路线：站点按序编号 + 相邻点按交通方式连线（首页总览不连线）
export default function TripRouteMap({ items, fullScreen = false }) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const stations = items.filter(hasCoords)

  useEffect(() => {
    if (!containerRef.current || stations.length === 0) return
    const map = L.map(containerRef.current, {
      center: [stations[0].lat, stations[0].lng],
      zoom: 12,
      zoomControl: false,
      attributionControl: false,
    })
    mapRef.current = map
    L.control.zoom({ position: 'bottomright' }).addTo(map)
    tencentTileLayer().addTo(map)

    stations.forEach((it, i) => {
      L.marker([it.lat, it.lng], {
        icon: L.divIcon({
          className: '',
          html: `<div style="width:24px;height:24px;border-radius:50%;background:#0ea5e9;color:#fff;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700">${i + 1}</div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        }),
      })
        .bindPopup(
          `<div style="font-size:13px;line-height:1.6"><strong>第 ${i + 1} 站 · ${esc(it.place || it.activity)}</strong><br/>` +
            `${esc(it.day)} ${esc(it.time)}<br/>${it.city ? esc(it.city) + '<br/>' : ''}${esc(it.activity)}</div>`,
        )
        .addTo(map)
    })

    for (let i = 0; i < stations.length - 1; i++) {
      const a = stations[i]
      const b = stations[i + 1]
      const mode = b.transport || '自驾'
      const style = STYLE[mode] || STYLE['自驾']
      const km = typeof b.manual_km === 'number' ? b.manual_km : haversineKm(a.lat, a.lng, b.lat, b.lng)
      const hours = km / (SPEED[mode] || 80)
      const timeText = hours >= 1 ? `${hours.toFixed(1)} 小时` : `${Math.round(hours * 60)} 分钟`
      L.polyline([[a.lat, a.lng], [b.lat, b.lng]], { ...style, opacity: 0.85 })
        .bindTooltip(`${mode} · ${formatDistance(km)} · 约 ${timeText}`, { sticky: true })
        .addTo(map)
    }

    map.fitBounds(L.latLngBounds(stations.map((s) => [s.lat, s.lng])), { padding: [40, 40], maxZoom: 13 })

    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [items])

  function focus() {
    const map = mapRef.current
    if (map && stations.length) {
      map.fitBounds(L.latLngBounds(stations.map((s) => [s.lat, s.lng])), { padding: [40, 40], maxZoom: 13 })
    }
  }

  const totalKm = stations.reduce((sum, it, i) => {
    if (i === 0) return 0
    const prev = stations[i - 1]
    return sum + (typeof it.manual_km === 'number' ? it.manual_km : haversineKm(prev.lat, prev.lng, it.lat, it.lng))
  }, 0)

  return (
    <div className={fullScreen ? 'relative h-dvh w-full bg-[var(--bg-base)]' : 'mb-5'}>
      {!fullScreen && (
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">路线足迹（{stations.length} 个站点）</h2>
          {stations.length > 0 && (
            <button onClick={focus} className="btn btn-ghost btn-sm">聚焦全部站点</button>
          )}
        </div>
      )}
      {stations.length === 0 ? (
        <p className={fullScreen ? 'flex h-full items-center justify-center px-6 text-center text-sm text-ink-dim' : 'rounded-xl border border-dashed border-line-strong bg-[var(--surface-sunken)] px-3 py-6 text-center text-xs text-ink-faint'}>
          还没有带坐标的站点，添加日程时点"在地图上选坐标"即可生成路线
        </p>
      ) : (
        <>
          <div className={fullScreen ? 'absolute inset-0' : 'relative h-64 overflow-hidden rounded-xl border border-line'}>
            <div ref={containerRef} className="absolute inset-0" />
          </div>
          <div className={fullScreen ? 'glass-panel absolute bottom-3 left-3 right-3 z-[1000] flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-[10px] text-ink-dim' : 'mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-ink-faint'}>
            {Object.entries(STYLE).map(([mode, s]) => (
              <span key={mode} className="inline-flex items-center gap-1">
                <span className="inline-block h-0.5 w-4" style={{ background: s.color, borderTop: s.dashArray ? `2px dashed ${s.color}` : 'none', height: s.dashArray ? 0 : 2 }} />
                {mode}
              </span>
            ))}
            <span className="ml-auto font-semibold text-ink">总里程 {formatDistance(totalKm)}</span>
            {fullScreen && (
              <button onClick={focus} className="btn btn-secondary btn-sm">聚焦全部站点</button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
