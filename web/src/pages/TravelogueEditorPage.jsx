import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import html2canvas from 'html2canvas'
import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { localAssetPath } from '../data/assets'
import {
  getJournal,
  putJournal,
  normalizeId,
  listTrips,
  getTrip,
  listTripItems,
  listTripPhotos,
  addTripPhoto,
} from '../data/repository'

// 旅行游记：以一次行程为单位，自动带出城市/日期/相册照片；模板化排版 + 多页 + 长图导出
// 与自由画布手账共用 journals 存储，用 kind 区分，旧记录（kind 为空）仍走画布编辑器

const TEMPLATES = [
  { id: 'classic', name: '经典', desc: '封面 + 图文顺序排' },
  { id: 'magazine', name: '杂志', desc: '通栏大图 + 标题叠加' },
  { id: 'minimal', name: '简约', desc: '小封面 + 大留白' },
]

let blockSeq = 1

function uid(prefix) {
  blockSeq += 1
  return `${prefix}-${Date.now().toString(36)}-${blockSeq}`
}

function makeTextBlock() {
  return { id: uid('t'), type: 'text', text: '' }
}

function makePhotoBlock(photo) {
  return {
    id: uid('p'),
    type: 'photo',
    asset_id: photo.asset_id,
    mime: photo.mime,
    src: photo.src,
  }
}

function makePage() {
  return { id: uid('page'), blocks: [makeTextBlock()] }
}

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024
const MAX_IMAGE_EDGE = 1600
const COMPRESS_THRESHOLD = 700 * 1024

// 相册选图/拍照：先压缩再写入行程相册，避免大图撑爆本地存储和拖慢导出
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      try {
        const width = img.naturalWidth
        const height = img.naturalHeight
        if (!width || !height) throw new Error('图片无法解析，请换一张试试')
        const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(width, height))
        if (scale === 1 && file.size <= COMPRESS_THRESHOLD) {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result || ''))
          reader.onerror = () => reject(new Error('图片读取失败，请重试'))
          reader.readAsDataURL(file)
          return
        }
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(width * scale))
        canvas.height = Math.max(1, Math.round(height * scale))
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('图片处理失败，请重试')
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.82))
      } catch (err) {
        reject(err instanceof Error ? err : new Error('图片处理失败，请重试'))
      } finally {
        URL.revokeObjectURL(url)
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('图片格式不支持或文件已损坏'))
    }
    img.src = url
  })
}

function makeDraft(trip, items, photos) {
  const days = items.map((i) => i.day).filter(Boolean).sort()
  return {
    kind: 'travel',
    title: trip.name || '未命名游记',
    trip_id: trip.id,
    trip_name: trip.name || '',
    city: trip.city || '',
    start_date: days[0] || '',
    end_date: days[days.length - 1] || '',
    cover_src: photos[0]?.src || '',
    template: 'classic',
    pages: [makePage()],
  }
}

function metaText(draft) {
  const city = draft.city || '旅行游记'
  const range = draft.start_date
    ? `${draft.start_date}${draft.end_date && draft.end_date !== draft.start_date ? ` ~ ${draft.end_date}` : ''}`
    : ''
  return range ? `${city} · ${range}` : city
}

