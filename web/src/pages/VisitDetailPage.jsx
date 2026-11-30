import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getVisit, deleteVisit, getTrip } from '../data/repository'

export default function VisitDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [visit, setVisit] = useState(undefined)
  const [tripName, setTripName] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    getVisit(id).then((v) => {
      setVisit(v ?? null)
      if (v?.trip_id) getTrip(v.trip_id).then((t) => setTripName(t?.name || ''))
    })
  }, [id])

  async function handleDelete() {
    if (!window.confirm(`确定删除「${visit.place_name}」吗？`)) return
    setBusy(true)
    await deleteVisit(id)
    navigate('/visits', { replace: true })
  }

  if (visit === undefined) {
    return (
      <div className="mx-auto min-h-dvh max-w-lg space-y-3 px-4 pt-6 md:max-w-3xl lg:max-w-5xl lg:px-8">
        <div className="skeleton h-8 w-44" />
        <div className="skeleton h-56 w-full" />
        <span className="sr-only">加载中…</span>
      </div>
    )
  }
  if (visit === null) {
    return (
      <div className="mx-auto min-h-dvh max-w-lg px-4 pt-6 md:max-w-3xl lg:max-w-5xl lg:px-8">
        <div className="empty-state">
          <p className="text-sm font-medium text-ink">该足迹不存在或已删除</p>
          <Link to="/visits" className="btn btn-secondary btn-sm mt-3">返回列表</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="relative mx-auto flex min-h-dvh max-w-lg flex-col gap-4 px-4 pb-10 pt-6 md:max-w-3xl lg:max-w-5xl lg:px-8">
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">Visit · 足迹</p>
          <h1 className="page-title text-gradient mt-1.5 truncate">{visit.place_name}</h1>
        </div>
        <Link to="/visits" className="btn btn-ghost btn-icon-sm shrink-0" aria-label="返回列表" title="返回列表">
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </Link>
      </header>

      <div className="glass-card space-y-2 p-4 text-sm text-ink">
        <p><span className="text-ink-faint">状态：</span>{visit.status}</p>
        {visit.type && <p><span className="text-ink-faint">类型：</span>{visit.type}</p>}
        <p><span className="text-ink-faint">日期：</span>{visit.start_date}{visit.end_date && visit.end_date !== visit.start_date ? ` ~ ${visit.end_date}` : ''}</p>
        <p>
          <span className="text-ink-faint">坐标：</span>
          {Number.isFinite(Number(visit.lat)) && Number.isFinite(Number(visit.lng)) && visit.lat != null && visit.lng != null
            ? `${Number(visit.lat).toFixed(5)}, ${Number(visit.lng).toFixed(5)}`
            : '未填写'}
        </p>
        {tripName && <p><span className="text-ink-faint">所属旅程：</span><Link to={`/trips/${visit.trip_id}`} className="font-semibold text-accent">{tripName}</Link></p>}
        {visit.tags?.length > 0 && (
          <p className="flex flex-wrap items-center gap-1">
            <span className="text-ink-faint">标签：</span>
            {visit.tags.map((t) => <span key={t} className="chip chip-muted">{t}</span>)}
          </p>
        )}
        {visit.cost != null && <p><span className="text-ink-faint">消费：</span>¥{visit.cost}</p>}
        {visit.notes && <p className="whitespace-pre-wrap"><span className="text-ink-faint">笔记：</span>{visit.notes}</p>}
        <p><span className="text-ink-faint">创建时间：</span>{visit.created_at?.slice(0, 10)}</p>
      </div>

      <div className="mt-2 flex justify-center">
        <button
          onClick={handleDelete}
          disabled={busy}
          className="btn btn-danger btn-sm px-6"
        >
          删除该足迹
        </button>
      </div>
    </div>
  )
}
