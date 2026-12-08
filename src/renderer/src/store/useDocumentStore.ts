import { create } from 'zustand'
import { toast } from 'sonner'
import {
  appendBlankPage,
  copyPageToDocument,
  createEmptyPdf,
  deletePage,
  duplicatePage,
  getPageCount,
  insertBlankPage,
  reorderPage
} from '../core/pdfEngine'
import {
  computeRanges,
  splitDocumentByPages,
  splitPageHorizontally,
  splitPageInDocument,
  type SplitDirection
} from '../core/splitter'
import {
  addWatermark,
  cropPages,
  extractPages,
  mergeExternalPdfs,
  renderWatermarkPng,
  rotatePages,
  type CropMargins,
  type WatermarkOptions
} from '../core/editor'
import {
  addPageNumbers,
  getDocumentMeta,
  nUpPages,
  setDocumentMeta,
  type DocumentMeta,
  type PageNumberOptions
} from '../core/documentTools'
import { collectPageTexts } from '../core/textExtract'
import { useUiStore } from './useUiStore'
import { useSaveDialogStore } from './useSaveDialogStore'

export interface PdfDocument {
  id: string
  name: string
  bytes: Uint8Array
  pageCount: number
  dirty: boolean
  /** 本地文件路径；新建但未保存的文档没有此字段 */
  path?: string
  /** 打开时应恢复的阅读页码（0-based），仅首次打开时消费 */
  initialPage?: number
}

export interface OpenFile {
  name: string
  path: string
  data: Uint8Array
  /** 恢复的阅读页码（0-based） */
  initialPage?: number
}

/** 临时取出的页面：保存当时文档字节快照，后续源文档改动不影响 */
export interface PageClipboard {
  bytes: Uint8Array
  pageIndex: number
  sourceName: string
}

interface DocumentState {
  documents: PdfDocument[]
  activeId: string | null
  pageClipboard: PageClipboard | null
  /** 待确认关闭的文档 id；有未保存修改时由 requestClose 设置 */
  pendingCloseId: string | null

  openFiles: (files: OpenFile[]) => Promise<void>
  createDocument: () => Promise<void>
  /** 关闭文档；若有未保存修改则弹出确认对话框 */
  requestClose: (id: string) => void
  /** 真正关闭文档（跳过脏检查），供确认对话框放弃修改时调用 */
  closeDocument: (id: string) => void
  cancelClose: () => void
  setActive: (id: string) => void
  appendPage: (id: string) => Promise<void>
  insertPage: (id: string, index: number) => Promise<void>
  duplicatePageAt: (id: string, index: number) => Promise<void>
  copyPageToClipboard: (id: string, index: number) => void
  pastePageFromClipboard: (id: string, index: number) => Promise<void>
  removePageAt: (id: string, index: number) => Promise<void>
  reorderPages: (id: string, from: number, to: number) => Promise<void>
  /** 返回是否真正保存成功（用户在对话框取消则为 false） */
  saveDocument: (id: string) => Promise<boolean>
  saveDocumentAs: (id: string) => Promise<boolean>
  printDocument: (id: string) => Promise<void>
  exportSplit: (id: string, pageIndex: number, ratios: number[], direction?: SplitDirection) => Promise<Uint8Array | null>
  replacePageWithSplit: (id: string, pageIndex: number, ratios: number[], direction?: SplitDirection) => Promise<void>
  /** 按每 N 页一组把整个文档拆成多个 PDF 并写入所选文件夹 */
  splitByPages: (id: string, groupSize: number) => Promise<void>

  /** 旋转指定页；delta 为叠加角度，正数顺时针 */
  rotatePages: (id: string, indices: number[], delta: number) => Promise<void>
  /** 裁剪指定页的可见区域，margins 单位为 pt */
  cropPages: (id: string, indices: number[], margins: CropMargins) => Promise<void>
  /** 选择外部 PDF 并合并进当前文档；atIndex 省略时追加到末尾 */
  mergeExternalPdfs: (id: string, atIndex?: number) => Promise<void>
  /** 给指定页叠加文字水印 */
  applyWatermark: (id: string, indices: number[], options: WatermarkOptions) => Promise<void>
  /** 按页索引抽取新 PDF 并保存到指定文件 */
  extractPages: (id: string, indices: number[], suggestedName: string) => Promise<void>

