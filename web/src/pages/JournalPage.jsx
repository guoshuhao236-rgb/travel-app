import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listJournals, deleteJournal } from '../data/repository'
import BottomNav from '../components/BottomNav'

export default function JournalPage() {
  const navigate = useNavigate()
  const [journals, setJournals] = useState(null)

  useEffect(() => {
    reload()
  }, [])

  function reload() {
    listJournals().then(setJournals)
  }

  async function handleDelete(e, id, title) {
    e.stopPropagation()
    if (!window.confirm(`删除手账「${title}」？`)) return
    await deleteJournal(id)
    reload()
  }

  return (
    <div className="relative mx-auto min-h-dvh max-w-lg px-4 pb-24 pt-6">
      <header className="mb-4 flex items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Journal · 手账</p>
          <h1 className="page-title text-gradient mt-1.5">手账</h1>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button onClick={() => navigate('/journal/new')} className="btn btn-secondary btn-sm">
            自由画布
          </button>
          <button onClick={() => navigate('/journal/travel/new')} className="btn btn-primary btn-sm">
            + 游记
          </button>
        </div>
      </header>

      {journals && journals.length === 0 && (
        <div className="empty-state">
          <p className="text-sm font-medium text-ink">还没有手账草稿</p>
          <p className="mt-1 text-xs text-ink-faint">点右上角「+ 新建」开始记录</p>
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
                <img src={j.cover_src} alt="" className="h-12 w-12 shrink-0 rounded-lg border border-line object-cover" />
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
                onClick={(e) => handleDelete(e, j.id, j.title || '未命名')}
                className="btn btn-ghost btn-icon-sm shrink-0 text-ink-faint hover:text-[color:var(--danger)]"
                aria-label="删除手账"
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </li>
          )
        })}
      </ul>

      <BottomNav />
    </div>
  )
}
