import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { listFootprints } from '../data/footprints'
import { worldCountries, chinaProvinces, computeLitRegions } from '../data/geo/litRegions'
import BottomNav from '../components/BottomNav'

// 足迹点亮世界地图：平铺轮廓图，浅色模式亮淡蓝，深色模式亮金色。
// 不加载在线瓦片，离线可用。
const LIT_FILL = '#4da3ff'
const LIT_FILL_OPACITY = 0.55
const LIT_BORDER = '#0a6ed1'
const DOT_FILL = '#003b8e'
const GOLD_FILL = '#c9a35c'      // 深色模式点亮区域：金
const GOLD_BORDER = '#a8843d'
const GOLD_DOT = '#e0b95f'
const DARK_FILL = '#17140f'
const LIGHT_FILL = '#e2e2e6'
const DARK_BORDER = '#2a2318'
const LIGHT_BORDER = '#ffffff'

function isDark() {
  return document.documentElement.classList.contains('dark') ||
    document.documentElement.getAttribute('data-theme') === 'dark'
}

export default function FootprintWorldPage() {
  const navigate = useNavigate()
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const [footprints, setFootprints] = useState([])
  const [loading, setLoading] = useState(true)
  const [entering, setEntering] = useState(false)

  const lit = useMemo(() => computeLitRegions(footprints), [footprints])

  useEffect(() => {
    listFootprints().then(setFootprints).catch(() => setFootprints([])).finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    const dark = isDark()
    const map = L.map(containerRef.current, {
      center: [20, 10],
      zoom: 2,
      minZoom: 2,
      maxZoom: 6,
      zoomControl: false,
      attributionControl: false,
      worldCopyJump: false,
      maxBounds: [[-85, -190], [85, 190]],
      maxBoundsViscosity: 1,
      crs: L.CRS.EPSG3857,
    })
    mapRef.current = map
    L.control.zoom({ position: 'topright' }).addTo(map)

    const baseStyle = {
      weight: 0.6,
      color: dark ? DARK_BORDER : LIGHT_BORDER,
      fillOpacity: 1,
    }
    const idleFill = dark ? DARK_FILL : LIGHT_FILL

    const styleFeature = (feature) => {
      const name = feature?.properties?.name
      const on = lit.countries.has(name) || lit.provinces.has(name)
      return {
        ...baseStyle,
        fillColor: on ? (dark ? GOLD_FILL : LIT_FILL) : idleFill,
        fillOpacity: on ? LIT_FILL_OPACITY : 1,
        color: on ? (dark ? GOLD_BORDER : LIT_BORDER) : baseStyle.color,
        weight: on ? 1.6 : 0.6,
      }
    }

    // 世界国家（WGS84；Leaflet 默认按经纬度绘制，无需转换）
    const worldLayer = L.geoJSON(worldCountries, {
      style: styleFeature,
      interactive: false,
    }).addTo(map)

    // 中国省份叠加（GCJ-02；覆盖在中国的国家底色之上，实现省级点亮）
    const chinaLayer = L.geoJSON(chinaProvinces, {
      style: styleFeature,
      interactive: false,
    }).addTo(map)

    map.fitBounds(worldLayer.getBounds(), { padding: [10, 10] })

    map._litLayers = { worldLayer, chinaLayer }
    return () => {
      map.remove()
      mapRef.current = null
    }
    // 只在挂载时建图；点亮状态通过下面的 effect 更新样式
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 数据加载完成后更新点亮样式
  useEffect(() => {
    const layers = mapRef.current?._litLayers
    if (!layers) return
    const dark = isDark()
    const idleFill = dark ? DARK_FILL : LIGHT_FILL
    const idleBorder = dark ? DARK_BORDER : LIGHT_BORDER
    const apply = (layer) => {
      layer.eachLayer((poly) => {
        const name = poly.feature?.properties?.name
        const on = lit.countries.has(name) || lit.provinces.has(name)
        poly.setStyle({
          fillColor: on ? (dark ? GOLD_FILL : LIT_FILL) : idleFill,
          fillOpacity: on ? LIT_FILL_OPACITY : 1,
          color: on ? (dark ? GOLD_BORDER : LIT_BORDER) : idleBorder,
          weight: on ? 1.6 : 0.6,
        })
        if (on) poly.bringToFront()
      })
    }
    apply(layers.worldLayer)
    apply(layers.chinaLayer)

    // 画足迹点：深色模式为金色圆点，浅色模式为深蓝圆点
    if (layers.dotLayer) {
      layers.dotLayer.clearLayers()
    } else {
      layers.dotLayer = L.layerGroup().addTo(mapRef.current)
    }
    for (const fp of footprints) {
      if (typeof fp.lat !== 'number' || typeof fp.lng !== 'number') continue
      const label = fp.place_name || fp.city || '足迹'
      const date = fp.start_date || ''
      L.circleMarker([fp.lat, fp.lng], {
        radius: 5,
        color: dark ? '#f4ecdb' : '#ffffff',
        weight: 1.5,
        fillColor: dark ? GOLD_DOT : DOT_FILL,
        fillOpacity: 1,
      })
        .bindPopup(`<div style="font-size:13px;line-height:1.6"><strong>${label.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))}</strong>${date ? `<br/>${date}` : ''}</div>`)
        .addTo(layers.dotLayer)
    }
    // 让点始终在区域高亮之上
    layers.dotLayer.eachLayer((m) => m.bringToFront())
  }, [lit, footprints])

  function enterMap() {
    if (entering) return
    setEntering(true)
    navigate('/map', { state: { skipIntro: true } })
  }

  const litCount = lit.countries.size + lit.provinces.size

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[var(--bg-base)] md:h-full">
      <div ref={containerRef} className="absolute inset-0 z-0" />

      <div className="pointer-events-none absolute inset-x-0 top-0 z-[1000] flex flex-col items-center gap-2 p-3 pt-5">
        <div className="glass-panel pointer-events-auto w-full max-w-lg px-4 py-3 text-center">
          <p className="eyebrow">Footprint Map</p>
          <h1 className="page-title mt-1 text-lg font-medium text-ink">足迹点亮地图</h1>
          <p className="mt-1 text-xs text-ink-dim">
            {loading ? '正在整理你的足迹…' : `已点亮 ${litCount} 个地区 · ${footprints.length} 处足迹`}
          </p>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-[4.75rem] z-[1000] flex justify-center px-3">
        <button onClick={enterMap} className="btn btn-primary pointer-events-auto px-5 py-2.5 text-sm shadow-lg">
          进入足迹地图 →
        </button>
      </div>

      <BottomNav />
    </div>
  )
}
