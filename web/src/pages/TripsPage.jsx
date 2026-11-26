import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listTrips, addTrip, deleteTrip, updateTrip, listAllTripItems } from '../data/repository'
import { computeTripStats, formatDistance } from '../data/stats'
import TripFormModal from '../components/TripFormModal'
import BottomNav from '../components/BottomNav'

const statusOf = (t) => (t.status === '想去' ? '想去' : '已到访')

export default function TripsPage() {
  const navigate = useNavigate()
  const [trips, setTrips] = useState(null)
  const [allItems, setAllItems] = useState([])
  const [showCreate, setShowCreate] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('已到访')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [city, setCity] = useState('')

  useEffect(() => {
    reload()
  }, [])

  function reload() {
    Promise.all([listTrips(), listAllTripItems()])
      .then(([t, items]) => {
        setTrips(t)
        setAllItems(items)
      })
      .catch(() => setError('本地数据读取失败'))
  }

  const itemsByTrip = useMemo(() => {
    const map = {}
    for (const it of allItems) {
      ;(map[it.trip_id] ||= []).push(it)
    }
    return map
  }, [allItems])

  const statsByTrip = useMemo(() => {
    const map = {}
    for (const t of trips || []) {
      map[t.id] = computeTripStats(itemsByTrip[t.id] || [])
    }
    return map
  }, [trips, itemsByTrip])

  const tabCounts = useMemo(() => {
    const c = { 已到访: 0, 想去: 0 }
    for (const t of trips || []) c[statusOf(t)] += 1
    return c
  }, [trips])

  const filtered = useMemo(() => {
    return (trips || []).filter((t) => {
      if (statusOf(t) !== tab) return false
      if (city.trim()) {
        const tripCity = (t.city || '').toLowerCase()
        const itemCities = (itemsByTrip[t.id] || []).map((i) => (i.city || '').toLowerCase())
        const q = city.trim().toLowerCase()
        if (!tripCity.includes(q) && !itemCities.some((c) => c.includes(q))) return false
      }
      if (from || to) {
        const days = (itemsByTrip[t.id] || []).map((i) => i.day).filter(Boolean).sort()
        const start = days[0] || (t.created_at || '').slice(0, 10)
        const end = days[days.length - 1] || start
        if (from && end < from) return false
        if (to && start > to) return false
      }
      return true
    })
  }, [trips, itemsByTrip, city, from, to, tab])

  async function handleCreate(data) {
    try {
      await addTrip(data)
      setShowCreate(false)
      setError('')
      reload()
    } catch (err) {
      setError(err?.message || '创建行程失败，请重试')
    }
  }

  async function handleDelete(id, tripName) {
    if (!window.confirm(`删除「${tripName}」及其全部日程？`)) return
    try {
      await deleteTrip(id)
      setError('')
      reload()
    } catch (err) {
      setError(err?.message || '删除行程失败，请重试')
    }
  }

  async function handleToggleStatus(t) {
    const next = statusOf(t) === '已到访' ? '想去' : '已到访'
    try {
      await updateTrip({ ...t, status: next })
      setError('')
      reload()
    } catch (err) {
      setError(err?.message || '更新状态失败，请重试')
    }
  }

  function resetFilters() {
    setFrom('')
    setTo('')
    setCity('')
  }

  const hasFilter = from || to || city.trim()

  return (
    <div className="relative mx-auto min-h-dvh max-w-lg px-4 pb-28 pt-6">
      <header className="mb-4 flex items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Trips · 行程</p>
          <h1 className="page-title text-gradient mt-1.5">行程管理</h1>
        </div>
        <button onClick={() => setShowCreate(true)} className="btn btn-primary btn-sm shrink-0">
          + 新建
        </button>
      </header>

      <div className="glass-panel mb-3 flex gap-1 p-1">
        {['已到访', '想去'].map((s) => (
          <button
            key={s}
            onClick={() => setTab(s)}
            className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors duration-200 ${
              tab === s
                ? 'border-[color:var(--accent-border)] bg-accent-soft text-accent'
                : 'border-transparent text-ink-dim hover:text-ink'
            }`}
          >
            {s}（{tabCounts[s]}）
          </button>
        ))}
      </div>

      <div className="glass-card mb-4 space-y-2.5 p-3">
        <div className="grid grid-cols-2 gap-2">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            aria-label="开始日期"
            className="input px-2.5 py-1.5 text-xs"
          />
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            aria-label="结束日期"
            className="input px-2.5 py-1.5 text-xs"
          />
        </div>
        <div className="flex gap-2">
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="按城市筛选，如：三亚"
            className="input flex-1 px-2.5 py-1.5 text-xs"
          />
          {hasFilter && (
            <button onClick={resetFilters} className="btn btn-ghost btn-sm">
              重置
            </button>
          )}
        </div>
      </div>

      {error && <p className="notice notice-danger mb-3">{error}</p>}
      {trips && trips.length === 0 && (
        <div className="empty-state">
          <p className="text-sm font-medium text-ink">还没有行程</p>
          <p className="mt-1 text-xs text-ink-faint">点右上角「新建」开始规划</p>
        </div>
      )}
      {trips && trips.length > 0 && filtered.length === 0 && (
        <div className="empty-state">
          <p className="text-sm font-medium text-ink">
            {hasFilter ? '没有符合筛选条件的行程' : `「${tab}」页签下暂无行程`}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {filtered.map((t) => {
          const s = statsByTrip[t.id] || { cityCount: 0, pointCount: 0, travelDays: 0, distanceKm: 0 }
          return (
            <div key={t.id} className="glass-card glass-card-hover relative p-4">
              <button onClick={() => navigate(`/trips/${t.id}`)} className="block w-full text-left">
                <p className="pr-24 font-semibold text-ink">{t.name}</p>
                <p className="mt-0.5 text-xs text-ink-faint">
                  {t.city ? `${t.city} · ` : ''}{t.created_at?.slice(0, 10)} 创建
                </p>
                <div className="mt-3 grid grid-cols-4 gap-1 text-center">
                  <Stat label="城市" value={s.cityCount} />
                  <Stat label="点位" value={s.pointCount} />
                  <Stat label="天数" value={s.travelDays} />
                  <Stat label="里程" value={formatDistance(s.distanceKm)} />
                </div>
              </button>
              <button
                onClick={() => handleToggleStatus(t)}
                className={`absolute right-11 top-2 rounded-full border px-2 py-0.5 text-[0.625rem] font-semibold ${
                  statusOf(t) === '已到访'
                    ? 'border-[color:var(--success-border)] bg-[var(--success-soft)] text-[color:var(--success)]'
                    : 'border-[color:var(--warn-border)] bg-[var(--warn-soft)] text-[color:var(--warn)]'
                }`}
                aria-label="切换行程状态"
                title="点击切换 已到访/想去"
              >
                {statusOf(t)}
              </button>
              <button
                onClick={() => handleDelete(t.id, t.name)}
                className="btn btn-ghost btn-icon-sm absolute right-1.5 top-1 text-ink-faint hover:text-[color:var(--danger)]"
                aria-label="删除行程"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  aria-hidden
                >
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
          )
        })}
      </div>

      {showCreate && <TripFormModal onSubmit={handleCreate} onCancel={() => setShowCreate(false)} />}
      <BottomNav />
    </div>
  )
}

function Stat({ label, value }) {
  return (
    <div className="rounded-lg bg-[var(--surface-sunken)] py-1.5">
      <p className="text-sm font-bold text-ink">{value}</p>
      <p className="text-[10px] text-ink-faint">{label}</p>
    </div>
  )
}
