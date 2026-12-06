import { PDFDocument } from 'pdf-lib'

export interface SplitRange {
  /** 相对页高，0 = 顶部，1 = 底部 */
  top: number
  bottom: number
}

export interface SplitOptions {
  /** 分割线之间以及距页边的最小间距，默认 0.02 */
  minGap?: number
}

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
    ranges.push({ top: bounds[i], bottom: bounds[i + 1] })
  }
  return ranges
}

function applyCrop(page: import('pdf-lib').PDFPage, width: number, height: number, range: SplitRange) {
  // PDF 坐标系原点在左下、y 轴向上；屏幕比例 0=顶部、1=底部，故做 y 翻转。
  const lowerY = height * (1 - range.bottom)
  const sliceHeight = height * (range.bottom - range.top)
  page.setCropBox(0, lowerY, width, sliceHeight)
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
  const { width, height } = source.getPage(index).getSize()

  const target = await PDFDocument.create()
  for (const range of ranges) {
    const [copy] = await target.copyPages(source, [index])
    applyCrop(copy, width, height, range)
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
  const { width, height } = source.getPage(index).getSize()

  const target = await PDFDocument.create()
  for (let i = 0; i < count; i++) {
    if (i !== index) {
      const [page] = await target.copyPages(source, [i])
      target.addPage(page)
      continue
    }
    for (const range of ranges) {
      const [copy] = await target.copyPages(source, [i])
      applyCrop(copy, width, height, range)
      target.addPage(copy)
    }
  }
  return target.save()
}
