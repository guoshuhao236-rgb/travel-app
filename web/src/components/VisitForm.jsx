import { useEffect, useState } from 'react'
import { V1_FORM_STATUSES, VISIT_TYPES, listTrips, normalizeId } from '../data/repository'
import ErrorMessage from './ErrorMessage'

function DateField({ label, value, onChange }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <span className="date-field">
        <input
          type="date"
          lang="zh-CN"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="input date-input"
          data-empty={value ? 'false' : 'true'}
        />
        {!value && <span className="date-placeholder">年 / 月 / 日</span>}
        <svg
          viewBox="0 0 24 24"
          className="date-icon"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <rect x="3.5" y="5" width="17" height="15" rx="2" />
          <path d="M8 3v4M16 3v4M3.5 10h17" />
        </svg>
      </span>
    </label>
  )
}

// 表单不含地图交互；坐标由父组件传入（地图点选 coords 或手动输入）
export default function VisitForm({ initial, coords, hideCoords, submitting, onSubmit, onCancel, children }) {
  const [form, setForm] = useState(() => ({
    place_name: initial?.place_name || '',
    city: initial?.city || '',
    lat: initial?.lat ?? '',
    lng: initial?.lng ?? '',
    start_date: initial?.start_date || '',
    end_date: initial?.end_date || '',
    status: initial?.status || '已到访',
    type: initial?.type || '景点',
    tags: (initial?.tags || []).join('，'),
    notes: initial?.notes || '',
    trip_id: initial?.trip_id ?? '',
    cost: initial?.cost ?? '',
  }))
  const [trips, setTrips] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    listTrips().then(setTrips).catch(() => {})
  }, [])

  useEffect(() => {
    if (coords) {
      setForm((f) => ({
        ...f,
        lat: coords.lat.toFixed(6),
        lng: coords.lng.toFixed(6),
      }))
    }
  }, [coords])

  function set(field, value) {
    setForm((f) => ({ ...f, [field]: value }))
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (!form.place_name.trim()) {
      setError('请填写地点名称')
      return
    }
    const lat = Number(form.lat)
    const lng = Number(form.lng)
    if (form.lat === '' || form.lng === '' || Number.isNaN(lat) || Number.isNaN(lng) ||
        lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setError(hideCoords ? '坐标数据异常，请重新打开表单' : '请填写有效坐标（可在地图上点选）')
      return
    }
    if (!form.start_date) {
      setError('请选择开始日期')
      return
    }
    if (form.end_date && form.end_date < form.start_date) {
      setError('结束日期不能早于开始日期')
      return
    }
    setError('')
    const cost = form.cost === '' ? null : Number(form.cost)
    onSubmit({
      place_name: form.place_name.trim(),
      city: form.city.trim(),
      lat,
      lng,
      start_date: form.start_date,
      end_date: form.end_date || form.start_date,
      status: form.status,
      type: form.type,
      tags: form.tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean),
      notes: form.notes.trim(),
      trip_id: normalizeId(form.trip_id),
      cost: Number.isFinite(cost) ? cost : null,
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {children}
      <label className="block">
        <span className="label">地点名称</span>
        <input
          value={form.place_name}
          onChange={(e) => set('place_name', e.target.value)}
          placeholder="例如：西湖"
          className="input"
        />
      </label>
      <label className="block">
        <span className="label">所在城市</span>
        <input
          value={form.city}
          onChange={(e) => set('city', e.target.value)}
          placeholder="例如：杭州（用于城市统计）"
          className="input"
        />
      </label>
      {!hideCoords && (
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="label">纬度 lat</span>
            <input
              type="number"
              step="any"
              value={form.lat}
              onChange={(e) => set('lat', e.target.value)}
              className="input"
            />
          </label>
          <label className="block">
            <span className="label">经度 lng</span>
            <input
              type="number"
              step="any"
              value={form.lng}
              onChange={(e) => set('lng', e.target.value)}
              className="input"
            />
          </label>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <DateField
          label="开始日期"
          value={form.start_date}
          onChange={(value) => set('start_date', value)}
        />
        <DateField
          label="结束日期"
          value={form.end_date}
          onChange={(value) => set('end_date', value)}
        />
      </div>
      <div>
        <span className="label">状态</span>
        <div className="flex flex-wrap gap-2">
          {V1_FORM_STATUSES.map((s) => (
            <button
              type="button"
              key={s}
              onClick={() => set('status', s)}
              className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors duration-200 ${
                form.status === s
                  ? 'border-[color:var(--accent-border)] bg-accent-soft text-accent'
                  : 'border-line bg-[var(--surface-sunken)] text-ink-dim hover:text-ink'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      <div>
        <span className="label">类型</span>
        <div className="flex flex-wrap gap-2">
          {VISIT_TYPES.map((t) => (
            <button
              type="button"
              key={t}
              onClick={() => set('type', t)}
              className={`rounded-full border px-3 py-1 text-sm font-semibold transition-colors duration-200 ${
                form.type === t
                  ? 'border-[color:var(--accent-border)] bg-accent-soft text-accent'
                  : 'border-line bg-[var(--surface-sunken)] text-ink-dim hover:text-ink'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      <label className="block">
        <span className="label">标签</span>
        <input
          value={form.tags}
          onChange={(e) => set('tags', e.target.value)}
          placeholder="如：风景，美食，徒步"
          className="input"
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label">所属旅程</span>
          <select
            value={form.trip_id}
            onChange={(e) => set('trip_id', e.target.value)}
            className="input"
          >
            <option value="">不关联</option>
            {trips.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="label">消费（元）</span>
          <input
            type="number"
            step="any"
            min="0"
            value={form.cost}
            onChange={(e) => set('cost', e.target.value)}
            placeholder="选填"
            className="input"
          />
        </label>
      </div>
      <label className="block">
        <span className="label">笔记</span>
        <textarea
          value={form.notes}
          onChange={(e) => set('notes', e.target.value)}
          rows={2}
          placeholder="记录点什么…"
          className="input"
        />
      </label>
      <ErrorMessage>{error}</ErrorMessage>
      <div className="btn-row pt-1">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="btn btn-secondary"
          >
            取消
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="btn btn-primary"
        >
          {submitting ? '保存中…' : '保存足迹'}
        </button>
      </div>
    </form>
  )
}
