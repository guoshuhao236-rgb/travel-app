import { useEffect, useRef } from 'react'

const INTERACTIVE_SELECTOR = 'a,button,input,textarea,select,label,[role="button"],[role="dialog"]'

function findScrollParent(node) {
  let current = node?.parentElement
  while (current) {
    const overflowY = window.getComputedStyle(current).overflowY
    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      current.scrollHeight > current.clientHeight + 1
    ) {
      return current
    }
    current = current.parentElement
  }
  return document.scrollingElement || document.documentElement
}

// 桌面端按住内容纵向拖动时，让内容跟随指针方向滚动。
// 手机和平板保留原生触摸滚动，横向左滑卡片仍由 SwipeableCard 处理。
export default function useMouseDragScroll() {
  const ref = useRef(null)

  useEffect(() => {
    const root = ref.current
    if (!root) return

    let drag = null
    let previousUserSelect = ''
    let suppressClick = false

    function onPointerDown(e) {
      if (e.pointerType !== 'mouse' || e.button !== 0) return
      if (e.target instanceof Element && e.target.closest(INTERACTIVE_SELECTOR)) return
      const scroller = findScrollParent(root)
      if (!scroller || scroller.scrollHeight <= scroller.clientHeight + 1) return
      drag = { startY: e.clientY, startTop: scroller.scrollTop, scroller, active: false }
    }

    function onPointerMove(e) {
      if (!drag) return
      const dy = e.clientY - drag.startY
      if (!drag.active) {
        if (Math.abs(dy) < 6) return
        drag.active = true
        previousUserSelect = document.body.style.userSelect
        document.body.style.userSelect = 'none'
      }
      drag.scroller.scrollTop = drag.startTop - dy
    }

    function finish() {
      if (!drag) return
      if (drag.active) {
        suppressClick = true
        document.body.style.userSelect = previousUserSelect
        window.setTimeout(() => {
          suppressClick = false
        }, 0)
      }
      drag = null
    }

    function onClickCapture(e) {
      if (!suppressClick) return
      e.preventDefault()
      e.stopPropagation()
      suppressClick = false
    }

    root.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
    window.addEventListener('blur', finish)
    root.addEventListener('click', onClickCapture, true)

    return () => {
      root.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
      window.removeEventListener('blur', finish)
      root.removeEventListener('click', onClickCapture, true)
      if (drag?.active) document.body.style.userSelect = previousUserSelect
    }
  }, [])

  return ref
}
