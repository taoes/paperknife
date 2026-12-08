import { PDFDocument, PDFPage } from 'pdf-lib'

export interface SplitRange {
  /** 相对页高，0 = 顶部，1 = 底部 */
  top: number
  bottom: number
  /** 相对页宽，0 = 左，1 = 右（垂直切分用） */
  left: number
  right: number
}

/** 切分方向：horizontal = 横线上下切，vertical = 竖线左右切 */
export type SplitDirection = 'horizontal' | 'vertical'

export interface SplitOptions {
  /** 分割线之间以及距页边的最小间距，默认 0.02 */
  minGap?: number
  /** 切分方向，默认 horizontal */
  direction?: SplitDirection
}

/** 页面矩形，PDF 用户坐标系（左下角为原点） */
export interface PageRect {
  x: number
  y: number
  width: number
  height: number
}

/** 页面旋转角 */
export type PageRotation = 0 | 90 | 180 | 270

const LOAD_OPTIONS = { ignoreEncryption: true } as const

/** 清洗分割线位置：clamp、去重、过滤过近的线 */
export function normalizeRatios(ratios: number[], minGap = 0.02): number[] {
  const cleaned = ratios
    .filter((r) => Number.isFinite(r))
    .map((r) => Math.min(1, Math.max(0, r)))
    .filter((r) => r > minGap && r < 1 - minGap)

  const sorted = [...new Set(cleaned)].sort((a, b) => a - b)
  const result: number[] = []
  for (const r of sorted) {
    if (result.length === 0 || r - result[result.length - 1] >= minGap) result.push(r)
  }
  return result
}

/** 由分割线计算切分区间：[0, ...lines, 1] 两两配对 */
export function computeRanges(ratios: number[], minGap = 0.02): SplitRange[] {
  const lines = normalizeRatios(ratios, minGap)
  const bounds = [0, ...lines, 1]
  const ranges: SplitRange[] = []
  for (let i = 0; i < bounds.length - 1; i++) {
    ranges.push({ top: bounds[i], bottom: bounds[i + 1], left: bounds[i], right: bounds[i + 1] })
  }
  return ranges
}

/** 读取页面旋转角，归一化到 0/90/180/270 */
function readRotation(page: PDFPage): PageRotation {
  const raw = page.getRotation().angle % 360
  const angle = raw < 0 ? raw + 360 : raw
  return angle === 90 || angle === 180 || angle === 270 ? angle : 0
}

/**
 * 页面的可见区域 = CropBox ∩ MediaBox。
 * 这正是 pdf.js 渲染时实际显示的范围，也是页面在屏幕上呈现出来的尺寸基准。
 *
 * 切分必须基于它而不是整页尺寸：一张已经被切过的页，其 CropBox 只是整页的
 * 一部分，若仍按 MediaBox 高度换算比例，第二次切分就会算到别的页的区域上去。
 */
export function getVisibleRect(page: PDFPage): PageRect {
  const media = page.getMediaBox()
  const crop = page.getCropBox()
  const x = Math.max(media.x, crop.x)
  const y = Math.max(media.y, crop.y)
  const right = Math.min(media.x + media.width, crop.x + crop.width)
  const top = Math.min(media.y + media.height, crop.y + crop.height)
  return { x, y, width: Math.max(0, right - x), height: Math.max(0, top - y) }
}

/**
 * 把「屏幕上的比例区间」换算成 PDF 用户坐标系中的矩形。
 *
 * 比例是在渲染结果上量出来的，而渲染结果按 /Rotate 旋转过，所以换算必须
 * 把旋转考虑进去。屏幕两轴到用户空间的映射（顺时针旋转）：
 *
 *   方向      0°          90°         180°        270°
 *   向下      y 减小      x 增大      y 增大      x 减小
 *   向右      x 增大      y 增大      x 减小      y 减小
 *
 * horizontal 按「向下」轴切（横线），vertical 按「向右」轴切（竖线）。
 */
export function bandToRect(
  rect: PageRect,
  rotation: PageRotation,
  range: SplitRange,
  direction: SplitDirection = 'horizontal'
): PageRect {
  const { x, y, width, height } = rect

  if (direction === 'vertical') {
    const { left, right } = range
    const span = right - left
    switch (rotation) {
      case 90:
        return { x, y: y + height * left, width, height: height * span }
      case 180:
        return { x: x + width * (1 - right), y, width: width * span, height }
      case 270:
        return { x, y: y + height * (1 - right), width, height: height * span }
      default:
        return { x: x + width * left, y, width: width * span, height }
    }
  }

  const { top, bottom } = range
  const span = bottom - top
  switch (rotation) {
    case 90:
      return { x: x + width * top, y, width: width * span, height }
    case 180:
      return { x, y: y + height * top, width, height: height * span }
    case 270:
      return { x: x + width * (1 - bottom), y, width: width * span, height }
    default:
      return { x, y: y + height * (1 - bottom), width, height: height * span }
  }
}

