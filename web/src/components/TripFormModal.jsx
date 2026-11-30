import { useState } from 'react'

const statusLabel = (s) => (s === '想去' ? '计划' : s)

export default function TripFormModal({ onSubmit, onCancel }) {
  const [name, setName] = useState('')
  const [city, setCity] = useState('')
  const [status, setStatus] = useState('已到访')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    if (!name.trim()) {
      setError('请填写行程名称')
      return
    }
    setError('')
    setSubmitting(true)
    try {
      await onSubmit({ name: name.trim(), city: city.trim(), status })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(3,8,18,0.55)] sm:items-center">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-3 rounded-t-2xl border border-line bg-[var(--surface-2)] p-5 shadow-2xl sm:rounded-2xl"
      >
        <h2 className="text-base font-semibold text-ink">新建行程</h2>
        <div>
          <label className="label">行程名称</label>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="如：三亚游"
            className="input"
          />
        </div>
        <div>
          <label className="label">主要城市（用于筛选与统计）</label>
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="如：三亚"
            className="input"
          />
        </div>
        <div>
          <label className="label">状态</label>
          <div className="flex gap-2">
            {['已到访', '想去'].map((s) => (
              <button
                type="button"
                key={s}
                onClick={() => setStatus(s)}
                className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors duration-200 ${
                  status === s
                    ? s === '已到访'
                      ? 'border-[color:var(--success-border)] bg-[var(--success-soft)] text-[color:var(--success)]'
                      : 'border-[color:var(--warn-border)] bg-[var(--warn-soft)] text-[color:var(--warn)]'
                    : 'border-line bg-[var(--surface-sunken)] text-ink-dim hover:text-ink'
                }`}
              >
                {statusLabel(s)}
              </button>
            ))}
          </div>
        </div>
        {error && <p className="notice notice-danger">{error}</p>}
        <div className="btn-row pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="btn btn-secondary"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="btn btn-primary"
          >
            {submitting ? '创建中…' : '创建'}
          </button>
        </div>
      </form>
    </div>
  )
}
