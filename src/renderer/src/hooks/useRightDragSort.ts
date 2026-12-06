import { useCallback, useEffect, useRef, useState } from 'react'

/** 超过该像素距离才算拖动，避免右键手抖误触排序 */
const DRAG_THRESHOLD = 5

interface DragSession {
  active: boolean
  from: number | null
  startX: number
  startY: number
  isDragging: boolean
  currentDrop: number | null
  triggerEl: HTMLElement | null
  contextPoint: { x: number; y: number } | null
  skipIntercept: boolean
}

/**
 * 右键拖动排序。
 *
 * Radix ContextMenu 由 contextmenu 事件直接打开，而拖动需要从 pointerdown 开始追踪，
 * 两者会冲突。这里在 trigger 的 onContextMenu 里 preventDefault 拦住 Radix，
 * 待 pointerup 判定：拖动则执行排序；纯右键点击则补发一次 contextmenu 事件，
 * 让 Radix 以正确的鼠标坐标打开菜单。
 */
export function useRightDragSort(onReorder: (from: number, to: number) => void) {
  const [openIndex, setOpenIndex] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)
  const [dragFrom, setDragFrom] = useState<number | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)

  const session = useRef<DragSession>({
    active: false,
    from: null,
    startX: 0,
    startY: 0,
    isDragging: false,
    currentDrop: null,
    triggerEl: null,
    contextPoint: null,
    skipIntercept: false
  })

  const onPointerDown = useCallback((event: React.PointerEvent<HTMLElement>, index: number) => {
    if (event.button !== 2) return
    const s = session.current
    s.active = true
    s.from = index
    s.startX = event.clientX
    s.startY = event.clientY
    s.isDragging = false
    s.currentDrop = null
    s.triggerEl = event.currentTarget
    s.contextPoint = null
    s.skipIntercept = false
    setOpenIndex(null)
  }, [])

  /** 传给 ContextMenuTrigger，拦住 Radix 的自动打开 */
  const interceptContextMenu = useCallback((event: React.MouseEvent<HTMLElement>) => {
    const s = session.current
    if (s.skipIntercept) {
      s.skipIntercept = false
      return
    }
    s.contextPoint = { x: event.clientX, y: event.clientY }
    event.preventDefault()
  }, [])

  const handleMenuOpenChange = useCallback((index: number, open: boolean) => {
    setOpenIndex((prev) => (open ? index : prev === index ? null : prev))
  }, [])

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const s = session.current
      if (!s.active || s.from === null) return
      if (!s.isDragging && Math.hypot(event.clientX - s.startX, event.clientY - s.startY) < DRAG_THRESHOLD) return
      if (!s.isDragging) {
        s.isDragging = true
        setDragging(true)
        setDragFrom(s.from)
        setOpenIndex(null)
      }
      const el = document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null
      const item = el?.closest<HTMLElement>('[data-sort-index]')
      const idx = item ? Number(item.getAttribute('data-sort-index')) : null
      const next = idx !== null && Number.isInteger(idx) ? idx : null
      if (next !== s.currentDrop) {
        s.currentDrop = next
        setDropIndex(next)
      }
    }

    const onUp = (event: PointerEvent) => {
      const s = session.current
      if (!s.active) return
      s.active = false
      const wasDragging = s.isDragging
      const from = s.from
      const to = s.currentDrop
      s.isDragging = false
      s.from = null
      s.currentDrop = null
      setDragging(false)
      setDragFrom(null)
      setDropIndex(null)

      if (wasDragging) {
        if (from !== null && to !== null && to !== from) onReorder(from, to)
        return
      }

      // 纯右键点击：补发 contextmenu，让 Radix 以正确坐标打开菜单
      if (!s.triggerEl || from === null) return
      s.skipIntercept = true
      const pt = s.contextPoint ?? { x: event.clientX, y: event.clientY }
      s.triggerEl.dispatchEvent(
        new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          button: 2,
          clientX: pt.x,
          clientY: pt.y
        })
      )
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [onReorder])

  return {
    dragging,
    dragFrom,
    dropIndex,
    isMenuOpen: (index: number) => openIndex === index,
    onPointerDown,
    interceptContextMenu,
    handleMenuOpenChange
  }
}
