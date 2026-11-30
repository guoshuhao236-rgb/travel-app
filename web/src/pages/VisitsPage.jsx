import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { listFootprints } from '../data/footprints'

// V1-04 足迹列表：与记录页/地图共用统一足迹视图（含行程"已到访"日程）
export default function VisitsPage() {
  const navigate = useNavigate()
  const [visits, setVisits] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    listFootprints().then(setVisits).catch(() => setError('本地数据读取失败'))
  }, [])

  return (
    <div className="relative mx-auto flex min-h-dvh max-w-lg flex-col gap-3 px-4 pb-10 pt-6 md:max-w-3xl lg:max-w-5xl lg:px-8">
      <header className="flex items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Visits · 足迹</p>
          <h1 className="page-title text-gradient mt-1.5">我的足迹</h1>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Link to="/map" className="btn btn-ghost btn-icon-sm" aria-label="地图" title="地图">
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20V6.5Z" />
              <path d="M9 4v13.5M15 6.5V20" />
            </svg>
          </Link>
          <Link to="/" className="btn btn-ghost btn-icon-sm" aria-label="首页" title="首页">
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M3 10.5 12 3l9 7.5" />
              <path d="M5.5 9.5V21h13V9.5" />
            </svg>
          </Link>
          <Link to="/visits/new" className="btn btn-primary btn-sm">+ 补录</Link>
        </div>
      </header>

      <p className="-mt-1 text-xs text-ink-faint">已同步行程中「已到访」的日程</p>

      {error && <p className="notice notice-danger">{error}</p>}
      {!visits && !error && (
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-[4.25rem] w-full" />
          ))}
          <span className="sr-only">加载中…</span>
        </div>
      )}
      {visits && visits.length === 0 && (
        <div className="empty-state">
          <p className="text-sm font-medium text-ink">还没有足迹</p>
          <p className="mt-1 text-xs text-ink-faint">先补录一条吧</p>
        </div>
      )}

      <ul className="space-y-2.5">
        {(visits || []).map((v) => (
          <li key={v.key}>
            <button
              onClick={() => navigate(v.href)}
              className="glass-card glass-card-hover w-full p-3.5 text-left"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-semibold text-ink">{v.place_name}</span>
                <span className={`chip shrink-0 ${v.status === '已到访' ? 'chip-success' : 'chip-warn'}`}>
                  {v.status}
                </span>
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-faint">
                <span>
                  {v.start_date}
                  {v.end_date && v.end_date !== v.start_date ? ` ~ ${v.end_date}` : ''}
                </span>
                {v.kind === 'trip' && (
                  <span className="chip chip-muted">行程{v.tripName ? ` · ${v.tripName}` : ''}</span>
                )}
              </p>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
