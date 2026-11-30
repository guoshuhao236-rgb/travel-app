import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { computeLitRegions } from '../data/geo/litRegions'
import { listTrips } from '../data/repository'
import PhotoShowcase from './PhotoShowcase'
import worldMapGold from '../assets/world-map-gold.png'
import worldMapBlueGold from '../assets/world-map-blue-gold.png'

// 桌面端首页概览：四格统计 + 点亮地图缩略。只在 md 以上渲染，手机端不受影响。
// 数据全部来自已有的足迹数组，不新增数据源、不改业务逻辑。

function haversine(a, b) {
  if (typeof a?.lat !== 'number' || typeof a?.lng !== 'number' || typeof b?.lat !== 'number' || typeof b?.lng !== 'number') return 0
  const R = 6371
  const rad = (d) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

function calcStats(visits) {
  const lit = computeLitRegions(visits)
  const cities = new Set(visits.map((v) => v.city).filter(Boolean))
  const days = new Set(visits.map((v) => v.start_date).filter(Boolean))
  // 里程：按时间正序，相邻足迹之间的球面距离累加；行程日程若填了 manual_km 优先用它
  const ordered = [...visits].sort((a, b) => (a.start_date || '').localeCompare(b.start_date || ''))
  let km = 0
  for (let i = 1; i < ordered.length; i += 1) {
    const cur = ordered[i]
    if (typeof cur.manual_km === 'number' && cur.manual_km > 0) {
      km += cur.manual_km
    } else {
      km += haversine(ordered[i - 1], cur)
    }
  }
  return {
    litCount: lit.countries.size + lit.provinces.size,
    cityCount: cities.size,
    dayCount: days.size,
    km: Math.round(km).toLocaleString('en-US'),
  }
}

function Stat({ label, value, note }) {
  return (
    <div className="rounded-[14px] border border-line bg-surface p-5">
      <p className="text-xs font-medium text-ink-faint">{label}</p>
      <p className="mt-2.5 font-mono text-3xl font-medium leading-none tabular-nums text-ink">{value}</p>
      <p className="mt-2 text-[11px] text-ink-faint">{note}</p>
    </div>
  )
}

// 深色主题用黑金世界地图，浅色主题用蓝金世界地图；足迹点随主题取色
function MiniMap({ visits }) {
  const navigate = useNavigate()
  const lit = useMemo(() => computeLitRegions(visits), [visits])
  const points = visits.filter((v) => typeof v.lat === 'number' && typeof v.lng === 'number')
  // 按图片中的世界轮廓做近似投影，返回卡片内的百分比坐标
  const toPercent = (lng, lat) => {
    const lngC = Math.min(180, Math.max(-180, lng))
    const latC = Math.min(80, Math.max(-60, lat))
    const x = 41 + ((lngC + 180) / 360) * 1429
    const y = 389 + ((80 - latC) / 140) * 755 - 348
    return {
      left: `${Math.min(100, Math.max(0, (x / 1536) * 100))}%`,
      top: `${Math.min(100, Math.max(0, (y / 840) * 100))}%`,
    }
  }

  return (
    <button
      onClick={() => navigate('/world-map')}
      aria-label="查看足迹世界地图"
      className="group relative block h-full min-h-[280px] w-full overflow-hidden rounded-[14px] border border-line bg-[var(--bg-base)] text-left"
    >
      <img
        src={worldMapGold}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute inset-0 hidden h-full w-full select-none object-fill dark:block"
      />
      <img
        src={worldMapBlueGold}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute inset-0 block h-full w-full select-none object-fill dark:hidden"
      />
      {points.map((v) => (
        <span
          key={v.key}
          aria-hidden="true"
          className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/80 bg-[var(--accent)] shadow-[0_0_10px_rgba(0,122,255,0.45)] dark:shadow-[0_0_10px_rgba(224,185,95,0.65)]"
          style={toPercent(v.lng, v.lat)}
        />
      ))}
      <div className="absolute bottom-4 left-4 rounded-lg bg-surface/90 px-3 py-1.5 font-mono text-[11px] text-ink-dim backdrop-blur">
        {lit.countries.size + lit.provinces.size} 个地区已点亮 · 查看大图 →
      </div>
    </button>
  )
}

export default function DesktopOverview({ visits = [] }) {
  const stats = useMemo(() => calcStats(visits), [visits])
  const navigate = useNavigate()
  const [trips, setTrips] = useState([])
  useEffect(() => { listTrips().then(setTrips).catch(() => setTrips([])) }, [])

  return (
    <div className="hidden min-h-0 flex-1 flex-col md:flex">
      <div className="mb-4 grid shrink-0 grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="点亮地区" value={stats.litCount} note="国家与省份" />
        <Stat label="到访城市" value={stats.cityCount} note="去重后城市" />
        <Stat label="记录天数" value={stats.dayCount} note="有日期的足迹" />
        <Stat label="累计里程" value={stats.km} note="公里 · 按足迹估算" />
      </div>
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[1.6fr_1fr]">
        <MiniMap visits={visits} />
        <PhotoShowcase />
      </div>

      <div className="mt-4 flex h-[168px] shrink-0 flex-col rounded-[14px] border border-line bg-surface p-5">
        <div className="mb-3 flex shrink-0 items-center justify-between">
          <h2 className="text-sm font-medium text-ink">我的行程</h2>
          <button onClick={() => navigate('/trips')} className="text-xs font-medium text-accent">全部行程 →</button>
        </div>
        {trips.length === 0 ? (
          <p className="flex flex-1 items-center justify-center text-xs text-ink-faint">还没有行程，去创建一个吧</p>
        ) : (
          <ul className="scrollbar-thin min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
            {trips.map((t) => (
              <li key={t.id}>
                <button onClick={() => navigate(`/trips/${t.id}`)} className="flex w-full items-center justify-between gap-3 rounded-lg border border-line px-4 py-2.5 text-left hover:bg-[var(--surface-sunken)]">
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium text-ink">{t.name}</span>
                    <span className="mt-0.5 block truncate text-[11px] text-ink-faint">{t.city || '未设置城市'} · {t.status || '行程'}</span>
                  </span>
                  <span className="shrink-0 text-ink-faint">→</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
