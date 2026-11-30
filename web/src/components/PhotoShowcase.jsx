import { useEffect, useRef, useState } from 'react'
import { listTrips, listAllTripPhotos, addTripPhoto, deleteTripPhoto, addTrip } from '../data/repository'

// 网页端首页照片展示卡：网格 + 幻灯片播放 + 直接上传。仅桌面渲染，手机端走行程相册原逻辑。
export default function PhotoShowcase() {
  const [photos, setPhotos] = useState(null)
  const [trips, setTrips] = useState([])
  const [tripId, setTripId] = useState('')
  const [slideshow, setSlideshow] = useState(false)
  const [intervalSec, setIntervalSec] = useState(3)
  const [slideIndex, setSlideIndex] = useState(0)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [showSettings, setShowSettings] = useState(false)
  const fileRef = useRef(null)

  function reload() {
    listAllTripPhotos().then(setPhotos).catch(() => setError('照片读取失败'))
  }

  useEffect(() => {
    reload()
    listTrips()
      .then((list) => {
        setTrips(list)
        setTripId(String(list[0]?.id ?? ''))
      })
      .catch(() => setError('行程读取失败'))
  }, [])

  // 幻灯片自动切换
  useEffect(() => {
    if (!slideshow || !photos || photos.length < 2) return undefined
    const sec = Math.max(1, Number(intervalSec) || 3)
    const timer = setInterval(() => setSlideIndex((i) => (i + 1) % photos.length), sec * 1000)
    return () => clearInterval(timer)
  }, [slideshow, intervalSec, photos])

  async function handleFiles(e) {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (!files.length) return
    setError('')
    setUploading(true)
    let targetId = tripId
    try {
      if (!targetId) {
        // 用户明确上传时才创建默认相册，避免仅打开首页就产生空行程
        targetId = await addTrip({ name: '旅行相册', city: '', status: '已到访' })
        const list = await listTrips()
        setTrips(list)
        setTripId(String(targetId ?? list[0]?.id ?? ''))
      }
    } catch {
      setError('创建相册行程失败，请重试')
      setUploading(false)
      return
    }
    let failed = 0
    for (const file of files) {
      if (!file.type.startsWith('image/')) { failed += 1; continue }
      try {
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result || ''))
          reader.onerror = () => reject(new Error('读取失败'))
          reader.readAsDataURL(file)
        })
        // eslint-disable-next-line no-await-in-loop
        await addTripPhoto(targetId, { dataUrl, mime: file.type })
      } catch { failed += 1 }
    }
    setUploading(false)
    if (failed) setError(`${failed} 张上传失败`)
    reload()
  }

  async function handleDelete(photo) {
    if (!window.confirm('删除这张照片？')) return
    try {
      await deleteTripPhoto(photo.id)
      reload()
    } catch { setError('删除失败，请重试') }
  }

  const count = photos?.length || 0

  return (
    <div className="relative flex h-full flex-col rounded-[14px] border border-line bg-surface p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium text-ink">旅行照片</h2>
        </div>
        <button
          onClick={() => setShowSettings((v) => !v)}
          className={`btn btn-icon h-9 w-9 ${showSettings ? 'btn-primary' : 'btn-secondary'}`}
          title="照片设置"
          aria-label="照片设置"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
          </svg>
        </button>
        <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={handleFiles} />
      </div>

      {error && <p className="notice notice-danger mb-3">{error}</p>}

      {showSettings && (
        <div
          className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/40 p-4"
          onClick={() => setShowSettings(false)}
        >
          <div
            className="w-full max-w-sm rounded-[16px] border border-line bg-surface p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-medium text-ink">照片设置</h3>
            <button onClick={() => setShowSettings(false)} className="btn btn-icon-sm btn-ghost" aria-label="关闭设置">×</button>
          </div>
          <div className="space-y-3">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-dim">
            <input type="checkbox" checked={slideshow} onChange={(e) => { setSlideshow(e.target.checked); setSlideIndex(0) }} className="h-3.5 w-3.5 accent-[var(--accent)]" />
            动态幻灯片
          </label>
          {slideshow && (
            <label className="flex items-center gap-1.5 text-xs text-ink-dim">
              每
              <input
                type="number"
                min="1"
                max="60"
                value={intervalSec}
                onChange={(e) => setIntervalSec(e.target.value)}
                className="h-7 w-14 rounded-md border border-line bg-surface px-1.5 text-center text-xs text-ink"
              />
              秒切换
            </label>
          )}
          <div className="flex items-center gap-2 border-t border-line pt-3">
            <select
              value={tripId}
              onChange={(e) => setTripId(e.target.value)}
              className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink-dim"
              title="上传到哪个行程"
            >
              {trips.length === 0 && <option value="">上传时新建「旅行相册」</option>}
              {trips.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <button onClick={() => fileRef.current?.click()} disabled={uploading} className="btn btn-primary h-9 shrink-0 px-3 text-xs">
              {uploading ? '上传中…' : '+ 上传照片'}
            </button>
          </div>
          </div>
          </div>
        </div>
      )}

      {!photos && <div className="grid min-h-[200px] flex-1 grid-cols-2 gap-2">{[0, 1].map((i) => <div key={i} className="skeleton w-full" />)}</div>}

      {photos && count === 0 && (
        <div className="flex min-h-[200px] flex-1 flex-col items-center justify-center text-center">
          <p className="text-sm font-medium text-ink-dim">还没有照片</p>
          <p className="mt-1 text-xs text-ink-faint">点右上角设置按钮上传照片</p>
        </div>
      )}

      <div className="min-h-0 flex-1">
        {slideshow && count > 0 ? (
          <div className="relative h-full min-h-[280px] w-full overflow-hidden rounded-lg bg-[var(--surface-sunken)]">
            <img src={photos[slideIndex % count]?.src} alt="幻灯片" className="h-full w-full object-contain" onError={(e) => { e.currentTarget.style.opacity = '0' }} />
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/60 to-transparent px-4 py-3">
              <span className="font-mono text-xs text-white/90">{(slideIndex % count) + 1} / {count}</span>
              <button onClick={() => handleDelete(photos[slideIndex % count])} className="rounded-md bg-white/20 px-2 py-1 text-xs text-white backdrop-blur hover:bg-white/30">删除这张</button>
            </div>
            <div className="absolute inset-x-0 bottom-0 flex gap-1 px-4 pb-1">
              {photos.slice(0, 20).map((p, i) => (
                <button key={p.id} onClick={() => setSlideIndex(i)} aria-label={`第 ${i + 1} 张`} className={`h-1 flex-1 rounded-full ${i === slideIndex % count ? 'bg-white' : 'bg-white/35'}`} />
              ))}
            </div>
          </div>
        ) : (
          <div className={`grid h-full gap-2 ${count === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
            {(photos || []).map((photo) => (
              <div key={photo.id} className="group relative min-h-[150px] overflow-hidden rounded-lg bg-[var(--surface-sunken)]">
                {photo.src ? (
                  <img src={photo.src} alt="旅行照片" className="h-full w-full object-contain" />
                ) : (
                  <span className="flex h-full items-center justify-center text-[10px] text-ink-faint">无法显示</span>
                )}
                <button onClick={() => handleDelete(photo)} aria-label="删除照片" className="absolute right-1 top-1 hidden h-5 w-5 rounded-full bg-black/50 text-white group-hover:block">×</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
