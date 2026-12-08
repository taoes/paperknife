import { useEffect, useRef, useState } from 'react'
import * as pdfjs from 'pdfjs-dist'

interface PdfPageProps {
  pdf: pdfjs.PDFDocumentProxy
  pageNumber: number
  /** 基准尺寸（scale=1 时的视口），由 PdfViewer 统一计算好传入 */
  baseSize: { width: number; height: number }
  scale: number
  registerRef: (el: HTMLDivElement | null) => void
}

/**
 * 连续阅读视图中的单页。
 *
 * 缩放不闪屏的三个关键点：
 *  1. key 由父级固定为页码，缩放时组件不卸载重建（canvas / observer 保留）；
 *  2. CSS 尺寸立即按 baseSize × scale 更新，旧位图被浏览器拉伸预览，布局同步无跳变；
 *  3. 新内容先渲染到离屏 canvas，完成后在同一 tick 内搬上可见画布，
 *     避免"先清空画布 → 异步渲染"之间的空白帧。
 */
export function PdfPage({ pdf, pageNumber, baseSize, scale, registerRef }: PdfPageProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(false)
  /** 递增渲染序号：丢弃已经过期的异步结果，避免快速缩放时旧帧覆盖新帧 */
  const renderIdRef = useRef(0)

  // 进入视口附近才渲染，保持懒加载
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
    if (!visible || baseSize.width <= 0 || baseSize.height <= 0) return
    const id = ++renderIdRef.current
    let cancelled = false
    let task: pdfjs.RenderTask | null = null

    const render = async () => {
      try {
        const page = await pdf.getPage(pageNumber)
        if (cancelled || id !== renderIdRef.current) return
        const viewport = page.getViewport({ scale })
        const dpr = window.devicePixelRatio || 1

        // 离屏渲染：期间可见画布始终保留上一帧内容
        const offscreen = document.createElement('canvas')
        offscreen.width = Math.max(1, Math.floor(viewport.width * dpr))
        offscreen.height = Math.max(1, Math.floor(viewport.height * dpr))
        const offCtx = offscreen.getContext('2d')
        if (!offCtx) return
        offCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
        task = page.render({ canvasContext: offCtx, viewport })
        await task.promise
        if (cancelled || id !== renderIdRef.current) return

        const canvas = canvasRef.current
        const ctx = canvas?.getContext('2d')
        if (!canvas || !ctx) return
        // 同一 tick 内调整分辨率并绘制，浏览器不会在中间绘制空白帧
        canvas.width = offscreen.width
        canvas.height = offscreen.height
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.drawImage(offscreen, 0, 0)
      } catch {
        /* 渲染失败时保留上一帧内容，不影响其他页 */
      }
    }

    render()
    return () => {
      cancelled = true
      task?.cancel()
    }
  }, [pdf, pageNumber, baseSize.width, baseSize.height, scale, visible])

  // 尺寸同步：CSS 尺寸立即跟随 scale，不等异步渲染完成
  const cssWidth = Math.max(1, baseSize.width * scale)
  const cssHeight = Math.max(1, baseSize.height * scale)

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
        style={{ width: cssWidth, height: cssHeight }}
      >
        <canvas
          ref={canvasRef}
          className="block rounded-[1px]"
          style={{ width: cssWidth, height: cssHeight }}
        />
      </div>
    </div>
  )
}
