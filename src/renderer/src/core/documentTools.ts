import { PDFDocument, PDFImage, degrees } from 'pdf-lib'
import { getVisibleRect } from './splitter'
import type { PageRotation } from './splitter'
import { hexToRgb, renderPngText } from './textRender'

const LOAD_OPTIONS = { ignoreEncryption: true } as const

/* ------------------------------------------------------------------ */
/* 文档元数据                                                            */
/* ------------------------------------------------------------------ */

export interface DocumentMeta {
  title: string
  author: string
  subject: string
  /** 逗号分隔的字符串，UI 层直接展示 */
  keywords: string
  creator: string
  producer: string
  creationDate: string | null
  modificationDate: string | null
}

export async function getDocumentMeta(bytes: Uint8Array): Promise<DocumentMeta> {
  const doc = await PDFDocument.load(bytes, LOAD_OPTIONS)
  return {
    title: doc.getTitle() ?? '',
    author: doc.getAuthor() ?? '',
    subject: doc.getSubject() ?? '',
    keywords: doc.getKeywords() ?? '',
    creator: doc.getCreator() ?? '',
    producer: doc.getProducer() ?? '',
    creationDate: doc.getCreationDate()?.toISOString() ?? null,
    modificationDate: doc.getModificationDate()?.toISOString() ?? null
  }
}

export async function setDocumentMeta(
  bytes: Uint8Array,
  meta: Pick<DocumentMeta, 'title' | 'author' | 'subject' | 'keywords'>
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, LOAD_OPTIONS)
  const trim = (value: string) => value.trim()
  const title = trim(meta.title)
  const author = trim(meta.author)
  const subject = trim(meta.subject)
  const keywords = meta.keywords
    .split(/[,，]/)
    .map(trim)
    .filter(Boolean)

  if (title) doc.setTitle(title, { showInWindowTitleBar: true })
  else doc.setTitle('')
  if (author) doc.setAuthor(author)
  else doc.setAuthor('')
  if (subject) doc.setSubject(subject)
  else doc.setSubject('')
  doc.setKeywords(keywords)
  doc.setModificationDate(new Date())
  return doc.save()
}

/* ------------------------------------------------------------------ */
/* 页码                                                                 */
/* ------------------------------------------------------------------ */

export type PageNumberPosition =
  | 'bottom-center'
  | 'bottom-left'
  | 'bottom-right'
  | 'top-center'
  | 'top-left'
  | 'top-right'

export interface PageNumberOptions {
  /** 首页显示的 numbers，默认 1 */
  start: number
  /** 文本前缀/后缀，例如 "- 1 -" 的前缀是 "- " */
  prefix: string
  suffix: string
  position: PageNumberPosition
  fontSize: number
  /** #rrggbb */
  color: string
  /** 距页边的 pt 距离 */
  margin: number
}

function readRotation(page: ReturnType<PDFDocument['getPage']>): PageRotation {
  const angle = ((page.getRotation().angle % 360) + 360) % 360
  return angle === 90 || angle === 180 || angle === 270 ? angle : 0
}

/**
 * 视觉坐标（0..1，左下为原点，即用户看到的页面方向）映射到 PDF 用户坐标。
 * 同时返回文字需要抵消 /Rotate 的旋转角，保证视觉上始终正向。
 */
function visualToUser(
  vx: number,
  vy: number,
  rect: { x: number; y: number; width: number; height: number },
  rotation: PageRotation
): { x: number; y: number; textRotation: PageRotation } {
  switch (rotation) {
    case 90:
      // 顺时针旋转 90°：用户 x 增大 → 视觉向下，用户 y 增大 → 视觉向右
      return { x: rect.x + (1 - vy) * rect.width, y: rect.y + vx * rect.height, textRotation: 270 }
    case 180:
      return { x: rect.x + (1 - vx) * rect.width, y: rect.y + (1 - vy) * rect.height, textRotation: 180 }
    case 270:
      return { x: rect.x + vy * rect.width, y: rect.y + (1 - vx) * rect.height, textRotation: 90 }
    default:
      return { x: rect.x + vx * rect.width, y: rect.y + vy * rect.height, textRotation: 0 }
  }
}

function anchorFor(position: PageNumberPosition, marginX: number, marginY: number) {
  const isTop = position.startsWith('top')
  const isLeft = position.endsWith('left')
  const isRight = position.endsWith('right')
  const vx = isLeft ? marginX : isRight ? 1 - marginX : 0.5
  const vy = isTop ? 1 - marginY : marginY
  return { vx, vy }
}