/**
 * 按页面自身的可见区域与旋转角，把比例区间换算成用户坐标矩形。
 * 每次切分都基于「这张页当前看到的样子」，因此可以连续多次切分。
 */
export function computeSliceRects(
  page: PDFPage,
  ranges: SplitRange[],
  direction: SplitDirection = 'horizontal'
): PageRect[] {
  const visible = getVisibleRect(page)
  if (visible.width <= 0 || visible.height <= 0) {
    throw new Error('页面没有可切分的可见区域')
  }
  const rotation = readRotation(page)
  return ranges.map((range) => bandToRect(visible, rotation, range, direction))
}

/**
 * 把矩形同时设为 CropBox 与 MediaBox：
 * 页面尺寸与可见内容一致，导出的 PDF 每一页都是名副其实的那一块。
 */
function applySlice(page: PDFPage, rect: PageRect) {
  page.setMediaBox(rect.x, rect.y, rect.width, rect.height)
  page.setCropBox(rect.x, rect.y, rect.width, rect.height)
}

/** 把单页切成多页，输出仅含切分结果的新文档 */
export async function splitPageHorizontally(
  bytes: Uint8Array,
  pageIndex: number,
  ratios: number[],
  options: SplitOptions = {}
): Promise<Uint8Array> {
  const source = await PDFDocument.load(bytes, LOAD_OPTIONS)
  const count = source.getPageCount()
  if (count === 0) throw new Error('文档没有可切分的页面')

  const index = Math.max(0, Math.min(pageIndex, count - 1))
  const ranges = computeRanges(ratios, options.minGap)
  const rects = computeSliceRects(source.getPage(index), ranges, options.direction)

  const target = await PDFDocument.create()
  for (const rect of rects) {
    const [copy] = await target.copyPages(source, [index])
    applySlice(copy, rect)
    target.addPage(copy)
  }
  return target.save()
}

/** 按固定页数分组，把整个文档拆成多个独立 PDF */
export interface SplitByPagesPart {
  /** 该分册包含的原始页码范围（0-based，含首尾） */
  startPage: number
  endPage: number
  pageCount: number
  bytes: Uint8Array
}

/**
 * 按「每 N 页一组」把整个文档拆成多个 PDF。
 * 例如 11 页、每组 2 页 → 6 个分册（2,2,2,2,2,1）。
 */
export async function splitDocumentByPages(
  bytes: Uint8Array,
  groupSize: number
): Promise<SplitByPagesPart[]> {
  const size = Math.max(1, Math.floor(groupSize))
  const source = await PDFDocument.load(bytes, LOAD_OPTIONS)
  const count = source.getPageCount()
  if (count === 0) throw new Error('文档没有可分割的页面')

  const parts: SplitByPagesPart[] = []
  for (let start = 0; start < count; start += size) {
    const end = Math.min(start + size - 1, count - 1)
    const indices: number[] = []
    for (let i = start; i <= end; i++) indices.push(i)

    const target = await PDFDocument.create()
    const pages = await target.copyPages(source, indices)
    pages.forEach((page) => target.addPage(page))
    parts.push({
      startPage: start,
      endPage: end,
      pageCount: pages.length,
      bytes: await target.save()
    })
  }
  return parts
}

/** 把单页切成多页，并用切分结果替换原位置的页，其余页保持不变 */
export async function splitPageInDocument(
  bytes: Uint8Array,
  pageIndex: number,
  ratios: number[],
  options: SplitOptions = {}
): Promise<Uint8Array> {
  const source = await PDFDocument.load(bytes, LOAD_OPTIONS)
  const count = source.getPageCount()
  if (count === 0) throw new Error('文档没有可切分的页面')

  const index = Math.max(0, Math.min(pageIndex, count - 1))
  const ranges = computeRanges(ratios, options.minGap)
  const rects = computeSliceRects(source.getPage(index), ranges, options.direction)

  const target = await PDFDocument.create()
  for (let i = 0; i < count; i++) {
    if (i !== index) {
      const [page] = await target.copyPages(source, [i])
      target.addPage(page)
      continue
    }
    for (const rect of rects) {
      const [copy] = await target.copyPages(source, [i])
      applySlice(copy, rect)
      target.addPage(copy)
    }
  }
  return target.save()
}
