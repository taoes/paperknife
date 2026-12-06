import { PDFDocument } from 'pdf-lib'

export interface PageSize {
  width: number
  height: number
}

/** A4 尺寸（pt） */
export const A4_PAGE_SIZE: PageSize = { width: 595.28, height: 841.89 }

const LOAD_OPTIONS = { ignoreEncryption: true } as const

function readPageSize(doc: PDFDocument, preferIndex = 0): PageSize {
  const count = doc.getPageCount()
  if (count === 0) return A4_PAGE_SIZE
  const page = doc.getPage(Math.min(Math.max(preferIndex, 0), count - 1))
  return { width: page.getWidth(), height: page.getHeight() }
}

/** 创建空白 PDF。pageCount 为 0 时生成真正 0 页文档（pdf-lib 支持） */
export async function createEmptyPdf(pageCount = 1): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const size = readPageSize(doc)
  for (let i = 0; i < Math.max(0, pageCount); i++) doc.addPage([size.width, size.height])
  return doc.save()
}

export async function getPageCount(bytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(bytes, LOAD_OPTIONS)
  return doc.getPageCount()
}

export async function getPageSize(bytes: Uint8Array, pageIndex = 0): Promise<PageSize> {
  const doc = await PDFDocument.load(bytes, LOAD_OPTIONS)
  return readPageSize(doc, pageIndex)
}

/** 通过重建文档的方式重排页面，规避 pdf-lib 没有 insertPage 的限制 */
async function rebuild(
  bytes: Uint8Array,
  build: (source: PDFDocument, target: PDFDocument) => Promise<void>
): Promise<Uint8Array> {
  const source = await PDFDocument.load(bytes, LOAD_OPTIONS)
  const target = await PDFDocument.create()
  await build(source, target)
  return target.save()
}

async function copyAllPages(source: PDFDocument, target: PDFDocument): Promise<void> {
  const indices = source.getPageIndices()
  const pages = await target.copyPages(source, indices)
  pages.forEach((page) => target.addPage(page))
}

/** 在文档末尾追加空白页 */
export async function appendBlankPage(bytes: Uint8Array): Promise<Uint8Array> {
  return rebuild(bytes, async (source, target) => {
    await copyAllPages(source, target)
    const size = readPageSize(source)
    target.addPage([size.width, size.height])
  })
}

/** 在 index 位置插入空白页。index 会被 clamp 到 [0, pageCount] */
export async function insertBlankPage(bytes: Uint8Array, index: number): Promise<Uint8Array> {
  return rebuild(bytes, async (source, target) => {
    const count = source.getPageCount()
    const at = Math.max(0, Math.min(index, count))
    const size = readPageSize(source)
    for (let i = 0; i <= count; i++) {
      if (i === at) target.addPage([size.width, size.height])
      if (i < count) {
        const [page] = await target.copyPages(source, [i])
        target.addPage(page)
      }
    }
  })
}

/** 复制 index 位置的页，插到其后 */
export async function duplicatePage(bytes: Uint8Array, index: number): Promise<Uint8Array> {
  return rebuild(bytes, async (source, target) => {
    const count = source.getPageCount()
    if (count === 0) return
    const at = Math.max(0, Math.min(index, count - 1))
    for (let i = 0; i < count; i++) {
      const [page] = await target.copyPages(source, [i])
      target.addPage(page)
      if (i === at) {
        const [copy] = await target.copyPages(source, [i])
        target.addPage(copy)
      }
    }
  })
}

/** 删除 index 位置的页；仅剩一页时返回原 bytes */
export async function deletePage(bytes: Uint8Array, index: number): Promise<Uint8Array> {
  const source = await PDFDocument.load(bytes, LOAD_OPTIONS)
  const count = source.getPageCount()
  if (count <= 1) return bytes
  const at = Math.max(0, Math.min(index, count - 1))
  return rebuild(bytes, async (src, target) => {
    const indices = src.getPageIndices().filter((i) => i !== at)
    const pages = await target.copyPages(src, indices)
    pages.forEach((page) => target.addPage(page))
  })
}

/**
 * 把 fromIndex 的页移动到 toIndex 位置，其余页保持相对顺序。
 * 语义：源页占据目标页原来的位置，目标页及其后的页顺延。
 * pdf-lib 无 movePage，通过按新顺序批量 copyPages 重建文档。
 */
export async function reorderPage(
  bytes: Uint8Array,
  fromIndex: number,
  toIndex: number
): Promise<Uint8Array> {
  const source = await PDFDocument.load(bytes, LOAD_OPTIONS)
  const count = source.getPageCount()
  if (count < 2) return bytes
  const from = Math.max(0, Math.min(fromIndex, count - 1))
  const to = Math.max(0, Math.min(toIndex, count - 1))
  if (from === to) return bytes

  // 源页最终落到 to 这个索引上（目标页及其后的页顺延）。
  const order = source.getPageIndices().filter((i) => i !== from)
  order.splice(to, 0, from)

  return rebuild(bytes, async (src, target) => {
    const pages = await target.copyPages(src, order)
    pages.forEach((page) => target.addPage(page))
  })
}

/**
 * 把 sourceBytes 的第 sourceIndex 页复制到 targetBytes。
 * targetIndex 省略时追加到末尾；pdf-lib 无 insertPage，故重建目标文档。
 * 返回新的目标文档字节，源文档不变。
 */
export async function copyPageToDocument(
  sourceBytes: Uint8Array,
  sourceIndex: number,
  targetBytes: Uint8Array,
  targetIndex?: number
): Promise<Uint8Array> {
  const source = await PDFDocument.load(sourceBytes, LOAD_OPTIONS)
  const sourceCount = source.getPageCount()
  if (sourceCount === 0) throw new Error('源文档没有可复制的页面')
  const from = Math.max(0, Math.min(sourceIndex, sourceCount - 1))

  const target = await PDFDocument.load(targetBytes, LOAD_OPTIONS)
  const count = target.getPageCount()
  const at = targetIndex === undefined ? count : Math.max(0, Math.min(targetIndex, count))

  const output = await PDFDocument.create()
  const [copied] = await output.copyPages(source, [from])
  for (let i = 0; i <= count; i++) {
    if (i === at) output.addPage(copied)
    if (i < count) {
      const [page] = await output.copyPages(target, [i])
      output.addPage(page)
    }
  }
  return output.save()
}