/** 把图像中心对齐到锚点；不同旋转角下 drawImage 占据的象限不同 */
function imageAtCenter(
  ax: number,
  ay: number,
  width: number,
  height: number,
  rotation: PageRotation
) {
  switch (rotation) {
    case 90:
      return { x: ax + height / 2, y: ay - width / 2 }
    case 180:
      return { x: ax + width / 2, y: ay + height / 2 }
    case 270:
      return { x: ax - height / 2, y: ay + width / 2 }
    default:
      return { x: ax - width / 2, y: ay - height / 2 }
  }
}

/**
 * 批量叠加页码。用 canvas 渲染文字（支持中文），按每页可见区域与旋转角定位。
 */
export async function addPageNumbers(
  bytes: Uint8Array,
  indices: number[],
  options: PageNumberOptions
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, LOAD_OPTIONS)
  const count = doc.getPageCount()
  if (count === 0) return bytes
  const targets = new Set(indices.filter((i) => Number.isInteger(i) && i >= 0 && i < count))
  if (targets.size === 0) return bytes

  const { red, green, blue } = hexToRgb(options.color)
  const images = new Map<number, PDFImage>()

  for (let i = 0; i < count; i++) {
    if (!targets.has(i)) continue
    const label = `${options.prefix}${options.start + i}${options.suffix}`
    let image = images.get(i)
    if (!image) {
      const png = await renderPngText(label, {
        fontSize: options.fontSize,
        color: `rgb(${Math.round(red * 255)}, ${Math.round(green * 255)}, ${Math.round(blue * 255)})`,
        bold: false
      })
      image = await doc.embedPng(png)
      images.set(i, image)
    }

    const page = doc.getPage(i)
    const rect = getVisibleRect(page)
    if (rect.width <= 1 || rect.height <= 1) continue

    const rotation = readRotation(page)
    const marginX = Math.min(0.4, options.margin / rect.width)
    const marginY = Math.min(0.4, options.margin / rect.height)
    const { vx, vy } = anchorFor(options.position, marginX, marginY)
    const anchor = visualToUser(vx, vy, rect, rotation)

    const iw = image.width / 2
    const ih = image.height / 2
    const at = imageAtCenter(anchor.x, anchor.y, iw, ih, anchor.textRotation)
    page.drawImage(image, {
      x: at.x,
      y: at.y,
      width: iw,
      height: ih,
      rotate: degrees(anchor.textRotation)
    })
  }
  return doc.save()
}

/* ------------------------------------------------------------------ */
/* N-up 拼版                                                            */
/* ------------------------------------------------------------------ */

/** 把多页按网格拼到一张纸上，输出仅含拼版结果的新 PDF */
export async function nUpPages(
  bytes: Uint8Array,
  indices: number[],
  columns: number,
  rows: number
): Promise<Uint8Array> {
  const source = await PDFDocument.load(bytes, LOAD_OPTIONS)
  const count = source.getPageCount()
  if (count === 0) throw new Error('文档没有可拼版的页面')

  const cols = Math.max(1, Math.min(6, Math.floor(columns)))
  const rowsN = Math.max(1, Math.min(6, Math.floor(rows)))
  const perSheet = cols * rowsN
  const selected = [...new Set(indices)]
    .filter((i) => Number.isInteger(i) && i >= 0 && i < count)
    .sort((a, b) => a - b)
  if (selected.length === 0) throw new Error('没有选中任何页面')

  const first = source.getPage(selected[0])
  const visible = getVisibleRect(first)
  const sheetWidth = Math.max(visible.width, 200)
  const sheetHeight = Math.max(visible.height, 200)
  const cellWidth = sheetWidth / cols
  const cellHeight = sheetHeight / rowsN

  const output = await PDFDocument.create()
  const embedded = await output.embedPages(selected.map((i) => source.getPage(i)))

  for (let start = 0; start < embedded.length; start += perSheet) {
    const sheet = output.addPage([sheetWidth, sheetHeight])
    const group = embedded.slice(start, start + perSheet)
    // PDF 用户坐标 y 向上：第一行放在纸张顶部
    group.forEach((page, slot) => {
      const col = slot % cols
      const row = Math.floor(slot / cols)
      const x = col * cellWidth
      const y = sheetHeight - (row + 1) * cellHeight
      const scale = Math.min(cellWidth / page.width, cellHeight / page.height)
      const drawWidth = page.width * scale
      const drawHeight = page.height * scale
      sheet.drawPage(page, {
        x: x + (cellWidth - drawWidth) / 2,
        y: y + (cellHeight - drawHeight) / 2,
        width: drawWidth,
        height: drawHeight
      })
    })
  }
  return output.save()
}
