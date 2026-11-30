import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { request } from '../api/client'
import { clearToken } from '../auth/token'
import { listFootprints } from '../data/footprints'
import QuickVisitModal from '../components/QuickVisitModal'
import BottomNav from '../components/BottomNav'
import DesktopOverview from '../components/DesktopOverview'

export default function HomePage() {
  const navigate = useNavigate()
  const [visits, setVisits] = useState(null)
  const [error, setError] = useState('')
  const [showQuick, setShowQuick] = useState(false)

  useEffect(() => {
    request('/auth/me').catch((err) => {
      if (err.status === 401) navigate('/login', { replace: true })
      else setError('无法连接服务器，足迹仍可查看')
    })
    reload()
  }, [navigate])

  function reload() {
    listFootprints().then(setVisits).catch(() => setError('本地数据读取失败'))
  }

  function handleLogout() {
    clearToken()
    navigate('/login', { replace: true })
  }

  return (
    <div className="relative mx-auto min-h-dvh w-full max-w-lg px-4 pb-20 pt-6 has-fab md:flex md:h-dvh md:min-h-0 md:flex-col md:overflow-hidden md:pb-0 md:max-w-3xl md:px-6 md:pt-5 lg:max-w-5xl lg:px-8">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-60 overflow-hidden">
        <div className="tech-grid absolute inset-0 opacity-70" />
      </div>

      <header className="relative mb-5 flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Traveler · Timeline</p>
          <h1 className="page-title text-gradient mt-1.5">足迹时间轴</h1>
        </div>
        <button
          onClick={() => navigate('/profile')}
          className="btn btn-secondary btn-icon mt-1"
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
      </header>

      {error && <p className="notice notice-danger relative mb-3">{error}</p>}

      {visits && <DesktopOverview visits={visits} />}

      {!visits && !error && (
        <div className="relative space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-[4.75rem] w-full" />
          ))}
          <span className="sr-only">加载中…</span>
        </div>
      )}

      {visits && visits.length === 0 && (
        <div className="empty-state relative md:hidden">
          <div className="mb-3 flex justify-center">
            <svg
              viewBox="0 0 24 24"
              className="h-7 w-7 text-accent"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11Z" />
              <circle cx="12" cy="10" r="2.5" />
            </svg>
          </div>
          <p className="text-sm font-medium text-ink">还没有足迹</p>
          <p className="mt-1 text-xs text-ink-faint">点右上角 + 记录第一条</p>
        </div>
      )}

      <ol className="relative ml-1.5 space-y-3 pl-5 md:hidden">
        <span aria-hidden className="timeline-line absolute bottom-3 left-0 top-3 w-px" />
        {(visits || []).map((v) => (
          <li key={v.key} className="relative">
            <span
              aria-hidden
              className="timeline-dot absolute -left-[25px] top-[1.15rem] h-2.5 w-2.5 rounded-full"
              style={{
                background: v.status === '已到访' ? 'var(--success)' : 'var(--warn)',
                '--dot-glow': v.status === '已到访' ? 'rgba(16, 185, 129, 0.45)' : 'rgba(245, 158, 11, 0.45)',
              }}
            />
            <button
              onClick={() => navigate(v.href)}
              className="glass-card glass-card-hover w-full p-3.5 text-left"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{v.place_name}</p>
                  <p className="mt-1 text-[0.6875rem] tracking-wide text-ink-faint">
                    {v.start_date}
                    {v.end_date && v.end_date !== v.start_date ? ` ~ ${v.end_date}` : ''}
                  </p>
                </div>
                <span className={`chip shrink-0 ${v.status === '已到访' ? 'chip-success' : 'chip-warn'}`}>
                  {v.status}
                </span>
              </div>
              {v.kind === 'trip' && (
                <p className="mt-2 flex items-center gap-1.5 text-[0.6875rem] text-ink-faint">
                  <svg
                    viewBox="0 0 24 24"
                    className="h-3.5 w-3.5 text-accent"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden
                  >
                    <path d="M21 3 10.5 13.5M21 3l-6.5 18-4-8-8-4L21 3Z" />
                  </svg>
                  <span className="truncate">{v.tripName ? `行程 · ${v.tripName}` : '行程'}</span>
                </p>
              )}
            </button>
          </li>
        ))}
      </ol>

      <button
        onClick={() => setShowQuick(true)}
        className="fab"
        aria-label="快捷记录"
        title="快捷记录"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-6 w-6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>

      <button
        onClick={handleLogout}
        className="desktop-logout"
        aria-label="退出登录"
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

      {showQuick && (
        <QuickVisitModal
          onClose={(saved) => {
            setShowQuick(false)
            if (saved) reload()
          }}
        />
      )}

      <BottomNav />
    </div>
  )
}
