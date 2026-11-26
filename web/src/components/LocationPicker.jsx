import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { tencentTileLayer, toLatLng } from '../map/tiles'
import { loadLastLocation, DEFAULT_CENTER, DEFAULT_ZOOM } from '../map/useGeolocation'

// 可折叠地图点选：点开才初始化地图，点击设置经纬度（GCJ-02，与底图一致）
export default function LocationPicker({ coords, onChange }) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const markerRef = useRef(null)

  useEffect(() => {
    if (!open || !containerRef.current) return
    const center = coords ? [coords.lat, coords.lng] : toLatLng(loadLastLocation() ?? DEFAULT_CENTER)
    const map = L.map(containerRef.current, {
      center,
      zoom: coords ? 14 : DEFAULT_ZOOM,
      zoomControl: false,
      attributionControl: false,
    })
    mapRef.current = map
    tencentTileLayer().addTo(map)
    if (coords) {
      markerRef.current = L.circleMarker([coords.lat, coords.lng], {
        radius: 8, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1,
      }).addTo(map)
    }
    map.on('click', (e) => {
      const { lat, lng } = e.latlng
      if (markerRef.current) markerRef.current.setLatLng([lat, lng])
      else {
        markerRef.current = L.circleMarker([lat, lng], {
          radius: 8, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1,
        }).addTo(map)
      }
      onChange({ lat, lng })
    })
    return () => {
      map.remove()
      mapRef.current = null
      markerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // 外部 coords 变化（如地址正查定位）时移动标点并平移视野
  useEffect(() => {
    const map = mapRef.current
    if (!open || !map || !coords) return
    const ll = [coords.lat, coords.lng]
    if (markerRef.current) markerRef.current.setLatLng(ll)
    else {
      markerRef.current = L.circleMarker(ll, {
        radius: 8, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1,
      }).addTo(map)
    }
    map.panTo(ll)
  }, [coords, open])

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="text-xs font-medium text-accent"
      >
        {open ? '收起地图' : coords ? `已选坐标 ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}（点击修改）` : '在地图上选坐标（用于里程统计）'}
      </button>
      {open && (
        <div className="relative mt-1 h-44 overflow-hidden rounded-xl border border-line">
          <div ref={containerRef} className="absolute inset-0" />
          <p className="glass-panel pointer-events-none absolute bottom-1 left-1 z-[500] px-1.5 py-0.5 text-[10px] text-ink-dim">
            点击地图设置该日程坐标
          </p>
        </div>
      )}
    </div>
  )
}
