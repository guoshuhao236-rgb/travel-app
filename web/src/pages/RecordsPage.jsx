import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { request } from '../api/client'
import { listTrips, listAllTripItems, listVisits, listJournals, deleteJournal } from '../data/repository'
import BottomNav from '../components/BottomNav'

// 记录页 = 足迹 + 手账
// 足迹按行程聚合（仅「已到访」行程进相册卡片），无 trip_id 的补录足迹单独列出
export default function RecordsPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [tab, setTab] = useState(searchParams.get('tab') === 'journal' ? '手账' : '足迹')
  const [tripGroups, setTripGroups] = useState(null)
  const [manualVisits, setManualVisits] = useState(null)
  const [journals, setJournals] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    request('/auth/me').catch((err) => {
      if (err.status === 401) navigate('/login', { replace: true })
      else setError('无法连接服务器，足迹仍可查看')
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
              }
            }),
        )
        setManualVisits(visits.filter((v) => !v.trip_id))
        setJournals(js)
      })
      .catch(() => setError('本地数据读取失败'))
  }

  async function handleDeleteJournal(e, id, title) {
    e.stopPropagation()
    if (!window.confirm(`删除手账「${title}」？`)) return
    await deleteJournal(id)
    reload()
  }

  const footprintCount = (tripGroups?.length ?? 0) + (manualVisits?.length ?? 0)
  const timelineReady = tripGroups !== null && manualVisits !== null
  const timelineEmpty = timelineReady && footprintCount === 0

  return (
    <div className="relative mx-auto min-h-dvh max-w-lg px-4 pb-24 pt-6">
      <header className="mb-4">
        <p className="eyebrow">Records · 记录</p>
        <h1 className="page-title text-gradient mt-1.5">记录</h1>
      </header>

      <div className="glass-panel mb-3 flex gap-1 p-1">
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

      <p className="mb-3 text-xs text-ink-faint">
        足迹按行程聚合，点卡片进入行程相册；手动补录的足迹单独列出
      </p>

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
                    <button
                      onClick={() => navigate(`/trips/${g.id}/album`)}
                      className="glass-card glass-card-hover w-full p-3.5 text-left"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-ink">{g.name}</span>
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
            {(journals || []).map((j) => {
              const isTravel = j.kind === 'travel'
              return (
                <li
                  key={j.id}
                  onClick={() => navigate(isTravel ? `/journal/travel/${j.id}` : `/journal/${j.id}`)}
                  className="glass-card glass-card-hover flex cursor-pointer items-center justify-between gap-3 p-3.5"
                >
                  {isTravel && j.cover_src && (
                    <img
                      src={j.cover_src}
                      alt=""
                      className="h-12 w-12 shrink-0 rounded-lg border border-line object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-ink">{j.title || (isTravel ? '未命名游记' : '未命名手账')}</p>
                    <p className="mt-0.5 truncate text-xs text-ink-faint">
                      {isTravel
                        ? `${j.city || '旅行游记'}${j.start_date ? ` · ${j.start_date}` : ''}`
                        : `${j.canvas_ratio || '4:5'} · ${j.updated_at?.slice(0, 16).replace('T', ' ')}`}
                    </p>
                  </div>
                  {isTravel && <span className="chip shrink-0">游记</span>}
                  <button
                    onClick={(e) => handleDeleteJournal(e, j.id, j.title || '未命名')}
                    className="btn btn-ghost btn-icon-sm shrink-0 text-ink-faint hover:text-[color:var(--danger)]"
                    aria-label="删除手账"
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
