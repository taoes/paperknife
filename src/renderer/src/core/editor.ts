import { PDFDocument, PDFImage, PDFPage, degrees } from 'pdf-lib'
import { getVisibleRect } from './splitter'
import { hexToRgb, renderPngText } from './textRender'

const LOAD_OPTIONS = { ignoreEncryption: true } as const

/** 页码范围解析结果：indices 为 0-based 且已去重排序 */
export interface PageSpecResult {
  indices: number[]
  /** 无法识别的片段，原样返回供 UI 提示 */
  invalid: string[]
}

/**
 * 解析类似打印对话框的页码范围："1-3,5,8-10" / "1-" / "-3" / "all"。
 * 支持中英文逗号与短横线，越界页码静默忽略，无效片段收集到 invalid。
 */
export function parsePageSpec(spec: string, pageCount: number): PageSpecResult {
  const indices = new Set<number>()
  const invalid: string[] = []
  const trimmed = spec.trim()
  if (!trimmed) return { indices: [], invalid: [] }
  if (/^(all|\*)$/i.test(trimmed)) {
    return { indices: Array.from({ length: pageCount }, (_, i) => i), invalid: [] }
  }

  for (const raw of trimmed.split(/[,，]/)) {
    const token = raw.trim()
    if (!token) continue

    // a-b 闭合区间
    const closed = /^(\d+)\s*-\s*(\d+)$/.exec(token)
    if (closed) {
      let start = Number(closed[1])
      let end = Number(closed[2])
      if (start > end) [start, end] = [end, start]
      for (let p = start; p <= end; p++) {
        if (p >= 1 && p <= pageCount) indices.add(p - 1)
      }
      continue
    }
    // a- 到文末
    const openEnd = /^(\d+)\s*-\s*$/.exec(token)
    if (openEnd) {
      const start = Number(openEnd[1])
      for (let p = start; p <= pageCount; p++) {
        if (p >= 1) indices.add(p - 1)
      }
      continue
    }
    // -b 从首页
    const openStart = /^-\s*(\d+)$/.exec(token)
    if (openStart) {
      const end = Number(openStart[1])
      for (let p = 1; p <= end; p++) {
        if (p <= pageCount) indices.add(p - 1)
      }
      continue
    }
    // 单页
    if (/^\d+$/.test(token)) {
      const p = Number(token)
      if (p >= 1 && p <= pageCount) indices.add(p - 1)
      continue
    }
    invalid.push(token)
  }

  return { indices: [...indices].sort((a, b) => a - b), invalid }
}

/** 把页码索引压缩成可读的文本，例如 [0,1,2,4,7,8] → "1-3,5,8-9" */
export function formatPageIndices(indices: number[]): string {
  if (indices.length === 0) return ''
  const sorted = [...new Set(indices)].sort((a, b) => a - b)
  const parts: string[] = []
  let start = sorted[0]
  let prev = sorted[0]
  for (let i = 1; i <= sorted.length; i++) {
    const current = sorted[i]
    if (current === prev + 1) {
      prev = current
      continue
    }
    parts.push(start === prev ? `${start + 1}` : `${start + 1}-${prev + 1}`)
    start = current
    prev = current
  }
  return parts.join(',')
}

function normalizeTargets(indices: number[], pageCount: number): Set<number> {
  return new Set(
    indices
      .filter((i) => Number.isInteger(i))
      .map((i) => Math.max(0, Math.min(i, pageCount - 1)))
  )
}

function clampAngle(angle: number): number {
  const a = ((Math.round(angle / 90) * 90) % 360 + 360) % 360
  return a
}

/** 旋转指定页；delta 为叠加角度（正数顺时针），自动归一到 0/90/180/270 */
export async function rotatePages(
  bytes: Uint8Array,
  indices: number[],
  delta: number
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, LOAD_OPTIONS)
  const count = doc.getPageCount()
  if (count === 0) return bytes
  const targets = normalizeTargets(indices, count)
  if (targets.size === 0) return bytes

  for (let i = 0; i < count; i++) {
    if (!targets.has(i)) continue
    const page = doc.getPage(i)
    const current = page.getRotation().angle
    page.setRotation(degrees(clampAngle(current + delta)))
  }
  return doc.save()
}

/** 四边裁剪边距，单位 PDF pt */
export interface CropMargins {
  top: number
  bottom: number
  left: number
  right: number
}

/**
 * 裁剪指定页的 CropBox（相对当前可见区域）。
 * 不改 MediaBox —— 底层内容完整保留，只缩小可见范围，便于以后恢复。
 */
