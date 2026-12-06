import { useEffect, useRef, useState } from 'react'
import * as pdfjs from 'pdfjs-dist'

interface PdfPageProps {
  pdf: pdfjs.PDFDocumentProxy
  pageNumber: number
  scale: number
  registerRef: (el: HTMLDivElement | null) => void
}

/** 连续阅读视图中的单页：进入视口附近才渲染，缩放变化时重绘 */
export function PdfPage({ pdf, pageNumber, scale, registerRef }: PdfPageProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) setVisible(true)
      },
      { rootMargin: '800px 0px' }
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
        const viewport = page.getViewport({ scale })
        const dpr = window.devicePixelRatio || 1
        const canvas = canvasRef.current
        const ctx = canvas?.getContext('2d')
        if (!canvas || !ctx) return
        canvas.width = Math.floor(viewport.width * dpr)
        canvas.height = Math.floor(viewport.height * dpr)
        canvas.style.width = `${viewport.width}px`
        canvas.style.height = `${viewport.height}px`
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        task = page.render({ canvasContext: ctx, viewport })
        await task.promise
        if (!cancelled) setSize({ width: viewport.width, height: viewport.height })
      } catch {
        /* 页面渲染失败时保持空白，不影响其他页 */
      }
    }

    render()
    return () => {
      cancelled = true
      task?.cancel()
    }
  }, [pdf, pageNumber, scale, visible])

  return (
    <div
      ref={(el) => {
        wrapRef.current = el
        registerRef(el)
      }}
      data-page-number={pageNumber}
      className="flex w-full shrink-0 justify-center"
    >
      <div
        className="relative shrink-0 bg-white shadow-[0_6px_24px_rgba(0,0,0,0.14)]"
        style={size.width > 0 ? { width: size.width, height: size.height } : { width: 0, height: 0 }}
      >
        <canvas ref={canvasRef} className="block rounded-[1px]" />
      </div>
    </div>
  )
}
