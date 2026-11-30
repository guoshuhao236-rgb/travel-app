import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getTrip, listTripPhotos, addTripPhoto, deleteTripPhoto } from '../data/repository'

// 行程相册：照片存本地素材（sha256 去重），网页端存 IndexedDB，安卓端写 Data/assets
export default function TripAlbumPage() {
  const { id } = useParams()
  const fileRef = useRef(null)
  const [trip, setTrip] = useState(undefined)
  const [photos, setPhotos] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    getTrip(id).then(setTrip)
    reload()
  }, [id])

  function reload() {
    listTripPhotos(id)
      .then(setPhotos)
      .catch(() => setError('相册读取失败'))
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result || ''))
      reader.onerror = () => reject(new Error('图片读取失败'))
      reader.readAsDataURL(file)
    })
  }

  async function handleFiles(e) {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0) return
    setError('')
    setUploading(true)
    let failed = 0
    for (const file of files) {
      if (!file.type.startsWith('image/')) {
        failed += 1
        continue
      }
      try {
        // eslint-disable-next-line no-await-in-loop
        const dataUrl = await readFileAsDataUrl(file)
        // eslint-disable-next-line no-await-in-loop
        await addTripPhoto(id, { dataUrl, mime: file.type })
      } catch {
        failed += 1
      }
    }
    setUploading(false)
    if (failed > 0) setError(`${failed} 张图片上传失败，请重试`)
    reload()
  }

  async function handleDelete(photo) {
    if (!window.confirm('删除这张照片？')) return
    try {
      await deleteTripPhoto(photo.id)
      reload()
    } catch {
      setError('删除失败，请重试')
    }
  }

  return (
    <div className="relative mx-auto min-h-dvh max-w-lg px-4 pb-8 pt-6 md:max-w-3xl lg:max-w-5xl lg:px-8">
      <div className="mb-1 flex items-center justify-between gap-3">
        <Link to="/records" className="btn btn-ghost btn-sm shrink-0">← 返回</Link>
        <h1 className="min-w-0 flex-1 truncate text-center text-sm font-semibold text-ink">
          {trip?.name ? `${trip.name} · 相册` : '行程相册'}
        </h1>
        <button
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="btn btn-primary btn-sm shrink-0"
        >
          {uploading ? '上传中…' : '+ 上传'}
        </button>
      </div>

      {trip && (
        <p className="mb-4 text-xs text-ink-faint">
          {trip.city ? `${trip.city} · ` : ''}照片仅保存在本机，按内容去重
        </p>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handleFiles}
      />

      {error && <p className="notice notice-danger mb-3">{error}</p>}

      {!photos && !error && (
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="skeleton aspect-square w-full" />
          ))}
          <span className="sr-only">加载中…</span>
        </div>
      )}

      {photos && photos.length === 0 && (
        <div className="empty-state">
          <p className="text-sm font-medium text-ink">还没有照片</p>
          <p className="mt-1 text-xs text-ink-faint">点右上角「上传」添加</p>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2">
        {(photos || []).map((photo) => (
          <PhotoTile key={photo.id} photo={photo} onDelete={handleDelete} />
        ))}
      </div>
    </div>
  )
}

function PhotoTile({ photo, onDelete }) {
  const [broken, setBroken] = useState(false)
  return (
    <div className="relative aspect-square overflow-hidden rounded-xl border border-line bg-[var(--surface-sunken)]">
      {photo.src && !broken ? (
        <img
          src={photo.src}
          alt="行程照片"
          className="h-full w-full object-cover"
          onError={() => setBroken(true)}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center px-1 text-center text-xs text-ink-faint">
          图片无法显示
        </div>
      )}
      <button
        onClick={() => onDelete(photo)}
        className="btn btn-icon-sm absolute right-1.5 top-1.5 border-white/20 bg-[rgba(6,12,24,0.55)] text-white backdrop-blur-sm"
        aria-label="删除照片"
      >
        <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  )
}
