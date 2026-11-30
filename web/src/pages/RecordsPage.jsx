import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { request } from '../api/client'
import { clearToken } from '../auth/token'
import { listTrips, listAllTripItems, listVisits, listJournals, deleteJournal, updateTrip, deleteTrip } from '../data/repository'
import BottomNav from '../components/BottomNav'
import SwipeableCard from '../components/SwipeableCard'
import useMouseDragScroll from '../useMouseDragScroll'

const JOURNAL_PIN_KEY = 'pinnedJournals'

function loadPinnedJournalIds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(JOURNAL_PIN_KEY) || '[]')
    return new Set(Array.isArray(parsed) ? parsed.map(String) : [])
  } catch {
    return new Set()
  }
}

// 记录页 = 足迹 + 手账
// 足迹按行程聚合（仅「已到访」行程进相册卡片），无 trip_id 的补录足迹单独列出
export default function RecordsPage() {
  const navigate = useNavigate()
  const scrollRef = useMouseDragScroll()
  const [searchParams] = useSearchParams()
  const [tab, setTab] = useState(searchParams.get('tab') === 'journal' ? '手账' : '足迹')
  const [tripGroups, setTripGroups] = useState(null)
  const [manualVisits, setManualVisits] = useState(null)
  const [journals, setJournals] = useState(null)
  const [pinnedJournalIds, setPinnedJournalIds] = useState(loadPinnedJournalIds)
  const [error, setError] = useState('')

  useEffect(() => {
    request('/auth/me').catch((err) => {
      if (err.status === 401) navigate('/login', { replace: true })
    })
    reload()
  }, [navigate])

  function reload() {
    Promise.all([listTrips(), listAllTripItems(), listVisits(), listJournals()])
      .then(([trips, allItems, visits, js]) => {
        const itemsByTrip = {}
        for (const item of allItems) {
          if (!item.trip_id) continue
          ;(itemsByTrip[item.trip_id] ||= []).push(item)
        }
        setTripGroups(
          trips
            .filter((t) => (t.status === '想去' ? '想去' : '已到访') === '已到访')
            .map((t) => {
              const items = itemsByTrip[t.id] || []
              const days = items.map((i) => i.day).filter(Boolean).sort()
              return {
                id: t.id,
                name: t.name || '未命名行程',
                city: t.city || '',
                start: days[0] || '',
                end: days[days.length - 1] || '',
                itemCount: items.length,
                pinned: !!t.pinned,
              }
            }),
        )
        setManualVisits(visits.filter((v) => !v.trip_id))
        setJournals(js)
      })
      .catch(() => setError('本地数据读取失败'))
  }

  function handleLogout() {
    clearToken()
    navigate('/login', { replace: true })
  }

  function persistPinnedJournals(next) {
    localStorage.setItem(JOURNAL_PIN_KEY, JSON.stringify([...next]))
    setPinnedJournalIds(next)
  }

  function handleTogglePinJournal(j) {
    const next = new Set(pinnedJournalIds)
    const key = String(j.id)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    persistPinnedJournals(next)
  }

  async function handleDeleteJournal(j) {
    if (!window.confirm(`删除手账「${j.title || '未命名'}」？`)) return
    await deleteJournal(j.id)
    const next = new Set(pinnedJournalIds)
    next.delete(String(j.id))
    persistPinnedJournals(next)
    reload()
  }

  async function handleTogglePin(t) {
    try {
      await updateTrip({ ...t, status: '已到访', pinned: !t.pinned })
      setError('')
      reload()
    } catch (err) {
      setError(err?.message || '更新置顶失败，请重试')
    }
  }

  async function handleDeleteTrip(t) {
    if (!window.confirm(`删除行程「${t.name}」？`)) return
    try {
      await deleteTrip(t.id)
      reload()
    } catch (err) {
      setError(err?.message || '删除失败，请重试')
    }
  }

  const footprintCount = (tripGroups?.length ?? 0) + (manualVisits?.length ?? 0)
  const timelineReady = tripGroups !== null && manualVisits !== null
  const timelineEmpty = timelineReady && footprintCount === 0
  const sortedJournals = [...(journals || [])].sort(
    (a, b) => Number(pinnedJournalIds.has(String(b.id))) - Number(pinnedJournalIds.has(String(a.id))),
  )

  return (
    <div ref={scrollRef} className="relative mx-auto min-h-dvh max-w-lg px-4 pb-24 pt-6 md:max-w-3xl lg:max-w-5xl lg:px-8">
      <header className="mb-4 flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Records · 记录</p>
          <h1 className="page-title text-gradient mt-1.5">记录</h1>
        </div>
        <div className="mt-1 flex shrink-0 items-center gap-2">
          <button
            onClick={() => navigate('/profile')}
            className="btn btn-secondary btn-icon"
            aria-label="我的"
            title="我的"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-[18px] w-[18px]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M12 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" />
              <path d="M5 20a7 7 0 0 1 14 0" />
            </svg>
          </button>
          <button
            onClick={handleLogout}
            className="btn btn-secondary btn-icon hidden md:inline-flex"
            aria-label="退出登录"
            title="退出登录"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-[18px] w-[18px]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
              <path d="M10 17l5-5-5-5" />
              <path d="M15 12H3" />
            </svg>
          </button>
        </div>
      </header>

      <div className="glass-panel sticky top-0 z-20 mb-3 flex gap-1 p-1">
        {['足迹', '手账'].map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors duration-200 ${
              tab === t
                ? 'border-[color:var(--accent-border)] bg-accent-soft text-accent'
                : 'border-transparent text-ink-dim hover:text-ink'
            }`}
          >
            {t}（{t === '足迹' ? footprintCount : journals?.length ?? 0}）
          </button>
        ))}
      </div>

      {error && <p className="notice notice-danger mb-3">{error}</p>}

      {tab === '足迹' && (
        <>
          {!timelineReady && !error && (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton h-[4.5rem] w-full" />
              ))}
              <span className="sr-only">加载中…</span>
            </div>
          )}
          {timelineEmpty && (
            <div className="empty-state">
              <p className="text-sm font-medium text-ink">还没有足迹</p>
              <p className="mt-1 text-xs text-ink-faint">
                在「行程」中标记为已到访后会自动汇总到这里，也可回首页补录
              </p>
            </div>
          )}

          {tripGroups && tripGroups.length > 0 && (
            <section className="mb-6">
              <h2 className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-ink-dim">
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent" />
                行程
              </h2>
              <ul className="space-y-2.5">
                {tripGroups.map((g) => (
                  <li key={g.id}>
                    <SwipeableCard
                      pinned={g.pinned}
                      onPin={() => handleTogglePin(g)}
                      onDelete={() => handleDeleteTrip(g)}
                      className="p-3.5"
                    >
                      <button onClick={() => navigate(`/trips/${g.id}/album`)} className="block w-full text-left">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold text-ink">
                            {g.pinned && <span className="mr-1.5 text-[color:var(--accent)]">置顶</span>}
                            {g.name}
                          </span>
                          <span className="chip shrink-0">相册</span>
                        </div>
                        <p className="mt-1 text-xs text-ink-faint">
                          {g.city && `${g.city} · `}
                          {g.start
                            ? `${g.start}${g.end && g.end !== g.start ? ` ~ ${g.end}` : ''}`
                            : '暂无日程'}
                          {' · '}
                          {g.itemCount} 个点位
                        </p>
                      </button>
                    </SwipeableCard>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {manualVisits && manualVisits.length > 0 && (
            <section>
              <h2 className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-ink-dim">
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent" />
                补录足迹
              </h2>
              <ol className="relative ml-1.5 space-y-3 pl-5">
                <span aria-hidden className="timeline-line absolute bottom-3 left-0 top-3 w-px" />
                {manualVisits.map((v) => (
                  <li key={v.id} className="relative">
                    <span
                      aria-hidden
                      className="timeline-dot absolute -left-[25px] top-4 h-2.5 w-2.5 rounded-full"
                      style={{
                        background: v.status === '已到访' ? 'var(--success)' : 'var(--warn)',
                        '--dot-glow':
                          v.status === '已到访' ? 'rgba(16, 185, 129, 0.45)' : 'rgba(245, 158, 11, 0.45)',
                      }}
                    />
                    <button
                      onClick={() => navigate(`/visits/${v.id}`)}
                      className="glass-card glass-card-hover w-full p-3.5 text-left"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-ink">{v.place_name}</span>
                        <span className={`chip shrink-0 ${v.status === '已到访' ? 'chip-success' : 'chip-warn'}`}>
                          {v.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-ink-faint">
                        {v.start_date || '未填日期'}
                        {v.end_date && v.end_date !== v.start_date ? ` ~ ${v.end_date}` : ''}
                      </p>
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </>
      )}

      {tab === '手账' && (
        <>
          <div className="btn-row mb-3">
            <button
              onClick={() => navigate('/journal/new')}
              className="btn btn-secondary"
            >
              自由画布
            </button>
            <button
              onClick={() => navigate('/journal/travel/new')}
              className="btn btn-primary"
            >
              + 旅行游记
            </button>
          </div>

          {journals && journals.length === 0 && (
            <div className="empty-state">
              <p className="text-sm font-medium text-ink">还没有手账草稿</p>
              <p className="mt-1 text-xs text-ink-faint">把照片和文字拼成一页</p>
            </div>
          )}

          <ul className="space-y-2.5">
            {sortedJournals.map((j) => {
              const isTravel = j.kind === 'travel'
              const pinned = pinnedJournalIds.has(String(j.id))
              return (
                <li key={j.id}>
                  <SwipeableCard
                    pinned={pinned}
                    onPin={() => handleTogglePinJournal(j)}
                    onDelete={() => handleDeleteJournal(j)}
                    secondaryAriaLabel={pinned ? '取消置顶手账' : '置顶手账'}
                    deleteAriaLabel="删除手账"
                    className="p-3.5"
                  >
                    <button
                      onClick={() => navigate(isTravel ? `/journal/travel/${j.id}` : `/journal/${j.id}`)}
                      className="flex w-full items-center gap-3 text-left"
                    >
                      {isTravel && j.cover_src && (
                        <img
                          src={j.cover_src}
                          alt=""
                          className="h-12 w-12 shrink-0 rounded-lg border border-line object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-ink">
                          {pinned && <span className="mr-1.5 text-[color:var(--accent)]">置顶</span>}
                          {j.title || (isTravel ? '未命名游记' : '未命名手账')}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-ink-faint">
                          {isTravel
                            ? `${j.city || '旅行游记'}${j.start_date ? ` · ${j.start_date}` : ''}`
                            : `${j.canvas_ratio || '4:5'} · ${j.updated_at?.slice(0, 16).replace('T', ' ')}`}
                        </p>
                      </div>
                      {isTravel && <span className="chip shrink-0">游记</span>}
                    </button>
                  </SwipeableCard>
                </li>
              )
            })}
          </ul>
        </>
      )}

      <BottomNav />
    </div>
  )
}
