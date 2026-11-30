import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getTrip, listTripItems, addTripItem, updateTripItem, deleteTripItem, normalizeId } from '../data/repository'
import { computeTripStats, formatDistance } from '../data/stats'
import { reverseGeocode, forwardGeocode } from '../map/geocode'
import { gcj02ToWgs84, wgs84ToGcj02 } from '../map/coord'
import LocationPicker from '../components/LocationPicker'
import TripRouteMap, { TRANSPORTS } from '../components/TripRouteMap'

export default function TripDetailPage() {
  const { id } = useParams()
  const [trip, setTrip] = useState(undefined)
  const [items, setItems] = useState([])
  const [form, setForm] = useState({ day: '', time: '', place: '', activity: '', city: '', lat: null, lng: null, transport: '自驾', manual_km: '', status: '已到访' })
  const [error, setError] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [editItem, setEditItem] = useState(null)

  useEffect(() => {
    getTrip(id).then(setTrip)
    reload()
  }, [id])

  // 打开“添加日程”弹窗时锁定背景滚动，避免点输入框/背景带动整页滑动（Android Chrome 用 overflow:hidden 即可）
  useEffect(() => {
    if (!showAdd) return
    const body = document.body
    const html = document.documentElement
    const prevBody = body.style.overflow
    const prevHtml = html.style.overflow
    body.style.overflow = 'hidden'
    html.style.overflow = 'hidden'
    return () => {
      body.style.overflow = prevBody
      html.style.overflow = prevHtml
    }
  }, [showAdd])

  function reload() {
    listTripItems(id).then(setItems)
  }

  function set(field, value) {
    setForm((f) => ({ ...f, [field]: value }))
  }

  const stats = useMemo(() => computeTripStats(items), [items])

  // 防止"点地图反查填地址"与"填地址正查定位"互相触发的标志
  const autoRef = useRef({ skipForward: false, origin: null })

  function handlePick({ lat, lng }) {
    autoRef.current.origin = 'pick'
    setForm((f) => ({ ...f, lat, lng }))
  }

  // 点地图 -> 反查地址，自动填充地点/城市
  useEffect(() => {
    if (form.lat == null || form.lng == null) return
    const origin = autoRef.current.origin
    autoRef.current.origin = null
    if (origin !== 'pick') return
    const [wlng, wlat] = gcj02ToWgs84(form.lng, form.lat)
    let alive = true
    reverseGeocode(wlng, wlat).then((r) => {
      if (!alive || !r) return
      autoRef.current.skipForward = true
      setForm((f) => ({ ...f, place: r.place || f.place, city: r.city || f.city }))
    })
    return () => { alive = false }
  }, [form.lat, form.lng])

  // 填地点/城市 -> 正查坐标，自动定位地图标点（防抖 700ms）
  useEffect(() => {
    if (autoRef.current.skipForward) {
      autoRef.current.skipForward = false
      return
    }
    const q = [form.place.trim(), form.city.trim()].filter(Boolean).join(' ')
    if (q.length < 2) return
    let alive = true
    const timer = setTimeout(() => {
      forwardGeocode(q).then((r) => {
        if (!alive || !r) return
        const [glng, glat] = wgs84ToGcj02(r.lng, r.lat)
        autoRef.current.origin = 'forward'
        setForm((f) => ({ ...f, lat: glat, lng: glng }))
      })
    }, 700)
    return () => { alive = false; clearTimeout(timer) }
  }, [form.place, form.city])

  function openEditItem(it) {
    autoRef.current.skipForward = true
    autoRef.current.origin = null
    setEditItem(it)
    setForm({
      day: it.day || '',
      time: it.time || '',
      place: it.place || '',
      activity: it.activity || '',
      city: it.city || '',
      lat: it.lat ?? null,
      lng: it.lng ?? null,
      transport: it.transport || '自驾',
      manual_km: it.manual_km != null ? String(it.manual_km) : '',
      status: it.status || '已到访',
    })
    setError('')
    setShowAdd(true)
  }

  async function handleAdd(e) {
    e.preventDefault()
    if (!form.day) {
      setError('请选择日期')
      return
    }
    if (!form.place.trim() && !form.activity.trim()) {
      setError('地点和事项至少填一项')
      return
    }
    setError('')
    const manualKm = form.manual_km === '' ? null : Number(form.manual_km)
    const payload = {
      day: form.day,
      time: form.time,
      place: form.place.trim(),
      activity: form.activity.trim(),
      city: form.city.trim(),
      lat: form.lat,
      lng: form.lng,
      transport: form.transport,
      status: form.status,
      manual_km: Number.isFinite(manualKm) ? manualKm : null,
    }
    try {
      if (editItem) await updateTripItem({ ...editItem, ...payload })
      else await addTripItem({ trip_id: normalizeId(id), ...payload })
      setForm({ day: form.day, time: '', place: '', activity: '', city: '', lat: null, lng: null, transport: form.transport, manual_km: '', status: '已到访' })
      setEditItem(null)
      setShowAdd(false)
      setError('')
      reload()
    } catch (err) {
      setError(err?.message || '保存日程失败，请重试')
    }
  }

  async function handleDelete(item) {
    const label = [item.place, item.activity].filter(Boolean).join(' · ') || '该日程'
    if (!window.confirm(`删除日程「${label}」？`)) return
    try {
      await deleteTripItem(item.id)
      setError('')
      reload()
    } catch (err) {
      setError(err?.message || '删除日程失败，请重试')
    }
  }

  if (trip === undefined) {
    return (
      <div className="mx-auto min-h-dvh max-w-lg space-y-3 px-4 pt-6 md:max-w-3xl lg:max-w-5xl lg:px-8">
        <div className="skeleton h-8 w-40" />
        <div className="skeleton h-16 w-full" />
        <div className="skeleton h-64 w-full" />
        <span className="sr-only">加载中…</span>
      </div>
    )
  }
  if (trip === null) {
    return (
      <div className="mx-auto min-h-dvh max-w-lg px-4 pt-6 md:max-w-3xl lg:max-w-5xl lg:px-8">
        <div className="empty-state">
          <p className="text-sm font-medium text-ink">行程不存在</p>
          <Link to="/trips" className="btn btn-secondary btn-sm mt-3">返回列表</Link>
        </div>
      </div>
    )
  }

  const days = items.reduce((map, it) => {
    if (!map[it.day]) map[it.day] = []
    map[it.day].push(it)
    return map
  }, {})

  return (
    <div className="relative mx-auto min-h-dvh max-w-lg px-4 pb-8 pt-6 md:max-w-3xl lg:max-w-5xl lg:px-8">
      <header className="mb-4 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">Trip · 行程</p>
          <h1 className="page-title text-gradient mt-1.5 truncate">{trip.name}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Link to="/trips" className="btn btn-ghost btn-icon-sm" aria-label="返回列表" title="返回列表">
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
          <Link to={`/map?trip=${id}`} className="btn btn-ghost btn-icon-sm" aria-label="地图路线" title="地图路线">
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20V6.5Z" />
              <path d="M9 4v13.5M15 6.5V20" />
            </svg>
          </Link>
          <button
            onClick={() => { setEditItem(null); setError(''); setShowAdd(true) }}
            className="btn btn-primary btn-sm"
          >
            + 日程
          </button>
        </div>
      </header>

      <div className="glass-card mb-4 grid grid-cols-4 gap-1 p-2.5">
        <StatBox label="城市数" value={stats.cityCount} />
        <StatBox label="到此一游" value={stats.pointCount} />
        <StatBox label="旅行天数" value={stats.travelDays} />
        <StatBox label="总里程" value={formatDistance(stats.distanceKm)} />
      </div>

      <TripRouteMap items={items} />

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-ink">日程安排</h2>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-[1200] flex items-end justify-center bg-[rgba(3,8,18,0.55)] sm:items-center">
          <form
            onSubmit={handleAdd}
            className="max-h-[85dvh] w-full max-w-md space-y-2 overflow-y-auto overscroll-contain rounded-t-2xl border border-line bg-[var(--surface-2)] p-4 shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-ink">{editItem ? '编辑日程' : '添加日程'}</p>
              <button
                type="button"
                onClick={() => { setShowAdd(false); setEditItem(null) }}
                className="btn btn-ghost btn-icon-sm text-ink-faint"
                aria-label="关闭"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={form.day}
                onChange={(e) => set('day', e.target.value)}
                className="input px-2.5 py-1.5 text-xs"
              />
              <input
                type="time"
                value={form.time}
                onChange={(e) => set('time', e.target.value)}
                className="input px-2.5 py-1.5 text-xs"
              />
            </div>
            <input
              value={form.city}
              onChange={(e) => set('city', e.target.value)}
              placeholder="省市 / 城市（用于城市数统计），如：三亚"
              className="input px-2.5 py-1.5 text-xs"
            />
            <input
              value={form.place}
              onChange={(e) => set('place', e.target.value)}
              placeholder="地点（如：三亚湾 / 某景点）"
              className="input px-2.5 py-1.5 text-xs"
            />
            <LocationPicker
              coords={form.lat != null && form.lng != null ? { lat: form.lat, lng: form.lng } : null}
              onChange={handlePick}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="any"
                value={form.lat ?? ''}
                onChange={(e) => set('lat', e.target.value === '' ? null : Number(e.target.value))}
                placeholder="纬度 lat（经纬定位）"
                aria-label="纬度"
                className="input px-2.5 py-1.5 text-xs"
              />
              <input
                type="number"
                step="any"
                value={form.lng ?? ''}
                onChange={(e) => set('lng', e.target.value === '' ? null : Number(e.target.value))}
                placeholder="经度 lng（经纬定位）"
                aria-label="经度"
                className="input px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={form.transport}
                onChange={(e) => set('transport', e.target.value)}
                aria-label="交通方式"
                className="input px-2.5 py-1.5 text-xs"
              >
                {TRANSPORTS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <input
                type="number"
                step="any"
                min="0"
                value={form.manual_km}
                onChange={(e) => set('manual_km', e.target.value)}
                placeholder="手动里程km（高铁/飞机选填）"
                className="input px-2.5 py-1.5 text-xs"
              />
            </div>
            <input
              value={form.activity}
              onChange={(e) => set('activity', e.target.value)}
              placeholder="做什么，如：潜水"
              className="input px-2.5 py-1.5 text-xs"
            />
            <div className="btn-row pt-1">
              <button
                type="button"
                onClick={() => { setShowAdd(false); setEditItem(null) }}
                className="btn btn-secondary"
              >
                取消
              </button>
              <button
                type="submit"
                className="btn btn-primary"
              >
                保存
              </button>
            </div>
            {error && <p className="notice notice-danger">{error}</p>}
          </form>
        </div>
      )}

      {Object.keys(days).length === 0 && (
        <div className="empty-state">
          <p className="text-sm font-medium text-ink">还没有日程</p>
          <p className="mt-1 text-xs text-ink-faint">点右上角「+ 日程」开始</p>
        </div>
      )}

      {Object.entries(days).map(([day, dayItems]) => (
        <section key={day} className="mb-5">
          <h2 className="mb-2 text-xs font-semibold tracking-wide text-ink-dim">{day}</h2>
          <ol className="relative ml-1 space-y-2 border-l border-line pl-4">
            {dayItems.map((it) => (
              <li key={it.id} className="glass-card relative p-2.5">
                <span
                  className="timeline-dot absolute -left-[21px] top-3.5 h-2 w-2 rounded-full"
                  style={{ backgroundImage: 'var(--grad-accent)', '--dot-glow': 'var(--accent-soft)' }}
                />
                <div className="flex items-start justify-between gap-2">
                  <div
                    className="cursor-pointer text-sm text-ink"
                    onClick={() => openEditItem(it)}
                    title="点击编辑该日程"
                  >
                    {it.time && <span className="mr-2 font-mono text-xs text-ink-faint">{it.time}</span>}
                    {it.place && <span className="font-medium">{it.place}</span>}
                    {it.place && it.activity && <span className="mx-1 text-ink-faint">·</span>}
                    {it.activity}
                    {it.city && <span className="chip chip-muted ml-2 px-1.5 py-0 text-[10px]">{it.city}</span>}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      onClick={() => handleDelete(it)}
                      className="btn btn-ghost btn-icon-sm text-ink-faint hover:text-[color:var(--danger)]"
                      aria-label="删除日程"
                    >
                      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                        <path d="M6 6l12 12M18 6 6 18" />
                      </svg>
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}

function StatBox({ label, value }) {
  return (
    <div className="rounded-lg bg-[var(--surface-sunken)] py-2 text-center">
      <p className="text-sm font-bold text-ink">{value}</p>
      <p className="mt-0.5 text-[10px] text-ink-faint">{label}</p>
    </div>
  )
}
