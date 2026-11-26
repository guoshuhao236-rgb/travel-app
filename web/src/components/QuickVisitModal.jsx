import { useEffect, useState } from 'react'
import { addVisit } from '../data/repository'
import { loadLastLocation, useGeolocation } from '../map/useGeolocation'
import VisitForm from './VisitForm'
import ErrorMessage from './ErrorMessage'

// 悬浮“+”快捷记录：优先自动定位，定位失败时留空让用户手填，绝不写入兜底假坐标
export default function QuickVisitModal({ onClose }) {
  const last = loadLastLocation()
  const [coords, setCoords] = useState(last ? { lat: last[1], lng: last[0] } : null)
  const { status, locate } = useGeolocation()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    locate().then((result) => {
      if (result) setCoords({ lat: result[1], lng: result[0] })
    })
  }, [locate])

  // 弹窗存在期间锁定背景滚动，避免点输入框/背景带动整页滑动
  useEffect(() => {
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
  }, [])

  async function handleSubmit(visit) {
    if (submitting) return
    setError('')
    setSubmitting(true)
    try {
      await addVisit(visit)
      onClose(true)
    } catch (err) {
      // 失败时保留弹窗与表单内容，允许直接重试
      setError(err?.message || '保存失败，请重试')
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-[rgba(3,8,18,0.55)] sm:items-center"
      onClick={(e) => e.target === e.currentTarget && onClose(false)}
    >
      <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-2xl border border-line bg-[var(--surface-2)] p-5 shadow-2xl sm:rounded-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <p className="eyebrow">Quick · 快捷</p>
            <h2 className="mt-1 text-base font-semibold text-ink">快捷记录</h2>
          </div>
          <button onClick={() => onClose(false)} className="btn btn-ghost btn-sm">
            关闭
          </button>
        </div>
        {status === 'locating' && (
          <p className="mb-2 text-xs text-ink-dim">正在获取当前位置…</p>
        )}
        {status === 'fallback' && (
          <p className="mb-2 text-xs text-amber-500">未获取到定位，请手动填写经纬度（可在地图页点选后复制）</p>
        )}
        <VisitForm
          initial={{ lat: coords?.lat ?? '', lng: coords?.lng ?? '' }}
          coords={coords}
          submitting={submitting}
          onSubmit={handleSubmit}
          onCancel={() => onClose(false)}
        />
        <ErrorMessage>{error}</ErrorMessage>
      </div>
    </div>
  )
}
