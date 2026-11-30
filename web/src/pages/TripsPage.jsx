import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listTrips, addTrip, deleteTrip, updateTrip, listAllTripItems } from '../data/repository'
import { computeTripStats, formatDistance } from '../data/stats'
import TripFormModal from '../components/TripFormModal'
import SwipeableCard from '../components/SwipeableCard'
import BottomNav from '../components/BottomNav'
import useMouseDragScroll from '../useMouseDragScroll'

const statusOf = (t) => (t.status === '想去' ? '想去' : '已到访')
const statusLabel = (s) => (s === '想去' ? '计划' : s)

export default function TripsPage() {
  const navigate = useNavigate()
  const scrollRef = useMouseDragScroll()
  const [trips, setTrips] = useState(null)
  const [allItems, setAllItems] = useState([])
  const [showCreate, setShowCreate] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('已到访')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [city, setCity] = useState('')
  const [showFilter, setShowFilter] = useState(false)
  const [filterDraft, setFilterDraft] = useState({ from: '', to: '', city: '' })
  const [filterError, setFilterError] = useState('')

  useEffect(() => {
    reload()
  }, [])

  useEffect(() => {
    if (!showFilter) return
    function handleKey(e) {
      if (e.key === 'Escape') setShowFilter(false)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [showFilter])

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

  async function handleTogglePin(t) {
    try {
      await updateTrip({ ...t, pinned: !t.pinned })
      setError('')
      reload()
    } catch (err) {
      setError(err?.message || '更新置顶失败，请重试')
    }
  }

  function openFilter() {
    setFilterDraft({ from, to, city })
    setFilterError('')
    setShowFilter(true)
  }

  function applyFilter(e) {
    e.preventDefault()
    if (filterDraft.from && filterDraft.to && filterDraft.from > filterDraft.to) {
      setFilterError('开始日期不能晚于结束日期')
      return
    }
    setFrom(filterDraft.from)
    setTo(filterDraft.to)
    setCity(filterDraft.city)
    setFilterError('')
    setShowFilter(false)
  }

  function resetFilters() {
    setFrom('')
    setTo('')
    setCity('')
    setFilterDraft({ from: '', to: '', city: '' })
    setFilterError('')
    setShowFilter(false)
  }

  const hasFilter = from || to || city.trim()

  return (
    <div ref={scrollRef} className="relative mx-auto min-h-dvh max-w-lg px-4 pb-28 pt-6 md:max-w-3xl lg:max-w-5xl lg:px-8">
      <header className="mb-4 flex items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Trips · 行程</p>
          <h1 className="page-title text-gradient mt-1.5">行程管理</h1>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            onClick={openFilter}
            className={`btn btn-secondary btn-sm ${
              hasFilter ? 'border-[color:var(--accent-border)] text-accent' : ''
            }`}
          >
            筛选{hasFilter ? ' · 已启用' : ''}
          </button>
          <button onClick={() => setShowCreate(true)} className="btn btn-primary btn-sm shrink-0">
            + 新建
          </button>
        </div>
      </header>

      <div className="glass-panel sticky top-0 z-20 mb-3 flex gap-1 p-1">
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
            {statusLabel(s)}（{tabCounts[s]}）
          </button>
        ))}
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
            {hasFilter ? '没有符合筛选条件的行程' : `「${statusLabel(tab)}」页签下暂无行程`}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {filtered.map((t) => {
          const s = statsByTrip[t.id] || { cityCount: 0, pointCount: 0, travelDays: 0, distanceKm: 0 }
          return (
            <SwipeableCard
              key={t.id}
              pinned={t.pinned}
              onPin={() => handleTogglePin(t)}
              onDelete={() => handleDelete(t.id, t.name)}
              className="p-4"
            >
              <button onClick={() => navigate(`/trips/${t.id}`)} className="block w-full text-left">
                <p className="pr-24 font-semibold text-ink">
                  {t.pinned && <span className="mr-1.5 text-[color:var(--accent)]">置顶</span>}
                  {t.name}
                </p>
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
                title="点击切换 已到访/计划"
              >
                {statusLabel(statusOf(t))}
              </button>
            </SwipeableCard>
          )
        })}
      </div>

      {showFilter && (
        <div
          className="fixed inset-0 z-[1200] flex items-end justify-center bg-[rgba(3,8,18,0.55)] sm:items-center sm:p-4"
          onClick={(e) => e.target === e.currentTarget && setShowFilter(false)}
        >
          <form
            onSubmit={applyFilter}
            role="dialog"
            aria-modal="true"
            aria-label="筛选行程"
            className="w-full max-w-md space-y-3 rounded-t-2xl border border-line bg-[var(--surface-2)] p-5 shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="eyebrow">Filter · 筛选</p>
                <h2 className="mt-1 text-base font-semibold text-ink">筛选行程</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowFilter(false)}
                className="btn btn-ghost btn-sm"
                aria-label="关闭筛选"
              >
                关闭
              </button>
            </div>

            <div>
              <label className="label">日期范围</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={filterDraft.from}
                  onChange={(e) => setFilterDraft((d) => ({ ...d, from: e.target.value }))}
                  placeholder="年/月/日"
                  aria-label="开始日期"
                  className="input px-2.5 py-1.5 text-xs"
                />
                <input
                  type="date"
                  value={filterDraft.to}
                  onChange={(e) => setFilterDraft((d) => ({ ...d, to: e.target.value }))}
                  placeholder="年/月/日"
                  aria-label="结束日期"
                  className="input px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="label">城市</label>
              <input
                value={filterDraft.city}
                onChange={(e) => setFilterDraft((d) => ({ ...d, city: e.target.value }))}
                placeholder="按城市筛选，如：三亚"
                className="input"
              />
            </div>

            {filterError && <p className="notice notice-danger">{filterError}</p>}

            <div className="btn-row pt-1">
              <button type="button" onClick={resetFilters} className="btn btn-ghost btn-sm">
                重置
              </button>
              <button
                type="button"
                onClick={() => setShowFilter(false)}
                className="btn btn-secondary btn-sm"
              >
                取消
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                应用
              </button>
            </div>
          </form>
        </div>
      )}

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
