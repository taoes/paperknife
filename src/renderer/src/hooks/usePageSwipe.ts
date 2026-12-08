import { useEffect, useRef } from 'react'

/** 翻页手势方向：vertical 上下滑，horizontal 左右滑 */
export type SwipeAxis = 'vertical' | 'horizontal'

export interface PageSwipeOptions {
  enabled: boolean
  canNext: boolean
  canPrev: boolean
  onNext: () => void
  onPrev: () => void
  /** 手势方向，默认 vertical（上下滑翻页） */
  axis?: SwipeAxis
  /** 双指触摸开始时触发，供画线逻辑撤销单指误触 */
  onMultiTouchStart?: () => void
}

const WHEEL_THRESHOLD = 50
const TOUCH_THRESHOLD = 55
const COOLDOWN_MS = 450
const WHEEL_IDLE_MS = 160

/**
 * 双指翻页手势：
 * - 触控板双指滑动 → wheel 事件（含 deltaMode 归一化与惯性去重）
 * - 触屏双指滑动 → touchstart/touchend 双指位移
 * - 纵向：上滑 = 下一页，下滑 = 上一页；横向：左滑 = 下一页，右滑 = 上一页
 */
export function usePageSwipe<T extends HTMLElement>(
  ref: React.RefObject<T>,
  options: PageSwipeOptions
) {
  const optionsRef = useRef(options)
  optionsRef.current = options

  useEffect(() => {
    const el = ref.current
    if (!el) return

    let wheelAccum = 0
    let idleTimer: number | undefined
    let lastFireAt = 0

    const tryFire = (dir: 1 | -1) => {
      const o = optionsRef.current
      if (!o.enabled) return
      const now = Date.now()
      if (now - lastFireAt < COOLDOWN_MS) return
      if (dir > 0 && o.canNext) {
        lastFireAt = now
        o.onNext()
      } else if (dir < 0 && o.canPrev) {
        lastFireAt = now
        o.onPrev()
      }
    }

    const handleWheel = (e: WheelEvent) => {
      const o = optionsRef.current
      if (!o.enabled) return
      e.preventDefault()
      const factor = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1
      const raw = optionsRef.current.axis === 'horizontal' ? e.deltaX : e.deltaY
      const delta = raw * factor
      if (delta === 0) return
      if (Math.sign(delta) !== Math.sign(wheelAccum)) wheelAccum = 0
      wheelAccum += delta
      if (idleTimer !== undefined) window.clearTimeout(idleTimer)
      idleTimer = window.setTimeout(() => { wheelAccum = 0 }, WHEEL_IDLE_MS)
      if (Math.abs(wheelAccum) >= WHEEL_THRESHOLD) {
        tryFire(wheelAccum > 0 ? 1 : -1)
        wheelAccum = 0
      }
    }

    let startPos = 0
    let startedMulti = false

    const touchPos = (t: Touch) => optionsRef.current.axis === 'horizontal' ? t.clientX : t.clientY

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        startedMulti = true
        startPos = (touchPos(e.touches[0]) + touchPos(e.touches[1])) / 2
        e.preventDefault()
        optionsRef.current.onMultiTouchStart?.()
      } else {
        startedMulti = false
      }
    }

    const handleTouchEnd = (e: TouchEvent) => {
      if (!startedMulti) return
      startedMulti = false
      const changed = e.changedTouches
      if (changed.length < 2) return
      const endPos = (touchPos(changed[0]) + touchPos(changed[1])) / 2
      const delta = startPos - endPos
      if (Math.abs(delta) >= TOUCH_THRESHOLD) tryFire(delta > 0 ? 1 : -1)
    }

    el.addEventListener('wheel', handleWheel, { passive: false })
    el.addEventListener('touchstart', handleTouchStart, { passive: false })
    el.addEventListener('touchend', handleTouchEnd, { passive: false })
    return () => {
      if (idleTimer !== undefined) window.clearTimeout(idleTimer)
      el.removeEventListener('wheel', handleWheel)
      el.removeEventListener('touchstart', handleTouchStart)
      el.removeEventListener('touchend', handleTouchEnd)
    }
  }, [ref])
}
