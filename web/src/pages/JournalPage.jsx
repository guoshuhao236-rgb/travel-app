import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listJournals, deleteJournal } from '../data/repository'
import BottomNav from '../components/BottomNav'
import SwipeableCard from '../components/SwipeableCard'

const PIN_KEY = 'pinnedJournals'

function loadPinnedIds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(PIN_KEY) || '[]')
    return new Set(Array.isArray(parsed) ? parsed.map(String) : [])
  } catch {
    return new Set()
  }
}

export default function JournalPage() {
  const navigate = useNavigate()
  const [journals, setJournals] = useState(null)
  const [pinnedIds, setPinnedIds] = useState(loadPinnedIds)

  useEffect(() => {
    reload()
  }, [])

  function reload() {
    listJournals().then(setJournals)
  }

  function persistPinned(next) {
    localStorage.setItem(PIN_KEY, JSON.stringify([...next]))
    setPinnedIds(next)
  }

  function handleTogglePin(j) {
    const next = new Set(pinnedIds)
    const key = String(j.id)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    persistPinned(next)
  }

  async function handleDelete(j) {
    if (!window.confirm(`删除手账「${j.title || '未命名'}」？`)) return
    await deleteJournal(j.id)
    const next = new Set(pinnedIds)
    next.delete(String(j.id))
    persistPinned(next)
    reload()
  }

  const sortedJournals = [...(journals || [])].sort(
    (a, b) => Number(pinnedIds.has(String(b.id))) - Number(pinnedIds.has(String(a.id))),
  )

  return (
    <div className="relative mx-auto min-h-dvh max-w-lg px-4 pb-24 pt-6 md:max-w-3xl lg:max-w-5xl lg:px-8">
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
        {sortedJournals.map((j) => {
          const isTravel = j.kind === 'travel'
          const pinned = pinnedIds.has(String(j.id))
          return (
            <li key={j.id}>
              <SwipeableCard
                pinned={pinned}
                onPin={() => handleTogglePin(j)}
                onDelete={() => handleDelete(j)}
                secondaryAriaLabel={pinned ? '取消置顶手账' : '置顶手账'}
                deleteAriaLabel="删除手账"
                className="p-3.5"
              >
                <button
                  onClick={() => navigate(isTravel ? `/journal/travel/${j.id}` : `/journal/${j.id}`)}
                  className="flex w-full items-center gap-3 text-left"
                >
                  {isTravel && j.cover_src && (
                    <img src={j.cover_src} alt="" className="h-12 w-12 shrink-0 rounded-lg border border-line object-cover" />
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

      <BottomNav />
    </div>
  )
}
