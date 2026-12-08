import * as pdfjs from 'pdfjs-dist'
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = workerSrc

const LOAD_OPTIONS = { useSystemFonts: true } as const

/**
 * pdf.js 会把传入 data 的底层 ArrayBuffer transfer 给 worker（见 pdf.mjs 的
 * GetDocRequest），transfer 后原 Uint8Array 会被 detach 成 0 长度。
 * 这里必须传副本，否则调用方（store 里的 doc.bytes）会被掏空，
 * 后续任何 pdf-lib 操作都会报 "No PDF header found"。
 */
function safeBytes(bytes: Uint8Array): Uint8Array {
  return new Uint8Array(bytes)
}

/** 单页提取结果 */
export interface PageText {
  pageNumber: number
  text: string
}

/** 搜索命中：页码索引(0-based) + 上下文摘要 */
export interface SearchHit {
  pageIndex: number
  /** 命中的那一行/片段 */
  excerpt: string
  /** 关键词在 excerpt 中的位置，用于高亮 */
  matchStart: number
}

/**
 * 提取所有页的纯文本。扫描件（无文本层）会得到空字符串。
 * 每页文本用换行连接各 TextItem，便于按行展示上下文。
 */
export async function collectPageTexts(bytes: Uint8Array): Promise<PageText[]> {
  const task = pdfjs.getDocument({ data: safeBytes(bytes), ...LOAD_OPTIONS })
  const doc = await task.promise
  try {
    const results: PageText[] = []
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
      const page = await doc.getPage(pageNumber)
      const content = await page.getTextContent()
      const lines: string[] = []
      let currentLine = ''
      let lastY: number | null = null

      for (const item of content.items) {
        if (!('str' in item)) continue
        const y = item.transform[5]
        // 同一行的 item 纵坐标接近；换行时另起一行
        if (lastY !== null && Math.abs(y - lastY) > 2) {
          if (currentLine.trim()) lines.push(currentLine.trim())
          currentLine = ''
        }
        currentLine += item.str
        lastY = y
      }
      if (currentLine.trim()) lines.push(currentLine.trim())
      results.push({ pageNumber, text: lines.join('\n') })
    }
    return results
  } finally {
    await doc.destroy()
  }
}

/** 在已提取的文本中搜索，返回带上下文的命中列表 */
export function searchInTexts(
  pages: PageText[],
  query: string,
  caseSensitive = false
): SearchHit[] {
  const needle = query.trim()
  if (!needle) return []
  const compare = caseSensitive ? needle : needle.toLowerCase()
  const hits: SearchHit[] = []
  const contextRadius = 36

  for (const page of pages) {
    const original = page.text
    const haystack = caseSensitive ? original : original.toLowerCase()
    let from = 0
    while (from <= haystack.length - compare.length) {
      const at = haystack.indexOf(compare, from)
      if (at === -1) break
      const start = Math.max(0, at - contextRadius)
      const end = Math.min(original.length, at + needle.length + contextRadius)
      let excerpt = original.slice(start, end).replace(/\n/g, ' ')
      if (start > 0) excerpt = '…' + excerpt
      if (end < original.length) excerpt = excerpt + '…'
      hits.push({
        pageIndex: page.pageNumber - 1,
        excerpt,
        matchStart: at - start + (start > 0 ? 1 : 0)
      })
      from = at + Math.max(1, needle.length)
      // 单页最多返回 20 条，避免结果爆炸
      if (hits.length > 0 && hits.filter((h) => h.pageIndex === page.pageNumber - 1).length >= 20) break
    }
  }
  return hits
}

/* ------------------------------------------------------------------ */
/* 书签 / 大纲                                                          */
/* ------------------------------------------------------------------ */

export interface BookmarkNode {
  title: string
  pageIndex: number | null
  children: BookmarkNode[]
}

/** 读取 PDF 大纲并解析成页码（0-based）；无大纲时返回空数组 */
export async function collectBookmarks(bytes: Uint8Array): Promise<BookmarkNode[]> {
  const task = pdfjs.getDocument({ data: safeBytes(bytes), ...LOAD_OPTIONS })
  const doc = await task.promise
  try {
    const outline = await doc.getOutline()
    if (!outline || outline.length === 0) return []

    const resolvePageIndex = async (dest: unknown): Promise<number | null> => {
      try {
        let resolved: unknown = dest
        if (typeof dest === 'string') resolved = await doc.getDestination(dest)
        if (!Array.isArray(resolved) || resolved.length === 0) return null
        const ref = resolved[0]
        if (ref && typeof ref === 'object' && 'num' in ref && 'gen' in ref) {
          return await doc.getPageIndex(ref as { num: number; gen: number })
        }
        // dest[0] 也可能是数字页码（0-based）
        if (typeof ref === 'number') return ref
        return null
      } catch {
        return null
      }
    }

    type OutlineLike = { title: string; dest: string | unknown[] | null; items?: OutlineLike[] }
    const build = async (items: OutlineLike[]): Promise<BookmarkNode[]> => {
      const nodes: BookmarkNode[] = []
      for (const item of items) {
        nodes.push({
          title: item.title || '(未命名书签)',
          pageIndex: await resolvePageIndex(item.dest),
          children: await build(item.items ?? [])
        })
      }
      return nodes
    }
    return await build(outline)
  } finally {
    await doc.destroy()
  }
}