  /** 批量叠加页码 */
  applyPageNumbers: (id: string, indices: number[], options: PageNumberOptions) => Promise<void>
  /** 读取文档元数据 */
  getMeta: (id: string) => Promise<DocumentMeta | null>
  /** 更新文档元数据 */
  updateMeta: (id: string, meta: Pick<DocumentMeta, 'title' | 'author' | 'subject' | 'keywords'>) => Promise<void>
  /** 复制指定页的纯文本到剪贴板 */
  copyPageText: (id: string, pageIndex: number) => Promise<void>
  /** 提取全文文本（供搜索用），扫描件返回空文本 */
  extractAllText: (id: string) => Promise<import('../core/textExtract').PageText[]>
  /** N-up 拼版并保存为新 PDF */
  nUpToPdf: (id: string, indices: number[], columns: number, rows: number, suggestedName: string) => Promise<void>
}

function makeId() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2)
}

function patchDoc(
  documents: PdfDocument[],
  id: string,
  updater: (doc: PdfDocument) => PdfDocument
): PdfDocument[] {
  return documents.map((doc) => (doc.id === id ? updater(doc) : doc))
}

export const useDocumentStore = create<DocumentState>((set, get) => ({
  documents: [],
  activeId: null,
  pageClipboard: null,
  pendingCloseId: null,

  openFiles: (files) =>
    useUiStore.getState().runBusy('正在打开文件…', async () => {
      if (files.length === 0) return
      const session = await window.paperknife.getSession()
      const loaded: PdfDocument[] = []
      for (const file of files) {
        try {
          const pageCount = await getPageCount(file.data)
          // 兼容保护：文档被更新后页数变少时，把上次页码 clamp 到合法范围；
          // pageCount 为 0 时无页可跳，统一回到 0
          const saved = session.pagePositions[file.path]
          const initialPage =
            pageCount > 0 && typeof saved === 'number' && Number.isFinite(saved)
              ? Math.min(Math.max(0, Math.floor(saved)), pageCount - 1)
              : 0
          loaded.push({
            id: makeId(),
            name: file.name,
            bytes: file.data,
            pageCount,
            dirty: false,
            path: file.path,
            initialPage
          })
          // 记入最近文件（去重/上限由主进程负责）；记录失败不应阻断打开
          void window.paperknife
            .addRecentFile({ path: file.path, name: file.name, lastPage: initialPage })
            .catch(() => {})
        } catch {
          toast.error(`无法打开 ${file.name}：文件损坏或已加密`)
        }
      }
      if (loaded.length === 0) return
      set((state) => ({
        documents: [...state.documents, ...loaded],
        activeId: loaded[loaded.length - 1].id
      }))
      toast.success(`已打开 ${loaded.length} 个文档`)
    }),

  createDocument: () =>
    useUiStore.getState().runBusy('正在新建文档…', async () => {
      const bytes = await createEmptyPdf(1)
      const doc: PdfDocument = {
        id: makeId(),
        name: `未命名文档 ${get().documents.length + 1}.pdf`,
        bytes,
        pageCount: 1,
        dirty: true
      }
      set((state) => ({ documents: [...state.documents, doc], activeId: doc.id }))
      toast.success('已新建空文档')
    }),

  requestClose: (id) => {
    const doc = get().documents.find((d) => d.id === id)
    if (!doc) return
    if (doc.dirty) {
      set({ pendingCloseId: id })
      return
    }
    get().closeDocument(id)
  },

  closeDocument: (id) => {
    set((state) => {
      const documents = state.documents.filter((doc) => doc.id !== id)
      const activeId = state.activeId === id ? (documents[0]?.id ?? null) : state.activeId
      return { documents, activeId, pendingCloseId: state.pendingCloseId === id ? null : state.pendingCloseId }
    })
    toast.success('已关闭文档')
  },

  cancelClose: () => set({ pendingCloseId: null }),

  setActive: (id) => set({ activeId: id }),

  appendPage: (id) =>
    useUiStore.getState().runBusy('正在新增空白页…', async () => {
      const doc = get().documents.find((d) => d.id === id)
      if (!doc) return
      try {
        const bytes = await appendBlankPage(doc.bytes)
        set((state) => ({
          documents: patchDoc(state.documents, id, (d) => ({
            ...d,
            bytes,
            pageCount: d.pageCount + 1,
            dirty: true
          }))
        }))
        toast.success('已在末尾新增空白页')
      } catch {
        toast.error('新增页面失败')
      }
    }),

  insertPage: (id, index) =>
    useUiStore.getState().runBusy('正在插入空白页…', async () => {
      const doc = get().documents.find((d) => d.id === id)
      if (!doc) return
      try {
        const bytes = await insertBlankPage(doc.bytes, index)
        set((state) => ({
          documents: patchDoc(state.documents, id, (d) => ({
            ...d,
            bytes,
            pageCount: d.pageCount + 1,
            dirty: true
          }))
        }))
        toast.success(`已在第 ${index + 1} 页后插入空白页`)
      } catch {
        toast.error('插入页面失败')
      }
    }),

  duplicatePageAt: (id, index) =>
    useUiStore.getState().runBusy('正在复制页面…', async () => {
      const doc = get().documents.find((d) => d.id === id)
      if (!doc) return
      try {
        const bytes = await duplicatePage(doc.bytes, index)
        set((state) => ({
          documents: patchDoc(state.documents, id, (d) => ({
            ...d,
            bytes,
            pageCount: d.pageCount + 1,
            dirty: true
          }))
        }))
        toast.success(`已复制第 ${index + 1} 页`)
      } catch {
        toast.error('复制页面失败')
      }
    }),

  copyPageToClipboard: (id, index) => {
    const doc = get().documents.find((d) => d.id === id)
    if (!doc) return
    // 保存当前字节快照：源文档后续编辑生成新 bytes，不会影响已取出的页
    set({ pageClipboard: { bytes: doc.bytes, pageIndex: index, sourceName: doc.name } })
    toast.success(`已复制第 ${index + 1} 页，可在目标文档右键贴入`)
  },

  pastePageFromClipboard: (id, index) =>
    useUiStore.getState().runBusy('正在贴入页面…', async () => {
      const clip = get().pageClipboard
      const doc = get().documents.find((d) => d.id === id)
      if (!clip || !doc) return
      try {
        const bytes = await copyPageToDocument(clip.bytes, clip.pageIndex, doc.bytes, index)
        // 贴入固定增加一页，直接用 store 里的页数 +1，无需重新解析 PDF
        const pageCount = doc.pageCount + 1
        set((state) => ({
          documents: patchDoc(state.documents, id, (d) => ({ ...d, bytes, pageCount, dirty: true }))
        }))
        toast.success(`已贴入第 ${index + 1} 页位置`)
      } catch {
        toast.error('贴入页面失败')
      }
    }),

  removePageAt: (id, index) =>
    useUiStore.getState().runBusy('正在删除页面…', async () => {
      const doc = get().documents.find((d) => d.id === id)
      if (!doc) return
      if (doc.pageCount <= 1) {
        toast.error('文档至少需要保留一页')
        return
      }
      try {
        const bytes = await deletePage(doc.bytes, index)
        set((state) => ({
          documents: patchDoc(state.documents, id, (d) => ({
            ...d,
            bytes,
            pageCount: d.pageCount - 1,
            dirty: true
          }))
        }))
        toast.success(`已删除第 ${index + 1} 页`)
      } catch {
        toast.error('删除页面失败')
      }
    }),

  reorderPages: (id, from, to) =>
    useUiStore.getState().runBusy('正在调整页面顺序…', async () => {
      const doc = get().documents.find((d) => d.id === id)
      if (!doc) return
      if (doc.pageCount < 2 || from === to) return
      try {
        const bytes = await reorderPage(doc.bytes, from, to)
        set((state) => ({
          documents: patchDoc(state.documents, id, (d) => ({ ...d, bytes, dirty: true }))
        }))
        toast.success(`已把第 ${from + 1} 页移到第 ${to + 1} 页位置`)
      } catch {
        toast.error('调整页面顺序失败')
      }
    }),

  exportSplit: (id, pageIndex, ratios, direction = 'horizontal') =>
    useUiStore.getState().runBusy('正在切分页面…', async () => {
      const doc = get().documents.find((d) => d.id === id)
      if (!doc) return null
      try {
        return await splitPageHorizontally(doc.bytes, pageIndex, ratios, { direction })
      } catch (error) {
        toast.error(error instanceof Error ? error.message : '切分失败')
        return null
      }
    }),

  replacePageWithSplit: (id, pageIndex, ratios, direction = 'horizontal') =>
    useUiStore.getState().runBusy('正在切分并替换页面…', async () => {
      const doc = get().documents.find((d) => d.id === id)
      if (!doc) return
      try {
        const bytes = await splitPageInDocument(doc.bytes, pageIndex, ratios, { direction })
        // 切分后页数 = 原页数 - 被替换的 1 页 + 切出的段数；无需重新解析字节
        const pageCount = doc.pageCount - 1 + computeRanges(ratios).length
        set((state) => ({
          documents: patchDoc(state.documents, id, (d) => ({ ...d, bytes, pageCount, dirty: true }))
        }))
        toast.success(`已切分为 ${pageCount} 页（原 ${doc.pageCount} 页）`)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : '切分失败')
      }
    }),

  splitByPages: (id, groupSize) =>
    useUiStore.getState().runBusy('正在按页码分割文档…', async () => {
      const doc = get().documents.find((d) => d.id === id)
      if (!doc) return
      try {
        const parts = await splitDocumentByPages(doc.bytes, groupSize)
        const directory = await window.paperknife.selectDirectory()
        if (!directory) return

        const base = doc.name.replace(/\.pdf$/i, '')
        const pad = String(parts.length).length
        const files = parts.map((part, index) => ({
          name: `${base}_${String(index + 1).padStart(pad, '0')}_p${part.startPage + 1}-${part.endPage + 1}.pdf`,
          data: part.bytes
        }))
        await window.paperknife.writeFiles(directory, files)
        useSaveDialogStore.getState().show({
          title: `已按每 ${groupSize} 页拆成 ${parts.length} 个 PDF`,
          paths: [directory],
          kind: 'folder'
        })
      } catch (error) {
        toast.error(error instanceof Error ? error.message : '按页码分割失败')
      }
    }),

  saveDocument: (id) =>
    useUiStore.getState().runBusy('正在保存…', async () => {
      const doc = get().documents.find((d) => d.id === id)
      if (!doc) return false
      try {
        const path = await window.paperknife.savePdfPath(doc.name)
        if (!path) return false
        await window.paperknife.writeFile(path, doc.bytes)
        set((state) => ({
          documents: patchDoc(state.documents, id, (d) => ({ ...d, dirty: false, path }))
        }))
        useSaveDialogStore.getState().show({ title: '已保存', paths: [path], kind: 'file' })
        return true
      } catch {
        toast.error('保存失败')
        return false
      }
    }),

  saveDocumentAs: (id) =>
    useUiStore.getState().runBusy('正在另存为…', async () => {
      const doc = get().documents.find((d) => d.id === id)
      if (!doc) return false
      try {
        const base = doc.name.replace(/\.pdf$/i, '')
        const path = await window.paperknife.savePdfPath(`${base} - 副本.pdf`)
        if (!path) return false
        await window.paperknife.writeFile(path, doc.bytes)
        set((state) => ({
          documents: patchDoc(state.documents, id, (d) => ({ ...d, dirty: false, path }))
        }))
        useSaveDialogStore.getState().show({ title: '已另存为', paths: [path], kind: 'file' })
        return true
      } catch {
        toast.error('另存为失败')
        return false
      }
    }),

  printDocument: (id) =>
    useUiStore.getState().runBusy('正在准备打印…', async () => {
      const doc = get().documents.find((d) => d.id === id)
      if (!doc) return
      try {
        const printed = await window.paperknife.printPdf(doc.bytes)
        if (printed) toast.success('已发送到打印机')
      } catch {
        toast.error('打印失败')
      }
    }),

  rotatePages: (id, indices, delta) =>
    useUiStore.getState().runBusy('正在旋转页面…', async () => {
      const doc = get().documents.find((d) => d.id === id)
      if (!doc || indices.length === 0) return
      try {
        const bytes = await rotatePages(doc.bytes, indices, delta)
        set((state) => ({
          documents: patchDoc(state.documents, id, (d) => ({ ...d, bytes, dirty: true }))
        }))
        toast.success(`已旋转 ${indices.length} 页`)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : '旋转失败')
      }
    }),

  cropPages: (id, indices, margins) =>
    useUiStore.getState().runBusy('正在裁剪页面…', async () => {
      const doc = get().documents.find((d) => d.id === id)
      if (!doc || indices.length === 0) return
      try {
        const bytes = await cropPages(doc.bytes, indices, margins)
        set((state) => ({
          documents: patchDoc(state.documents, id, (d) => ({ ...d, bytes, dirty: true }))
        }))
        toast.success(`已裁剪 ${indices.length} 页`)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : '裁剪失败')
      }
    }),

  mergeExternalPdfs: (id, atIndex) =>
    useUiStore.getState().runBusy('正在合并外部 PDF…', async () => {
      const doc = get().documents.find((d) => d.id === id)
      if (!doc) return
      try {
        const files = await window.paperknife.openPdfs()
        if (files.length === 0) return
        const sources = files.map((file) => file.data)
        const { bytes, addedCount } = await mergeExternalPdfs(doc.bytes, sources, atIndex)
        set((state) => ({
          documents: patchDoc(state.documents, id, (d) => ({
            ...d,
            bytes,
            pageCount: d.pageCount + addedCount,
            dirty: true
          }))
        }))
        toast.success(`已合并 ${addedCount} 页（来自 ${files.length} 个文件）`)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : '合并失败')
      }
    }),

  applyWatermark: (id, indices, options) =>
    useUiStore.getState().runBusy('正在添加水印…', async () => {
      const doc = get().documents.find((d) => d.id === id)
      if (!doc || indices.length === 0) return
      try {
        const png = await renderWatermarkPng(options)
        const bytes = await addWatermark(doc.bytes, indices, options, png)
        set((state) => ({
          documents: patchDoc(state.documents, id, (d) => ({ ...d, bytes, dirty: true }))
        }))
        toast.success(`已给 ${indices.length} 页添加水印`)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : '添加水印失败')
      }
    }),

  extractPages: (id, indices, suggestedName) =>
    useUiStore.getState().runBusy('正在生成选页 PDF…', async () => {
      const doc = get().documents.find((d) => d.id === id)
      if (!doc || indices.length === 0) return
      try {
        const bytes = await extractPages(doc.bytes, indices)
        const path = await window.paperknife.savePdfPath(suggestedName)
        if (!path) return
        await window.paperknife.writeFile(path, bytes)
        useSaveDialogStore.getState().show({
          title: '已导出选页 PDF',
          paths: [path],
          kind: 'file'
        })
      } catch (error) {
        toast.error(error instanceof Error ? error.message : '生成选页 PDF 失败')
      }
    }),

  applyPageNumbers: (id, indices, options) =>
    useUiStore.getState().runBusy('正在添加页码…', async () => {
      const doc = get().documents.find((d) => d.id === id)
      if (!doc || indices.length === 0) return
      try {
        const bytes = await addPageNumbers(doc.bytes, indices, options)
        set((state) => ({
          documents: patchDoc(state.documents, id, (d) => ({ ...d, bytes, dirty: true }))
        }))
        toast.success(`已给 ${indices.length} 页添加页码`)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : '添加页码失败')
      }
    }),

  getMeta: async (id) => {
    const doc = get().documents.find((d) => d.id === id)
    if (!doc) return null
    try {
      return await getDocumentMeta(doc.bytes)
    } catch {
      toast.error('读取文档属性失败')
      return null
    }
  },

  updateMeta: (id, meta) =>
    useUiStore.getState().runBusy('正在更新文档属性…', async () => {
      const doc = get().documents.find((d) => d.id === id)
      if (!doc) return
      try {
        const bytes = await setDocumentMeta(doc.bytes, meta)
        set((state) => ({
          documents: patchDoc(state.documents, id, (d) => ({ ...d, bytes, dirty: true }))
        }))
        toast.success('文档属性已更新')
      } catch (error) {
        toast.error(error instanceof Error ? error.message : '更新文档属性失败')
      }
    }),

  copyPageText: (id, pageIndex) =>
    useUiStore.getState().runBusy('正在提取页面文本…', async () => {
      const doc = get().documents.find((d) => d.id === id)
      if (!doc) return
      try {
        const pages = await collectPageTexts(doc.bytes)
        const page = pages[pageIndex]
        if (!page || !page.text.trim()) {
          toast.error('该页没有可复制的文本（可能是扫描图片）')
          return
        }
        await window.paperknife.writeClipboardText(page.text)
        toast.success(`已复制第 ${pageIndex + 1} 页文本`)
      } catch {
        toast.error('提取页面文本失败')
      }
    }),

  extractAllText: async (id) => {
    const doc = get().documents.find((d) => d.id === id)
    if (!doc) return []
    return collectPageTexts(doc.bytes)
  },

  nUpToPdf: (id, indices, columns, rows, suggestedName) =>
    useUiStore.getState().runBusy('正在拼版…', async () => {
      const doc = get().documents.find((d) => d.id === id)
      if (!doc || indices.length === 0) return
      try {
        const bytes = await nUpPages(doc.bytes, indices, columns, rows)
        const path = await window.paperknife.savePdfPath(suggestedName)
        if (!path) return
        await window.paperknife.writeFile(path, bytes)
        const perSheet = columns * rows
        useSaveDialogStore.getState().show({
          title: `已拼成 ${Math.ceil(indices.length / perSheet)} 页`,
          paths: [path],
          kind: 'file'
        })
      } catch (error) {
        toast.error(error instanceof Error ? error.message : '拼版失败')
      }
    })
}))