/** 模板化排版：预览与长图导出共用同一套结构 */
function PageView({ page, index, draft, resolveSrc = (src) => src }) {
  const template = draft.template || 'classic'
  const blocks = (page.blocks || []).filter((b) => b.type === 'photo' || (b.text || '').trim())
  const cover = index === 0 ? draft.cover_src : ''
  const coverSrc = cover ? resolveSrc(cover) : ''
  const title = index === 0 ? draft.title : ''

  const body = blocks.map((block) =>
    block.type === 'photo' ? (
      <img key={block.id} className="tv-photo" src={resolveSrc(block.src)} alt="" />
    ) : (
      <p key={block.id} className="tv-text">
        {block.text}
      </p>
    ),
  )

  if (template === 'magazine') {
    return (
      <section className="tv-page tv-magazine">
        {index === 0 &&
          (coverSrc ? (
            <div className="tv-hero">
              <img className="tv-cover" src={coverSrc} alt="" />
              <span className="tv-hero-mask" aria-hidden />
              <div className="tv-hero-text">
                <h1 className="tv-title">{title}</h1>
                <p className="tv-meta">{metaText(draft)}</p>
              </div>
            </div>
          ) : (
            <div className="tv-body" style={{ paddingTop: '1.5rem' }}>
              <h1 className="tv-title" style={{ color: 'var(--text)' }}>{title}</h1>
              <p className="tv-meta">{metaText(draft)}</p>
            </div>
          ))}
        <div className="tv-body">{body}</div>
      </section>
    )
  }

  if (template === 'minimal') {
    return (
      <section className="tv-page tv-minimal">
        {index === 0 && (
          <div className="tv-head">
            {coverSrc && <img className="tv-cover" src={coverSrc} alt="" />}
            <div>
              <h1 className="tv-title">{title}</h1>
              <p className="tv-meta">{metaText(draft)}</p>
            </div>
          </div>
        )}
        {body}
      </section>
    )
  }

  return (
    <section className="tv-page tv-classic">
      {index === 0 && (
        <>
          {coverSrc && <img className="tv-cover" src={coverSrc} alt="" />}
          <h1 className="tv-title">{title}</h1>
          <p className="tv-meta">{metaText(draft)}</p>
        </>
      )}
      {body}
    </section>
  )
}