export async function cropPages(
  bytes: Uint8Array,
  indices: number[],
  margins: CropMargins
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, LOAD_OPTIONS)
  const count = doc.getPageCount()
  if (count === 0) return bytes
  const targets = normalizeTargets(indices, count)
  if (targets.size === 0) return bytes

  for (let i = 0; i < count; i++) {
    if (!targets.has(i)) continue
    const page = doc.getPage(i)
    const visible = getVisibleRect(page)
    const width = visible.width - margins.left - margins.right
    const height = visible.height - margins.top - margins.bottom
    if (width <= 1 || height <= 1) {
      throw new Error(`第 ${i + 1} 页的裁剪边距过大，留白不足`)
    }
    page.setCropBox(
      visible.x + margins.left,
      visible.y + margins.bottom,
      width,
      height
    )
  }
  return doc.save()
}

/** 把多个外部 PDF 的全部页面插入到目标文档指定位置 */
export async function mergeExternalPdfs(
  targetBytes: Uint8Array,
  sources: Uint8Array[],
  atIndex?: number
): Promise<{ bytes: Uint8Array; addedCount: number }> {
  const target = await PDFDocument.load(targetBytes, LOAD_OPTIONS)
  const count = target.getPageCount()
  const at = atIndex === undefined ? count : Math.max(0, Math.min(atIndex, count))

  const loaded: PDFDocument[] = []
  for (const bytes of sources) loaded.push(await PDFDocument.load(bytes, LOAD_OPTIONS))

  const output = await PDFDocument.create()
  // 所有页都从 output 复制，保证页对象归属同一文档
  const targetPages = await output.copyPages(target, target.getPageIndices())
  const inserted: PDFPage[] = []
  for (const src of loaded) {
    const pages = await output.copyPages(src, src.getPageIndices())
    inserted.push(...pages)
  }

  for (let i = 0; i <= count; i++) {
    if (i === at) inserted.forEach((page) => output.addPage(page))
    if (i < count) output.addPage(targetPages[i])
  }

  return { bytes: await output.save(), addedCount: inserted.length }
}

export interface WatermarkOptions {
  text: string
  /** 字号（pt） */
  fontSize: number
  /** 0–1 */
  opacity: number
  /** 倾斜角度，正值逆时针 */
  angle: number
  /** #rrggbb */
  color: string
  /** 平铺整页，否则居中单枚 */
  tile: boolean
}

/** 用 canvas 把水印文字渲染成 PNG（支持中文，借系统字体栈） */
export async function renderWatermarkPng(options: WatermarkOptions): Promise<Uint8Array> {
  const { red, green, blue } = hexToRgb(options.color)
  return renderPngText(options.text, {
    fontSize: options.fontSize,
    color: `rgb(${Math.round(red * 255)}, ${Math.round(green * 255)}, ${Math.round(blue * 255)})`,
    bold: true,
    angle: options.angle
  })
}

/** 把水印叠加到指定页；pngBytes 由 renderWatermarkPng 生成 */
export async function addWatermark(
  bytes: Uint8Array,
  indices: number[],
  options: WatermarkOptions,
  pngBytes: Uint8Array
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, LOAD_OPTIONS)
  const count = doc.getPageCount()
  if (count === 0) return bytes
  const targets = normalizeTargets(indices, count)
  if (targets.size === 0) return bytes

  const image: PDFImage = await doc.embedPng(pngBytes)
  // canvas 以 2x 绘制，换算回 pt
  const imageWidth = image.width / 2
  const imageHeight = image.height / 2
  const opacity = Math.max(0.02, Math.min(1, options.opacity))

  for (let i = 0; i < count; i++) {
    if (!targets.has(i)) continue
    const page = doc.getPage(i)
    const rect = getVisibleRect(page)

    if (options.tile) {
      const stepX = Math.max(40, imageWidth * 1.7)
      const stepY = Math.max(40, imageHeight * 1.7)
      for (let y = rect.y; y < rect.y + rect.height; y += stepY) {
        for (let x = rect.x; x < rect.x + rect.width; x += stepX) {
          page.drawImage(image, { x, y, width: imageWidth, height: imageHeight, opacity })
        }
      }
    } else {
      page.drawImage(image, {
        x: rect.x + (rect.width - imageWidth) / 2,
        y: rect.y + (rect.height - imageHeight) / 2,
        width: imageWidth,
        height: imageHeight,
        opacity
      })
    }
  }
  return doc.save()
}

/** 按选中的页索引抽取成一个新 PDF，原文档不变 */
export async function extractPages(
  bytes: Uint8Array,
  indices: number[]
): Promise<Uint8Array> {
  const source = await PDFDocument.load(bytes, LOAD_OPTIONS)
  const count = source.getPageCount()
  const selected = [...new Set(indices)]
    .filter((i) => Number.isInteger(i) && i >= 0 && i < count)
    .sort((a, b) => a - b)
  if (selected.length === 0) throw new Error('没有选中任何页面')

  const target = await PDFDocument.create()
  const pages = await target.copyPages(source, selected)
  pages.forEach((page) => target.addPage(page))
  return target.save()
}
