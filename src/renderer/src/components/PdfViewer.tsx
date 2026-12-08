import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import * as pdfjs from 'pdfjs-dist'
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { Minus, Plus, Maximize2, MoveHorizontal } from 'lucide-react'
import { PdfPage } from '@/components/PdfPage'
import { Separator } from '@/components/ui/separator'
import { cn } from '@/lib/utils'

pdfjs.GlobalWorkerOptions.workerSrc = workerSrc

type ZoomMode = 'fit-width' | 'fit-page' | 'custom'

export interface PdfViewerHandle {
  scrollToPage: (index: number) => void
  zoomIn: () => void
  zoomOut: () => void
  fitWidth: () => void
  fitPage: () => void
}

interface PdfViewerProps {
  bytes: Uint8Array
  pageCount: number
  onPageChange: (index: number) => void
  jumpTo: number | null
}

interface PageDim {
  width: number
  height: number
}

const MIN_SCALE = 0.1
const MAX_SCALE = 5

export const PdfViewer = forwardRef<PdfViewerHandle, PdfViewerProps>(function PdfViewer(
  { bytes, pageCount, onPageChange, jumpTo },
  ref
) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const pageRefs = useRef<(HTMLDivElement | null)[]>([])
  const [pdf, setPdf] = useState<pdfjs.PDFDocumentProxy | null>(null)
  const [dims, setDims] = useState<PageDim[]>([])
  const [error, setError] = useState<string | null>(null)
  const [zoomMode, setZoomMode] = useState<ZoomMode>('fit-width')
  const [customScale, setCustomScale] = useState(1)
  const [containerWidth, setContainerWidth] = useState(0)
  const [containerHeight, setContainerHeight] = useState(0)
  const [displayPage, setDisplayPage] = useState(0)
  const onPageChangeRef = useRef(onPageChange)
  onPageChangeRef.current = onPageChange

  /** 当前实际生效的比例，滚轮 / 捏合 / 工具栏共用，避免基准不一致导致比例跳变 */
  const scaleRef = useRef(1)
  /** rAF 合帧：一帧内的多次手势更新只提交一次 state，避免每帧全量重绘 */
  const pendingScaleRef = useRef<number | null>(null)
  const rafRef = useRef<number | null>(null)

  // 加载文档与每页基准尺寸
  useEffect(() => {
    let cancelled = false
    let task: pdfjs.PDFDocumentLoadingTask | null = null
    setPdf(null)
    setDims([])
    setError(null)
    const load = async () => {
      try {
        task = pdfjs.getDocument({ data: new Uint8Array(bytes) })
        const doc = await task.promise
        if (cancelled) return
        const list: PageDim[] = []
        for (let i = 1; i <= doc.numPages; i++) {
          const page = await doc.getPage(i)
          const vp = page.getViewport({ scale: 1 })
          list.push({ width: vp.width, height: vp.height })
        }
        if (cancelled) return
        setPdf(doc)
        setDims(list)
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : '无法加载 PDF')
      }
    }
    load()
    return () => {
      cancelled = true
      task?.destroy()
    }
  }, [bytes])

  // 容器尺寸
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const measure = () => {
      setContainerWidth(el.clientWidth)
      setContainerHeight(el.clientHeight)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    measure()
    return () => observer.disconnect()
  }, [])

  const scaleFor = useCallback(
    (index: number): number => {
      const dim = dims[index]
      if (!dim) return 1
      if (zoomMode === 'custom') return customScale
      const availW = Math.max(100, containerWidth - 72)
      const availH = Math.max(100, containerHeight - 48)
      const sx = availW / dim.width
      if (zoomMode === 'fit-width') return Math.min(MAX_SCALE, Math.max(MIN_SCALE, sx))
      const sy = availH / dim.height
      return Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.min(sx, sy)))
    },
    [dims, zoomMode, customScale, containerWidth, containerHeight]
  )

  const firstScale = dims.length > 0 ? scaleFor(0) : 1
  // 每次渲染都同步当前生效比例，供手势处理函数读取（不依赖闭包里的旧值）
  scaleRef.current = firstScale
  const zoomPercent = Math.round(firstScale * 100)

  const clampScale = useCallback(
    (value: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, value)),
    []
  )

  /** 取消挂起的合帧更新（切换到 fit 模式 / 按钮操作时调用，防止覆盖） */
  const cancelPendingScale = useCallback(() => {
    pendingScaleRef.current = null
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  /** 同步提交比例（供工具栏按钮等非高频操作使用） */
  const commitScale = useCallback(
    (next: number) => {
      cancelPendingScale()
      setCustomScale(clampScale(next))
      setZoomMode('custom')
    },
    [cancelPendingScale, clampScale]
  )

  /** rAF 合帧提交：高频手势用，一帧只更新一次 state */
  const scheduleScale = useCallback(
    (next: number) => {
      pendingScaleRef.current = clampScale(next)
      if (rafRef.current !== null) return
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null
        const value = pendingScaleRef.current
        if (value !== null) {
          setCustomScale(value)
          setZoomMode('custom')
        }
      })
    },
    [clampScale]
  )

  /** 切换到适合宽度 / 适合页面 */
  const applyFitMode = useCallback(
    (mode: 'fit-width' | 'fit-page') => {
      cancelPendingScale()
      setZoomMode(mode)
    },
    [cancelPendingScale]
  )

  // 卸载时取消挂起的帧
  useEffect(() => () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
  }, [])

  // 滚动同步页码
  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el || pageRefs.current.length === 0) return
    const probe = el.scrollTop + el.clientHeight * 0.25
    let page = 0
    pageRefs.current.forEach((node, index) => {
      if (node && node.offsetTop <= probe) page = index
    })
    setDisplayPage((prev) => {
      if (prev !== page) onPageChangeRef.current(page)
      return page
    })
  }, [])

  // 跳转到指定页（侧边栏点击）
  useEffect(() => {
    if (jumpTo === null || !pdf) return
    const node = pageRefs.current[jumpTo]
    const el = scrollRef.current
    if (node && el) {
      el.scrollTo({ top: Math.max(0, node.offsetTop - 12), behavior: 'smooth' })
      setDisplayPage(jumpTo)
    }
  }, [jumpTo, pdf])

  // Ctrl/⌘ + 滚轮缩放，普通滚轮保持连续滚动
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const factor = event.deltaY > 0 ? 0.9 : 1.1
      // 基准取当前实际比例（含合帧中尚未提交的更新），连续滚动才不会回跳
      const base = pendingScaleRef.current ?? scaleRef.current
      scheduleScale(base * factor)
    }
    el.addEventListener('wheel', handleWheel, { passive: false })
    return () => el.removeEventListener('wheel', handleWheel)
  }, [scheduleScale])

  // 双指捏合缩放
  const pinchRef = useRef<{ distance: number; scale: number } | null>(null)
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const distance = (touches: TouchList) =>
      Math.hypot(
        touches[0].clientX - touches[1].clientX,
        touches[0].clientY - touches[1].clientY
      )
    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 2) return
      // 基准用手势开始时的实际比例，而非固定的 firstScale
      pinchRef.current = {
        distance: distance(event.touches),
        scale: pendingScaleRef.current ?? scaleRef.current
      }
    }
    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 2 || !pinchRef.current) return
      event.preventDefault()
      const ratio = distance(event.touches) / pinchRef.current.distance
      scheduleScale(pinchRef.current.scale * ratio)
    }
    const onTouchEnd = (event: TouchEvent) => {
      if (event.touches.length < 2) pinchRef.current = null
    }
    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd, { passive: true })
    el.addEventListener('touchcancel', onTouchEnd, { passive: true })
    return () => {
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [scheduleScale])

  const zoomBy = useCallback(
    (factor: number) => {
      commitScale((pendingScaleRef.current ?? scaleRef.current) * factor)
    },
    [commitScale]
  )

  useImperativeHandle(ref, () => ({
    scrollToPage(index: number) {
      const node = pageRefs.current[index]
      const el = scrollRef.current
      if (node && el) el.scrollTo({ top: Math.max(0, node.offsetTop - 12), behavior: 'smooth' })
    },
    zoomIn: () => zoomBy(1.2),
    zoomOut: () => zoomBy(1 / 1.2),
    fitWidth: () => applyFitMode('fit-width'),
    fitPage: () => applyFitMode('fit-page')
  }))

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="relative min-h-0 flex-1 overflow-auto bg-[#e8e8ed]"
        style={{ touchAction: 'pan-y' }}
        data-reader
        data-page={displayPage}
      >
        {error && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-destructive">
            无法加载：{error}
          </div>
        )}
        {!pdf && !error && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
            正在加载文档…
          </div>
        )}
        {pdf && (
          <div className="flex flex-col items-center gap-6 px-9 py-6">
            {Array.from({ length: pageCount }, (_, index) => (
              <PdfPage
                key={index}
                pdf={pdf}
                pageNumber={index + 1}
                baseSize={dims[index] ?? { width: 0, height: 0 }}
                scale={scaleFor(index)}
                registerRef={(el) => {
                  pageRefs.current[index] = el
                }}
              />
            ))}
          </div>
        )}
      </div>

      {/* 右下角缩放控件 */}
      <div className="pointer-events-none absolute bottom-4 right-5 z-10 flex items-center">
        <div className="pointer-events-auto flex items-center gap-0.5 rounded-full border border-black/[0.08] bg-card/85 p-1 shadow-[0_4px_16px_rgba(0,0,0,0.12)] backdrop-blur-xl">
          <button
            type="button"
            aria-label="缩小"
            title="缩小"
            onClick={() => zoomBy(1 / 1.2)}
            className="rounded-full p-1.5 text-foreground/70 transition-colors hover:bg-black/[0.06] hover:text-foreground"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="缩放比例"
            title="重置为 100%"
            onClick={() => commitScale(1)}
            className="min-w-[46px] rounded-full px-1 text-center text-[11px] font-medium tabular-nums text-foreground/80 transition-colors hover:bg-black/[0.06]"
          >
            {zoomPercent}%
          </button>
          <button
            type="button"
            aria-label="放大"
            title="放大"
            onClick={() => zoomBy(1.2)}
            className="rounded-full p-1.5 text-foreground/70 transition-colors hover:bg-black/[0.06] hover:text-foreground"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <Separator orientation="vertical" className="mx-1 h-4" />
          <button
            type="button"
            aria-label="适合宽度"
            title="适合宽度"
            onClick={() => applyFitMode('fit-width')}
            className={cn(
              'rounded-full p-1.5 transition-colors hover:bg-black/[0.06]',
              zoomMode === 'fit-width' ? 'text-primary' : 'text-foreground/70 hover:text-foreground'
            )}
          >
            <MoveHorizontal className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="适合页面"
            title="适合页面"
            onClick={() => applyFitMode('fit-page')}
            className={cn(
              'rounded-full p-1.5 transition-colors hover:bg-black/[0.06]',
              zoomMode === 'fit-page' ? 'text-primary' : 'text-foreground/70 hover:text-foreground'
            )}
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
})
