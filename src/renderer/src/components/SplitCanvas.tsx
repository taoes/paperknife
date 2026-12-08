import { useEffect, useRef, useState } from 'react'
import * as pdfjs from 'pdfjs-dist'
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { cn } from '@/lib/utils'
import { usePageSwipe } from '@/hooks/usePageSwipe'
import type { SplitDirection } from '@/core/splitter'

pdfjs.GlobalWorkerOptions.workerSrc = workerSrc

interface SplitCanvasProps {
  bytes: Uint8Array
  pageIndex: number
  ratios: number[]
  onChange: (ratios: number[]) => void
  splitMode: boolean
  direction?: SplitDirection
  canNext?: boolean
  canPrev?: boolean
  onNextPage?: () => void
  onPrevPage?: () => void
}

interface PageSize {
  width: number
  height: number
}

export function SplitCanvas({
  bytes,
  pageIndex,
  ratios,
  onChange,
  splitMode,
  direction = 'horizontal',
  canNext = false,
  canPrev = false,
  onNextPage = () => {},
  onPrevPage = () => {}
}: SplitCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const dragIndexRef = useRef<number | null>(null)
  const activeTouchCountRef = useRef(0)
  const multiTouchRef = useRef(false)
  const touchStartRatiosRef = useRef<number[] | null>(null)
  const [availableSize, setAvailableSize] = useState({ width: 0, height: 0 })
  const [pageSize, setPageSize] = useState<PageSize | null>(null)
  const [rendered, setRendered] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const vertical = direction === 'vertical'

  // 双指滑动翻页；双指开始时撤销第一根手指可能误画的线
  usePageSwipe(containerRef, {
    enabled: true,
    canNext,
    canPrev,
    // 垂直切分页面变窄，改用左右滑动翻页更自然
    axis: vertical ? 'horizontal' : 'vertical',
    onNext: onNextPage,
    onPrev: onPrevPage,
    onMultiTouchStart: () => {
      multiTouchRef.current = true
      dragIndexRef.current = null
      if (touchStartRatiosRef.current) onChange(touchStartRatiosRef.current)
    }
  })

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const observer = new ResizeObserver(() => {
      const el = containerRef.current
      if (el) setAvailableSize({ width: el.clientWidth, height: el.clientHeight })
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (availableSize.width <= 0 || availableSize.height <= 0) return
    let cancelled = false
    let task: pdfjs.PDFDocumentLoadingTask | null = null

    const render = async () => {
      try {
        setError(null)
        setRendered(false)
        task = pdfjs.getDocument({ data: new Uint8Array(bytes) })
        const pdf = await task.promise
        if (cancelled) return
        const page = await pdf.getPage(pageIndex + 1)
        const base = page.getViewport({ scale: 1 })
        const dpr = window.devicePixelRatio || 1
        // fit-both：整页完整落在可视区内，无需在页内滚动
        const scaleX = (availableSize.width - 48) / base.width
        const scaleY = (availableSize.height - 48) / base.height
        const scale = Math.max(0.05, Math.min(scaleX, scaleY))
        const viewport = page.getViewport({ scale })

        const canvas = canvasRef.current
        const ctx = canvas?.getContext('2d')
        if (!canvas || !ctx) return

        canvas.width = Math.floor(viewport.width * dpr)
        canvas.height = Math.floor(viewport.height * dpr)
        canvas.style.width = `${viewport.width}px`
        canvas.style.height = `${viewport.height}px`
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        await page.render({ canvasContext: ctx, viewport }).promise
        if (cancelled) return
        setPageSize({ width: viewport.width, height: viewport.height })
        setRendered(true)
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : '页面渲染失败')
      }
    }

    render()
    return () => {
      cancelled = true
      task?.destroy()
    }
  }, [bytes, pageIndex, availableSize.width, availableSize.height])

  /** 按当前方向读取指针位置比例：horizontal 取纵向 Y，vertical 取横向 X */
  const getRatio = (clientX: number, clientY: number, element: HTMLElement) => {
    const rect = element.getBoundingClientRect()
    const pos = vertical ? clientX - rect.left : clientY - rect.top
    const size = vertical ? rect.width : rect.height
    return Math.max(0, Math.min(1, pos / size))
  }

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') {
      activeTouchCountRef.current += 1
      if (activeTouchCountRef.current === 1) {
        touchStartRatiosRef.current = [...ratios]
        multiTouchRef.current = false
      }
      if (activeTouchCountRef.current > 1 || multiTouchRef.current) return
    }
    if (multiTouchRef.current) return

    const element = event.currentTarget
    const ratio = getRatio(event.clientX, event.clientY, element)
    const rect = element.getBoundingClientRect()
    const threshold = 10 / (vertical ? rect.width : rect.height)

    let nearestIndex = -1
    let nearestDistance = Infinity
    ratios.forEach((line, index) => {
      const distance = Math.abs(line - ratio)
      if (distance < nearestDistance) {
        nearestDistance = distance
        nearestIndex = index
      }
    })

    if (nearestIndex >= 0 && nearestDistance < threshold) {
      dragIndexRef.current = nearestIndex
    } else {
      onChange([...ratios, ratio])
      dragIndexRef.current = ratios.length
    }
    element.setPointerCapture(event.pointerId)
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragIndexRef.current === null || multiTouchRef.current) return
    const next = [...ratios]
    next[dragIndexRef.current] = getRatio(event.clientX, event.clientY, event.currentTarget)
    onChange(next)
  }

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') {
      activeTouchCountRef.current = Math.max(0, activeTouchCountRef.current - 1)
      if (activeTouchCountRef.current === 0) {
        multiTouchRef.current = false
        touchStartRatiosRef.current = null
      }
    }
    dragIndexRef.current = null
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      /* pointer capture 可能已释放 */
    }
  }

  const handleDoubleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (multiTouchRef.current) return
    const ratio = getRatio(event.clientX, event.clientY, event.currentTarget)
    const rect = event.currentTarget.getBoundingClientRect()
    let nearestIndex = -1
    let nearestDistance = Infinity
    ratios.forEach((line, index) => {
      const distance = Math.abs(line - ratio)
      if (distance < nearestDistance) {
        nearestDistance = distance
        nearestIndex = index
      }
    })
    if (nearestIndex >= 0 && nearestDistance < 14 / (vertical ? rect.width : rect.height)) {
      onChange(ratios.filter((_, index) => index !== nearestIndex))
    }
  }

  const sortedLines = [...ratios].sort((a, b) => a - b)
  const bounds = [0, ...sortedLines, 1]

  return (
    <div
      ref={containerRef}
      className="relative flex-1 overflow-hidden bg-[#e8e8ed]"
      data-page={pageIndex}
      data-direction={direction}
    >
      {error && (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-destructive">
          渲染失败：{error}
        </div>
      )}
      {!rendered && !error && (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
          正在渲染页面…
        </div>
      )}
      <div className="flex h-full w-full items-center justify-center p-6">
        <div
          className={cn(
            'relative shrink-0 shadow-[0_8px_30px_rgba(0,0,0,0.16)]',
            !rendered && 'invisible'
          )}
          style={pageSize ? { width: pageSize.width, height: pageSize.height } : undefined}
        >
          <canvas ref={canvasRef} className="block rounded-[2px] bg-white" />

          {rendered && splitMode && (
            <div
              className="absolute inset-0 cursor-crosshair touch-none"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onDoubleClick={handleDoubleClick}
            >
              {bounds.slice(0, -1).map((start, index) => {
                const span = bounds[index + 1] - start
                return (
                  <div
                    key={`slice-${index}`}
                    className={cn(
                      'pointer-events-none absolute',
                      index % 2 === 0 ? 'bg-primary/[0.07]' : 'bg-transparent'
                    )}
                    style={
                      vertical
                        ? { left: `${start * 100}%`, top: 0, width: `${span * 100}%`, height: '100%' }
                        : { top: `${start * 100}%`, left: 0, height: `${span * 100}%`, width: '100%' }
                    }
                  >
                    <span
                      className={cn(
                        'absolute rounded bg-primary/80 px-1.5 py-0.5 text-[10px] font-medium text-white',
                        vertical ? 'left-1 top-1' : 'right-2 top-1'
                      )}
                    >
                      第 {index + 1} 段
                    </span>
                  </div>
                )
              })}
              {sortedLines.map((line, index) => (
                <div
                  key={`line-${index}`}
                  className={cn(
                    'pointer-events-none absolute',
                    vertical ? 'inset-y-0' : 'inset-x-0'
                  )}
                  style={vertical ? { left: `${line * 100}%` } : { top: `${line * 100}%` }}
                >
                  {vertical ? (
                    <div className="relative h-full w-[2px] -translate-x-1/2 bg-primary shadow-[0_0_0_1px_rgba(255,255,255,0.7)]">
                      <div className="absolute -left-[5px] -top-1 h-3 w-3 rounded-full border-2 border-white bg-primary shadow-sm" />
                      <div className="absolute -bottom-1 -left-[5px] h-3 w-3 rounded-full border-2 border-white bg-primary shadow-sm" />
                    </div>
                  ) : (
                    <div className="relative h-[2px] w-full -translate-y-1/2 bg-primary shadow-[0_0_0_1px_rgba(255,255,255,0.7)]">
                      <div className="absolute -left-1 -top-[5px] h-3 w-3 rounded-full border-2 border-white bg-primary shadow-sm" />
                      <div className="absolute -right-1 -top-[5px] h-3 w-3 rounded-full border-2 border-white bg-primary shadow-sm" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
