import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { loadLastLocation, DEFAULT_CENTER, DEFAULT_ZOOM } from '../map/useGeolocation'
import { tencentTileLayer, toLatLng } from '../map/tiles'
import { addVisit } from '../data/repository'
import VisitForm from '../components/VisitForm'
import ErrorMessage from '../components/ErrorMessage'

// V1-03 手动补录：地图点选坐标 + 表单，全程不依赖 GPS 也能完成
export default function AddVisitPage() {
  const navigate = useNavigate()
  const containerRef = useRef(null)
  const markerRef = useRef(null)
  const [coords, setCoords] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    const map = L.map(containerRef.current, {
      center: toLatLng(loadLastLocation() ?? DEFAULT_CENTER),
      zoom: DEFAULT_ZOOM,
      zoomControl: false,
      attributionControl: false,
    })
    tencentTileLayer().addTo(map)

    map.on('click', (e) => {
      const { lat, lng } = e.latlng
      setCoords({ lat, lng })
      if (!markerRef.current) {
        markerRef.current = L.circleMarker([lat, lng], {
          radius: 8,
          color: '#ffffff',
          weight: 3,
          fillColor: '#2563eb',
          fillOpacity: 1,
        }).addTo(map)
      } else {
        markerRef.current.setLatLng([lat, lng])
      }
    })

    return () => map.remove()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleSubmit(visit) {
    setSaveError('')
    setSubmitting(true)
    try {
      await addVisit(visit)
      setSaved(true)
      setTimeout(() => navigate('/visits', { replace: true }), 600)
    } catch (err) {
      // 失败时保留表单内容，直接展示真实原因
      setSaveError(err?.message || '保存失败，请重试')
      setSubmitting(false)
    }
  }

  return (
    <div className="relative mx-auto flex min-h-dvh max-w-lg flex-col gap-3 px-4 pb-10 pt-6 md:max-w-3xl lg:max-w-5xl lg:px-8">
      <header className="mb-1 flex items-end justify-between gap-3">
        <div>
          <p className="eyebrow">New · 补录</p>
          <h1 className="page-title text-gradient mt-1.5">补录足迹</h1>
        </div>
        <button onClick={() => navigate('/')} className="btn btn-ghost btn-sm shrink-0">
          返回首页
        </button>
      </header>

      <div className="relative h-56 overflow-hidden rounded-xl border border-line">
        <div ref={containerRef} className="absolute inset-0" />
        <p className="glass-panel pointer-events-none absolute bottom-2 left-2 px-2 py-1 text-xs text-ink-dim">
          点击地图选择位置
        </p>
      </div>

      <VisitForm
        coords={coords}
        submitting={submitting}
        onSubmit={handleSubmit}
        onCancel={() => navigate(-1)}
      />

      <ErrorMessage>{saveError}</ErrorMessage>

      {saved && (
        <p className="rounded-xl border border-[color:var(--success-border)] bg-[var(--success-soft)] px-3 py-2 text-center text-sm font-medium text-[color:var(--success)]">
          已保存
        </p>
      )}
    </div>
  )
}