export default function TravelogueEditorPage() {
  const { id } = useParams()
  const [searchParams] = useSearchParams()
  const presetTrip = searchParams.get('trip')
  const navigate = useNavigate()
  const isNew = !id || id === 'new'

  const exportRef = useRef(null)
  const [trips, setTrips] = useState(null)
  const [draft, setDraft] = useState(null)
  const [photos, setPhotos] = useState([])
  const [title, setTitle] = useState('')
  const [pageIndex, setPageIndex] = useState(0)
  const [showPreview, setShowPreview] = useState(false)
  // 页面编辑区：新照片写入行程相册，新文字块自动聚焦
  const [photoBusy, setPhotoBusy] = useState(false)
  const [focusBlockId, setFocusBlockId] = useState('')
  const photoInputRef = useRef(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)
  // 原生导出时把本地文件 URL 预读成 dataURL，避免 html2canvas 读不到 _capacitor_file_
  const [exportImages, setExportImages] = useState({})
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    async function boot() {
      if (isNew) {
        const all = await listTrips()
        if (cancelled) return
        setTrips(all)
        if (presetTrip) await loadTrip(presetTrip)
        setLoading(false)
        return
      }
      const journal = await getJournal(normalizeId(id))
      if (cancelled) return
      if (!journal) {
        setError('游记不存在或已被删除')
        setLoading(false)
        return
      }
      if (journal.kind && journal.kind !== 'travel') {
        navigate(`/journal/${journal.id}`, { replace: true })
        return
      }
      setDraft({
        ...journal,
        kind: 'travel',
        template: journal.template || 'classic',
        pages: journal.pages?.length ? journal.pages : [makePage()],
      })
      setTitle(journal.title || '')
      setPageIndex(0)
      if (journal.trip_id) {
        const list = await listTripPhotos(journal.trip_id)
        if (!cancelled) setPhotos(list)
      }
      setLoading(false)
    }
    boot().catch(() => {
      if (!cancelled) {
        setError('数据读取失败')
        setLoading(false)
      }
    })
    return () => {
      cancelled = true
    }
  }, [id, isNew, navigate, presetTrip])

  useEffect(() => {
    if (!showPreview) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') setShowPreview(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showPreview])

  async function loadTrip(tripId) {
    const [trip, items, list] = await Promise.all([
      getTrip(normalizeId(tripId)),
      listTripItems(normalizeId(tripId)),
      listTripPhotos(normalizeId(tripId)),
    ])
    if (!trip) {
      setError('行程不存在')
      return
    }
    setDraft(makeDraft(trip, items, list))
    setTitle(trip.name || '未命名游记')
    setPhotos(list)
    setPageIndex(0)
  }

  const page = draft?.pages[pageIndex] || null

  function updatePage(pageId, updater) {
    setDraft((d) => ({
      ...d,
      pages: d.pages.map((p) => (p.id === pageId ? { ...p, blocks: updater(p.blocks) } : p)),
    }))
  }

  function updateText(blockId, text) {
    if (!page) return
    updatePage(page.id, (blocks) => blocks.map((b) => (b.id === blockId ? { ...b, text } : b)))
  }

  function addText() {
    if (!page) return
    const block = makeTextBlock()
    updatePage(page.id, (blocks) => [...blocks, block])
    setFocusBlockId(block.id)
  }

  useEffect(() => {
    if (!focusBlockId) return
    const el = document.querySelector(`[data-block-id="${focusBlockId}"]`)
    if (el instanceof HTMLTextAreaElement) {
      el.focus()
      el.setSelectionRange(el.value.length, el.value.length)
    }
    setFocusBlockId('')
  }, [focusBlockId])

  function insertPhoto(photo) {
    if (!page) return
    updatePage(page.id, (blocks) => [...blocks, makePhotoBlock(photo)])
    setDraft((d) => (d.cover_src ? d : { ...d, cover_src: photo.src }))
  }

  function removeBlock(blockId) {
    if (!page) return
    updatePage(page.id, (blocks) => blocks.filter((b) => b.id !== blockId))
  }

  async function handlePhotoInput(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !draft) return
    setMessage('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setMessage('格式不支持：请选择 JPG / PNG / WebP 照片')
      return
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setMessage('图片过大：请选择 25MB 以内的照片')
      return
    }
    setPhotoBusy(true)
    try {
      const dataUrl = await compressImage(file)
      const newId = await addTripPhoto(draft.trip_id, { dataUrl, mime: 'image/jpeg' })
      const list = await listTripPhotos(draft.trip_id)
      setPhotos(list)
      const saved = list.find((p) => String(p.id) === String(newId)) || list[0]
      if (!saved?.src) throw new Error('照片已存入相册，但插入页面失败，请重新打开游记再试')
      insertPhoto(saved)
      setMessage('已添加照片，并存入这趟行程的相册')
    } catch (err) {
      setMessage(err?.message || '照片添加失败，请重试')
    } finally {
      setPhotoBusy(false)
    }
  }

  function addPage() {
    setDraft((d) => ({ ...d, pages: [...d.pages, makePage()] }))
    setPageIndex((i) => i + 1)
    setShowPreview(false)
  }

  function deletePage() {
    if (!draft || draft.pages.length <= 1) return
    setDraft((d) => ({ ...d, pages: d.pages.filter((_, i) => i !== pageIndex) }))
    setPageIndex((i) => Math.max(0, i - 1))
  }

  async function handleSave() {
    if (!draft) return
    setSaving(true)
    setError('')
    try {
      const savedId = await putJournal({
        ...draft,
        id: isNew ? undefined : normalizeId(id),
        title: title.trim() || draft.trip_name || '未命名游记',
      })
      setMessage('游记已保存')
      if (isNew && savedId) navigate(`/journal/travel/${savedId}`, { replace: true })
      setTimeout(() => setMessage(''), 1500)
    } catch {
      setError('保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  async function buildNativeExportImages() {
    const map = {}
    const targets = []
    draft.pages.forEach((p) =>
      (p.blocks || []).forEach((b) => {
        if (b.type === 'photo' && b.asset_id && b.src && !String(b.src).startsWith('data:')) {
          targets.push({ asset_id: b.asset_id, mime: b.mime, src: b.src })
        }
      }),
    )
    if (draft.cover_src && !String(draft.cover_src).startsWith('data:')) {
      const cover = photos.find((p) => p.src === draft.cover_src)
      if (cover?.asset_id) targets.push({ asset_id: cover.asset_id, mime: cover.mime, src: draft.cover_src })
    }

    await Promise.all(
      targets.map(async (t) => {
        if (map[t.src]) return
        try {
          const { data } = await Filesystem.readFile({
            path: localAssetPath(t.asset_id, t.mime),
            directory: Directory.Data,
          })
          map[t.src] = `data:${t.mime || 'image/jpeg'};base64,${data}`
        } catch {
          // 读取失败保留原地址，交给渲染兜底
        }
      }),
    )
    return map
  }

  function waitForExportImages() {
    const imgs = Array.from(exportRef.current?.querySelectorAll('img') || [])
    return Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise((resolve) => {
              img.onload = resolve
              img.onerror = resolve
            }),
      ),
    )
  }

  async function handleExport() {
    if (!draft || !exportRef.current) return
    setExporting(true)
    setMessage('')
    try {
      // 安卓端：先把本地文件图片读成 dataURL 再渲染，并不依赖 WebView 的本地文件协议
      if (Capacitor.isNativePlatform()) {
        const map = await buildNativeExportImages()
        if (Object.keys(map).length > 0) {
          setExportImages(map)
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        }
        await waitForExportImages()
      }

      const canvas = await html2canvas(exportRef.current, {
        backgroundColor: null,
        scale: 2,
        useCORS: true,
        logging: false,
      })
      const safeName = (title || '游记').trim().replace(/[\\/:*?"<>|]/g, '_') || '游记'
      const fileName = `${safeName}-${Date.now()}.png`

      // 原生端：写入 App 缓存目录后调起系统分享面板
      if (Capacitor.isNativePlatform()) {
        let fileUri = ''
        try {
          const written = await Filesystem.writeFile({
            path: `travelogue/${fileName}`,
            data: canvas.toDataURL('image/png').split(',')[1],
            directory: Directory.Cache,
            recursive: true,
          })
          fileUri = written.uri
        } catch {
          setMessage('导出失败：图片写入本地失败，请检查存储空间后重试')
          return
        }

        try {
          const canShare = await Share.canShare()
          if (!canShare?.value) {
            setMessage('图片已生成，但系统分享不可用，请更新系统后重试')
            return
          }
          await Share.share({
            title: safeName,
            text: '我的旅行游记',
            files: [fileUri],
            dialogTitle: '分享游记长图',
          })
          setMessage('图片已生成，可在分享面板存到相册或发送')
        } catch (err) {
          if (/cancel/i.test(String(err?.message || ''))) setMessage('已取消分享')
          else setMessage('分享失败：系统分享不可用或已中断，请重试')
        }
        return
      }

      // 浏览器端：保持原有下载行为
      const link = document.createElement('a')
      link.download = `${safeName}.png`
      link.href = canvas.toDataURL('image/png')
      link.click()
      setMessage('已导出长图')
    } catch {
      setMessage('导出失败：图片渲染失败，请重试')
    } finally {
      setExportImages({})
      setExporting(false)
      setTimeout(() => setMessage(''), 3000)
    }
  }

  return (
    <div className="relative mx-auto min-h-dvh max-w-lg px-4 pb-8 pt-6 md:max-w-3xl lg:max-w-5xl lg:px-8">
      <header className="mb-4 flex items-center justify-between gap-3">
        <button onClick={() => navigate('/records?tab=journal')} className="btn btn-ghost btn-sm shrink-0">
          ← 手账列表
        </button>
        {draft ? (
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="游记标题"
            aria-label="游记标题"
            className="min-w-0 flex-1 border-b border-transparent bg-transparent pb-0.5 text-right text-sm font-semibold text-ink outline-none transition-colors duration-200 placeholder:text-ink-faint focus:border-[color:var(--accent-border)]"
          />
        ) : (
          <p className="truncate text-xs text-ink-faint">
            {trips ? `${trips.length} 趟行程可选` : '旅行游记'}
          </p>
        )}
      </header>

      {error && <p className="notice notice-danger mb-3">{error}</p>}
      {message && (
        <p className="mb-3 rounded-xl border border-[color:var(--success-border)] bg-[var(--success-soft)] px-3 py-2 text-center text-sm font-medium text-[color:var(--success)]">
          {message}
        </p>
      )}

      {loading && <div className="skeleton h-40 w-full" />}

      {!loading && !draft && (
        <div className="space-y-3">
          <p className="text-sm font-semibold text-ink">选择一趟行程开写</p>
          <p className="text-xs text-ink-faint">封面、城市、日期和照片会从这趟行程自动带出</p>
          {(trips || []).length === 0 && (
            <div className="empty-state">
              <p className="text-sm font-medium text-ink">还没有行程</p>
              <button onClick={() => navigate('/trips')} className="btn btn-secondary btn-sm mt-3">
                去新建行程
              </button>
            </div>
          )}
          <ul className="space-y-2">
            {(trips || []).map((t) => (
              <li key={t.id}>
                <button
                  onClick={() => loadTrip(t.id)}
                  className="glass-card glass-card-hover flex w-full items-center justify-between gap-3 p-3.5 text-left"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">{t.name || '未命名行程'}</span>
                    <span className="mt-0.5 block text-xs text-ink-faint">{t.city || '未填城市'}</span>
                  </span>
                  <span className="chip shrink-0">{t.status || '行程'}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!loading && draft && (
        <>
          <div className="mb-3">
            <p className="mb-2 text-xs font-semibold tracking-wide text-ink-dim">版式模板</p>
            <div className="flex gap-1.5">
              {TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setDraft((d) => ({ ...d, template: t.id }))}
                  className={`flex-1 rounded-xl border px-2 py-2 text-center transition-colors duration-200 ${
                    draft.template === t.id
                      ? 'border-[color:var(--accent-border)] bg-accent-soft text-accent'
                      : 'border-line bg-[var(--surface-sunken)] text-ink-dim'
                  }`}
                >
                  <span className="block text-xs font-semibold">{t.name}</span>
                  <span className="mt-0.5 block text-[0.625rem] opacity-80">{t.desc}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="mb-3">
            <p className="mb-2 text-xs font-semibold tracking-wide text-ink-dim">行程照片（点击插入本页）</p>
            {photos.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line px-3 py-4 text-center text-xs text-ink-faint">
                这趟行程还没有照片，可先去行程相册上传
              </p>
            ) : (
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                {photos.map((photo) => (
                  <button
                    key={photo.id}
                    onClick={() => insertPhoto(photo)}
                    className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-line"
                    aria-label="插入这张照片"
                  >
                    <img src={photo.src} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setPageIndex((i) => Math.max(0, i - 1))}
              disabled={pageIndex === 0}
              className="btn btn-ghost btn-sm"
            >
              上一页
            </button>
            <span className="text-xs font-semibold text-ink-dim">
              第 {pageIndex + 1} / {draft.pages.length} 页
            </span>
            <button
              onClick={() => setPageIndex((i) => Math.min(draft.pages.length - 1, i + 1))}
              disabled={pageIndex >= draft.pages.length - 1}
              className="btn btn-ghost btn-sm"
            >
              下一页
            </button>
            <button onClick={addPage} className="btn btn-secondary btn-sm ml-auto">
              + 新页
            </button>
            <button
              onClick={deletePage}
              disabled={draft.pages.length <= 1}
              className="btn btn-ghost btn-sm text-[color:var(--danger)]"
            >
              删本页
            </button>
            <button
              onClick={() => setShowPreview(true)}
              className="btn btn-secondary btn-sm"
            >
              预览排版
            </button>
          </div>

          <section className="glass-card mb-3 space-y-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="eyebrow shrink-0">Page {pageIndex + 1}</span>
                <div className="flex items-center gap-1.5">
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handlePhotoInput}
                  />
                  <button
                    onClick={() => photoInputRef.current?.click()}
                    disabled={photoBusy}
                    className="btn btn-secondary btn-sm"
                  >
                    {photoBusy ? '处理中…' : '+ 照片'}
                  </button>
                  <button onClick={addText} className="btn btn-secondary btn-sm">
                    + 文字
                  </button>
                </div>
              </div>

              {page.blocks.map((block) =>
                block.type === 'photo' ? (
                  <figure key={block.id} className="relative overflow-hidden rounded-xl border border-line">
                    <img src={block.src} alt="" className="w-full object-cover" />
                    <button
                      onClick={() => removeBlock(block.id)}
                      className="btn btn-icon-sm absolute right-1.5 top-1.5 border-white/20 bg-[rgba(6,12,24,0.55)] text-white"
                      aria-label="移除这张照片"
                    >
                      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                        <path d="M6 6l12 12M18 6 6 18" />
                      </svg>
                    </button>
                  </figure>
                ) : (
                  <div key={block.id} className="flex items-start gap-2">
                    <textarea
                      data-block-id={block.id}
                      value={block.text}
                      onChange={(e) => updateText(block.id, e.target.value)}
                      placeholder="写点这一程的故事…"
                      rows={4}
                      className="input min-h-24 flex-1 resize-y leading-relaxed"
                    />
                    <button
                      onClick={() => removeBlock(block.id)}
                      className="btn btn-ghost btn-icon-sm mt-1 text-ink-faint hover:text-[color:var(--danger)]"
                      aria-label="删除这一段"
                    >
                      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                        <path d="M6 6l12 12M18 6 6 18" />
                      </svg>
                    </button>
                  </div>
                ),
              )}
          </section>

          <div className="btn-row">
            <button onClick={handleExport} disabled={exporting} className="btn btn-secondary">
              {exporting ? '导出中…' : '导出长图'}
            </button>
            <button onClick={handleSave} disabled={saving} className="btn btn-primary">
              {saving ? '保存中…' : '保存游记'}
            </button>
          </div>

          <p className="mt-2 text-center text-[0.6875rem] text-ink-faint">
            长图按当前模板导出全部页面；手机端导出后可用系统分享保存到相册
          </p>

          {showPreview && (
            <div
              className="fixed inset-0 z-50 flex items-stretch justify-center bg-[rgba(3,8,18,0.7)] p-3 sm:items-center"
              role="dialog"
              aria-modal="true"
              aria-label="整篇预览"
              onClick={() => setShowPreview(false)}
            >
              <div
                className="glass-panel flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-2 border-b border-line px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">整篇预览</p>
                    <p className="truncate text-[0.6875rem] text-ink-faint">
                      共 {draft.pages.length} 页 ·{' '}
                      {TEMPLATES.find((t) => t.id === draft.template)?.name || '经典'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button onClick={handleExport} disabled={exporting} className="btn btn-primary btn-sm">
                      {exporting ? '导出中…' : '导出长图'}
                    </button>
                    <button
                      onClick={() => setShowPreview(false)}
                      className="btn btn-icon-sm border border-line text-ink-dim"
                      aria-label="关闭预览"
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                        <path d="M6 6l12 12M18 6 6 18" />
                      </svg>
                    </button>
                  </div>
                </div>

                {/* 与导出共用 PageView 与当前模板，按页顺序拼成整篇预览 */}
                <div className="overflow-y-auto overscroll-contain p-2.5">
                  <div className="mx-auto w-full max-w-[480px] overflow-hidden rounded-xl border border-line shadow-[var(--shadow-card)]">
                    {draft.pages.map((p, i) => (
                      <PageView key={p.id} page={p} index={i} draft={{ ...draft, title }} />
                    ))}
                    <p className="py-3 text-center text-[0.6875rem]" style={{ color: 'var(--text-faint)' }}>
                      Traveler · {metaText({ ...draft, title })}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 离屏渲染：用于导出全部页面的长图 */}
          <div
            ref={exportRef}
            aria-hidden
            className="pointer-events-none fixed left-[-10000px] top-0 w-[720px] overflow-hidden"
            style={{ background: 'var(--bg-base)' }}
          >
            {draft.pages.map((p, i) => (
              <PageView
                key={p.id}
                page={p}
                index={i}
                draft={{ ...draft, title }}
                resolveSrc={(src) => exportImages[src] || src}
              />
            ))}
            <p className="py-3 text-center text-[0.6875rem]" style={{ color: 'var(--text-faint)' }}>
              Traveler · {metaText({ ...draft, title })}
            </p>
          </div>
        </>
      )}
    </div>
  )
}
