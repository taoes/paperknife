import { useEffect, useRef, useState } from 'react'
import * as pdfjs from 'pdfjs-dist'
import { cn } from '@/lib/utils'

interface PageThumbnailProps {
  pdf: pdfjs.PDFDocumentProxy
  pageNumber: number
  active: boolean
  onClick: () => void
}

const THUMB_WIDTH = 176

/** 侧栏缩略图：进入视口附近才渲染，选中态高亮 */
export function PageThumbnail({ pdf, pageNumber, active, onClick }: PageThumbnailProps) {
  const rootRef = useRef<HTMLButtonElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(false)
  const [size, setSize] = useState({ width: THUMB_WIDTH, height: Math.round(THUMB_WIDTH * 1.3) })

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) setVisible(true)
      },
      { rootMargin: '400px 0px' }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!visible) return
    let cancelled = false
    let task: pdfjs.RenderTask | null = null

    const render = async () => {
      try {
        const page = await pdf.getPage(pageNumber)
        if (cancelled) return
        const base = page.getViewport({ scale: 1 })
        const viewport = page.getViewport({ scale: THUMB_WIDTH / base.width })
        const canvas = canvasRef.current
        const ctx = canvas?.getContext('2d')
        if (!canvas || !ctx) return
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        canvas.width = Math.floor(viewport.width * dpr)
        canvas.height = Math.floor(viewport.height * dpr)
        canvas.style.width = `${viewport.width}px`
        canvas.style.height = `${viewport.height}px`
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        task = page.render({ canvasContext: ctx, viewport })
        await task.promise
        if (!cancelled) setSize({ width: viewport.width, height: viewport.height })
      } catch {
        /* 缩略图渲染失败时保留占位，不影响导航 */
      }
    }

    render()
    return () => {
      cancelled = true
      task?.cancel()
    }
  }, [pdf, pageNumber, visible])

  return (
    <button
      ref={rootRef}
      type="button"
      onClick={onClick}
      title={`第 ${pageNumber} 页`}
      className={cn(
        'relative flex w-full flex-col items-center gap-1 rounded-lg p-1.5 text-left transition-all',
        active
          ? 'bg-primary/[0.09] ring-2 ring-inset ring-primary/50'
          : 'ring-1 ring-inset ring-transparent hover:bg-black/[0.05]'
      )}
    >
      {active && (
        <span className="absolute -left-px top-1/2 h-7 w-[3px] -translate-y-1/2 rounded-r-full bg-primary" />
      )}
      <div
        className={cn(
          'relative shrink-0 overflow-hidden rounded-[3px] bg-white shadow-sm transition-all',
          active
            ? 'border-[1.5px] border-primary ring-2 ring-primary/15'
            : 'border border-black/10'
        )}
        style={{ width: size.width, height: size.height }}
      >
        <canvas ref={canvasRef} className="block" />
      </div>
      <span
        className={cn(
          'flex h-[17px] min-w-[22px] items-center justify-center rounded px-1 text-[10.5px] tabular-nums transition-all',
          active
            ? 'bg-primary font-semibold text-primary-foreground shadow-sm'
            : 'text-muted-foreground'
        )}
      >
        {pageNumber}
      </span>
    </button>
  )
}
