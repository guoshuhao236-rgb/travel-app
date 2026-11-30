import { useRef, useState } from 'react'

// 左滑卡片：卡片左移露出右侧操作区（浅黄置顶 + 红色删除）。
// 内容层的点击在展开状态下只负责收起，不触发导航。
export default function SwipeableCard({ children, pinned, onPin, onDelete, className = '', secondaryLabel, secondaryAriaLabel, deleteLabel = '删除', deleteAriaLabel = '删除' }) {
  const swipeRef = useRef(null)
  const suppressClickRef = useRef(false)
  const [x, setX] = useState(0)
  const pinText = secondaryLabel ?? (pinned ? '取消置顶' : '置顶')

  function onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    suppressClickRef.current = false
    swipeRef.current = { startX: e.clientX, startY: e.clientY, x: 0, axis: null }
  }

  function onPointerMove(e) {
    const s = swipeRef.current
    if (!s) return
    const dx = e.clientX - s.startX
    const dy = e.clientY - s.startY
    if (!s.axis) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return
      s.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      if (s.axis === 'x') e.currentTarget.setPointerCapture?.(e.pointerId)
    }
    if (s.axis !== 'x') return
    const base = x
    s.x = Math.max(-144, Math.min(0, base + dx))
    setX(s.x)
  }

  function onPointerUp() {
    const s = swipeRef.current
    swipeRef.current = null
    if (!s || s.axis !== 'x') return
    // 浏览器在 pointerup 后还会补一次 click，先吞掉它，避免刚滑开就收起或误触导航
    suppressClickRef.current = true
    setX(s.x < -72 ? -144 : 0)
  }

  function stopIfOpen(e) {
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      e.preventDefault()
      e.stopPropagation()
      return
    }
    if (x === 0) return
    e.preventDefault()
    e.stopPropagation()
    setX(0)
  }

  return (
    <div className="relative overflow-hidden rounded-xl">
      <div className="absolute inset-y-0 right-0 flex w-36 items-stretch">
        <button
          onClick={() => {
            setX(0)
            onPin?.()
          }}
          className="flex flex-1 flex-col items-center justify-center gap-1 bg-[#e8d08a] text-[#2a2110]"
          aria-label={secondaryAriaLabel ?? (pinned ? '取消置顶' : '置顶行程')}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 17v5 M8 3h8l-1 6 3 3H6l3-3-1-6Z" />
          </svg>
          <span className="text-[0.6875rem]">{pinText}</span>
        </button>
        <button
          onClick={() => {
            setX(0)
            onDelete?.()
          }}
          className="flex flex-1 flex-col items-center justify-center gap-1 bg-[var(--danger)] text-white"
          aria-label={deleteAriaLabel}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v6 M14 11v6" />
          </svg>
          <span className="text-[0.6875rem]">{deleteLabel}</span>
        </button>
      </div>
      <div
        className={`glass-card glass-card-hover relative touch-pan-y ${className}`}
        style={{ transform: `translateX(${x}px)`, transition: swipeRef.current ? 'none' : 'transform 200ms ease-out' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClickCapture={stopIfOpen}
      >
        {children}
      </div>
    </div>
  )
}
