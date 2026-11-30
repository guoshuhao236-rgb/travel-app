import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import html2canvas from 'html2canvas'
import { getJournal, putJournal, normalizeId } from '../data/repository'
import { resolveLocalAssetUrl } from '../data/assets'

const RATIOS = { '1:1': '1 / 1', '4:5': '4 / 5', '9:16': '9 / 16' }

let nextId = 1

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v))
}

export default function JournalEditorPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const canvasRef = useRef(null)
  const fileRef = useRef(null)
  const dragRef = useRef(null)
  const [ratio, setRatio] = useState('4:5')
  const [elements, setElements] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [editingTextId, setEditingTextId] = useState(null)
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [exporting, setExporting] = useState(false)
  // 迁移后的手账图片只存 assetId，进入编辑器时再解析成本地文件 URL
  const [assetUrls, setAssetUrls] = useState({})
  const attemptedAssets = useRef(new Set())

  useEffect(() => {
    if (!id || id === 'new') return
    getJournal(id).then((j) => {
      if (!j) return
      setTitle(j.title || '')
      setRatio(RATIOS[j.canvas_ratio] ? j.canvas_ratio : '4:5')
      const parsed = JSON.parse(j.elements_json || '[]')
      setElements(parsed)
      nextId = parsed.reduce((m, e) => Math.max(m, e.id + 1), 1)
    })
  }, [id])

  useEffect(() => {
    let cancelled = false
    const pending = elements.filter(
      (el) =>
        el.type === 'image' &&
        el.assetId &&
        !el.src &&
        !assetUrls[el.id] &&
        !attemptedAssets.current.has(el.id),
    )
    if (pending.length === 0) return undefined
    for (const el of pending) attemptedAssets.current.add(el.id)
    Promise.all(
      pending.map(async (el) => {
        try {
          return [el.id, await resolveLocalAssetUrl(el.assetId, el.assetMime)]
        } catch {
          return [el.id, null]
        }
      }),
    ).then((pairs) => {
      if (cancelled) return
      setAssetUrls((prev) => {
        const next = { ...prev }
        for (const [elId, url] of pairs) if (url) next[elId] = url
        return next
      })
    })
    return () => {
      cancelled = true
    }
  }, [elements, assetUrls])

  const selected = elements.find((e) => e.id === selectedId)

  function updateElement(elId, patch) {
    setElements((els) => els.map((e) => (e.id === elId ? { ...e, ...patch } : e)))
  }

  function handlePickImage(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const el = { id: nextId++, type: 'image', src: reader.result, xPct: 30, yPct: 30, wPct: 40 }
      setElements((els) => [...els, el])
      setSelectedId(el.id)
    }
    reader.readAsDataURL(file)
  }

  function addText() {
    const el = {
      id: nextId++,
      type: 'text',
      text: '双击编辑文字',
      xPct: 20,
      yPct: 20,
      wPct: 60,
      fontSize: 20,
      color: '#1e293b',
    }
    setElements((els) => [...els, el])
    setSelectedId(el.id)
  }

  function handleElementPointerDown(e, el) {
    if (editingTextId === el.id) return
    e.stopPropagation()
    setSelectedId(el.id)
    const rect = canvasRef.current.getBoundingClientRect()
    dragRef.current = {
      id: el.id,
      pointers: new Map([[e.pointerId, { x: e.clientX, y: e.clientY }]]),
      base: { xPct: el.xPct, yPct: el.yPct, wPct: el.wPct },
      rect,
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  function handleElementPointerMove(e, el) {
    const d = dragRef.current
    if (!d || d.id !== el.id || !d.pointers.has(e.pointerId)) return
    d.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const pts = [...d.pointers.values()]

    if (pts.length === 1) {
      // 单指拖拽：以按下时该指针位置为基准
      const start = d.startPos ?? { x: e.clientX, y: e.clientY }
      if (!d.startPos) d.startPos = start
      const dxPct = ((e.clientX - start.x) / d.rect.width) * 100
      const dyPct = ((e.clientY - start.y) / d.rect.height) * 100
      updateElement(d.id, {
        xPct: clamp(d.base.xPct + dxPct, 0, 98),
        yPct: clamp(d.base.yPct + dyPct, 0, 98),
      })
    } else if (pts.length === 2) {
      // 双指捏合：按两指距离比例缩放宽度
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
      if (d.startDist == null) d.startDist = dist
      const wPct = clamp(d.base.wPct * (dist / d.startDist), 5, 100)
      updateElement(d.id, { wPct })
    }
  }

  function handleElementPointerUp(e) {
    const d = dragRef.current
    if (d) d.pointers.delete(e.pointerId)
    if (d && d.pointers.size === 0) dragRef.current = null
  }

  function handleWheelZoom(e, el) {
    e.preventDefault()
    const factor = e.deltaY < 0 ? 1.06 : 1 / 1.06
    updateElement(el.id, { wPct: clamp(el.wPct * factor, 5, 100) })
  }

  async function handleSave() {
    const isNew = !id || id === 'new'
    const savedId = await putJournal({
      id: isNew ? undefined : normalizeId(id),
      title: title.trim() || '未命名手账',
      canvas_ratio: ratio,
      elements_json: JSON.stringify(elements),
    })
    setSelectedId(null)
    setEditingTextId(null)
    setMessage('草稿已保存')
    if (isNew && savedId) navigate(`/journal/${savedId}`, { replace: true })
    setTimeout(() => setMessage(''), 1500)
  }

  async function handleExport() {
    setExporting(true)
    setSelectedId(null)
    setEditingTextId(null)
    try {
      const canvas = await html2canvas(canvasRef.current, {
        backgroundColor: '#ffffff',
        scale: 2,
        useCORS: true,
      })
      const link = document.createElement('a')
      link.download = `${(title || '手账').trim()}.png`
      link.href = canvas.toDataURL('image/png')
      link.click()
      setMessage('已导出图片')
    } catch {
      setMessage('导出失败，请重试')
    } finally {
      setExporting(false)
      setTimeout(() => setMessage(''), 1500)
    }
  }

  function deleteSelected() {
    if (!selected) return
    setElements((els) => els.filter((e) => e.id !== selected.id))
    setSelectedId(null)
  }

  return (
    <div className="relative mx-auto flex min-h-dvh max-w-lg flex-col gap-3 px-4 pb-6 pt-6 md:max-w-3xl lg:max-w-5xl lg:px-8">
      <div className="flex items-center justify-between gap-3">
        <button onClick={() => navigate('/journal')} className="btn btn-ghost btn-sm shrink-0">
          ← 手账列表
        </button>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="手账标题"
          className="input w-44 px-2.5 py-1.5 text-sm"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {Object.keys(RATIOS).map((r) => (
          <button
            key={r}
            onClick={() => setRatio(r)}
            className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors duration-200 ${
              ratio === r
                ? 'border-[color:var(--accent-border)] bg-accent-soft text-accent'
                : 'border-line bg-[var(--surface-sunken)] text-ink-dim hover:text-ink'
            }`}
          >
            {r}
          </button>
        ))}
        <div className="ml-auto flex gap-2">
          <button
            onClick={() => fileRef.current?.click()}
            className="btn btn-secondary btn-sm"
          >
            贴图
          </button>
          <button onClick={addText} className="btn btn-secondary btn-sm">
            加文字
          </button>
        </div>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={handlePickImage} />
      </div>

      <div
        ref={canvasRef}
        onClick={() => {
          setSelectedId(null)
          setEditingTextId(null)
        }}
        className="relative w-full overflow-hidden rounded-xl border border-line bg-white shadow-[var(--shadow-card)]"
        style={{ aspectRatio: RATIOS[ratio] }}
      >
        {elements.map((el) => (
          <div
            key={el.id}
            onPointerDown={(e) => handleElementPointerDown(e, el)}
            onClick={(e) => e.stopPropagation()}
            onPointerMove={(e) => handleElementPointerMove(e, el)}
            onPointerUp={handleElementPointerUp}
            onPointerCancel={handleElementPointerUp}
            onWheel={(e) => handleWheelZoom(e, el)}
            onDoubleClick={(e) => {
              e.stopPropagation()
              if (el.type === 'text') setEditingTextId(el.id)
            }}
            className={`absolute touch-none select-none ${
              selectedId === el.id ? 'ring-2 ring-[color:var(--accent)]' : ''
            }`}
            style={{
              left: `${el.xPct}%`,
              top: `${el.yPct}%`,
              width: `${el.wPct}%`,
              zIndex: el.id,
            }}
          >
            {el.type === 'image' && (
              <>
                <img
                  src={el.src || assetUrls[el.id] || ''}
                  alt=""
                  draggable={false}
                  className="block w-full"
                />
                {selectedId === el.id && (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation()
                      deleteSelected()
                    }}
                    className="absolute -right-1.5 -top-1.5 z-20 flex h-5 w-5 items-center justify-center rounded-full bg-[color:var(--danger)] text-[11px] font-semibold leading-none text-white shadow-[var(--shadow-float)]"
                    aria-label="删除照片"
                    title="删除照片"
                  >
                    ×
                  </button>
                )}
              </>
            )}
            {el.type === 'text' && (
              <>
                {editingTextId === el.id ? (
                  <textarea
                    autoFocus
                    defaultValue={el.text}
                    onBlur={(e) => {
                      updateElement(el.id, { text: e.target.value })
                      setEditingTextId(null)
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full resize-none bg-transparent outline-none"
                    style={{ fontSize: el.fontSize, color: el.color }}
                    rows={2}
                  />
                ) : (
                  <div
                    className="whitespace-pre-wrap"
                    style={{ fontSize: el.fontSize, color: el.color }}
                  >
                    {el.text}
                  </div>
                )}
                {selectedId === el.id && (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation()
                      deleteSelected()
                    }}
                    className="absolute -right-1.5 -top-1.5 z-20 flex h-5 w-5 items-center justify-center rounded-full bg-[color:var(--danger)] text-[11px] font-semibold leading-none text-white shadow-[var(--shadow-float)]"
                    aria-label="删除文字"
                    title="删除文字"
                  >
                    ×
                  </button>
                )}
              </>
            )}
          </div>
        ))}
      </div>

      <div className="btn-row">
        <button
          onClick={handleExport}
          disabled={exporting}
          className="btn btn-secondary"
        >
          {exporting ? '导出中…' : '导出图片'}
        </button>
        <button
          onClick={handleSave}
          className="btn btn-primary"
        >
          保存草稿
        </button>
      </div>

      {message && (
        <p className="rounded-xl border border-[color:var(--success-border)] bg-[var(--success-soft)] px-3 py-2 text-center text-sm font-medium text-[color:var(--success)]">
          {message}
        </p>
      )}
    </div>
  )
}
