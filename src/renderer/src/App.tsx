import { useEffect, useRef, useState } from 'react'
import { toast, Toaster } from 'sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Toolbar } from '@/components/Toolbar'
import { DocumentTabs } from '@/components/DocumentTabs'
import { Sidebar } from '@/components/Sidebar'
import { SplitWorkspace } from '@/components/SplitWorkspace'
import { PdfViewer, type PdfViewerHandle } from '@/components/PdfViewer'
import { StatusBar } from '@/components/StatusBar'
import { BusyOverlay } from '@/components/BusyOverlay'
import { SplitByPagesDialog } from '@/components/SplitByPagesDialog'
import { CropDialog } from '@/components/CropDialog'
import { WatermarkDialog } from '@/components/WatermarkDialog'
import { ExtractPagesDialog } from '@/components/ExtractPagesDialog'
import { PageNumberDialog } from '@/components/PageNumberDialog'
import { DocumentPropertiesDialog } from '@/components/DocumentPropertiesDialog'
import { NUpDialog } from '@/components/NUpDialog'
import { SearchPanel } from '@/components/SearchPanel'
import { CloseConfirmDialog, type CloseChoice } from '@/components/CloseConfirmDialog'
import { AboutDialog } from '@/components/AboutDialog'
import { TutorialDialog } from '@/components/TutorialDialog'
import { SaveResultDialog } from '@/components/SaveResultDialog'
import { useDocumentStore } from '@/store/useDocumentStore'
import { useSplitStore } from '@/store/useSplitStore'
import { useUiStore } from '@/store/useUiStore'
import { useSearchStore } from '@/store/useSearchStore'
import { useSaveDialogStore } from '@/store/useSaveDialogStore'
import type { DocumentMeta } from '@/core/documentTools'

export default function App() {
  const {
    documents,
    activeId,
    openFiles,
    createDocument,
    saveDocument,
    saveDocumentAs,
    printDocument,
    closeDocument,
    requestClose,
    pendingCloseId,
    cancelClose,
    appendPage,
    insertPage,
    duplicatePageAt,
    removePageAt,
    exportSplit,
    replacePageWithSplit,
    splitByPages,
    rotatePages,
    cropPages,
    mergeExternalPdfs,
    applyWatermark,
    extractPages,
    applyPageNumbers,
    getMeta,
    updateMeta,
    copyPageText,
    extractAllText,
    nUpToPdf
  } = useDocumentStore()
  const { addLine, removeLine, clearLines } = useSplitStore()
  const searchStore = useSearchStore()
  const [splitMode, setSplitMode] = useState(false)
  const [selectedPage, setSelectedPage] = useState(0)
  const [jumpTo, setJumpTo] = useState<number | null>(null)
  const [splitByPagesOpen, setSplitByPagesOpen] = useState(false)
  const [cropOpen, setCropOpen] = useState(false)
  const [watermarkOpen, setWatermarkOpen] = useState(false)
  const [extractOpen, setExtractOpen] = useState(false)
  const [pageNumberOpen, setPageNumberOpen] = useState(false)
  const [propertiesOpen, setPropertiesOpen] = useState(false)
  const [meta, setMeta] = useState<DocumentMeta | null>(null)
  const [nUpOpen, setNUpOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [tutorialOpen, setTutorialOpen] = useState(false)
  const viewerRef = useRef<PdfViewerHandle>(null)
  const active = documents.find((d) => d.id === activeId)

  useEffect(() => {
    // 恢复上次阅读页码（打开文件时已按当前页数做过 clamp）
    const restored = active?.initialPage ?? 0
    setSelectedPage(restored)
    setJumpTo(restored > 0 ? restored : null)
    clearLines()
    useSearchStore.getState().reset()
    setMeta(null)
  }, [activeId])

  const safePage = Math.min(selectedPage, Math.max(0, (active?.pageCount ?? 1) - 1))
  const allPageIndices = active ? Array.from({ length: active.pageCount }, (_, i) => i) : []

  /** 记录阅读页码：同一路径节流 400ms，避免滚动时频繁写盘 */
  const lastRecordRef = useRef<{ path: string; page: number; at: number }>({ path: '', page: -1, at: 0 })
  const recordPage = (index: number) => {
    const path = documents.find((d) => d.id === activeId)?.path
    if (!path) return
    const now = Date.now()
    const last = lastRecordRef.current
    if (last.path === path && last.page === index && now - last.at < 400) return
    lastRecordRef.current = { path, page: index, at: now }
    void window.paperknife.setPagePosition(path, index).catch(() => {})
  }

  const handlePageChange = (index: number) => {
    setSelectedPage(index)
    recordPage(index)
  }

  const handleSelectPage = (index: number) => {
    setSelectedPage(index)
    setJumpTo(index)
    clearLines()
    viewerRef.current?.scrollToPage(index)
    recordPage(index)
  }

  const handleSetMode = (mode: 'read' | 'split') => {
    setSplitMode(mode === 'split')
    setJumpTo(null)
  }

  const handleReplaceSplit = async () => {
    if (!active) return
    const { ratios: current, direction } = useSplitStore.getState()
    if (current.length === 0) {
      toast.error('请先添加至少一条分割线')
      return
    }
    await replacePageWithSplit(active.id, safePage, current, direction)
    clearLines()
  }

  const handleExportSplit = async () => {
    if (!active) return
    const { ratios: current, direction } = useSplitStore.getState()
    if (current.length === 0) {
      toast.error('请先添加至少一条分割线')
      return
    }
    await useUiStore.getState().runBusy('正在导出 PDF…', async () => {
      const bytes = await exportSplit(active.id, safePage, current, direction)
      if (!bytes) return
      const path = await window.paperknife.savePdfPath(active.name.replace(/\.pdf$/i, '') + '-切分.pdf')
      if (!path) return
      try {
        await window.paperknife.writeFile(path, bytes)
        useSaveDialogStore.getState().show({
          title: '已导出切分结果',
          paths: [path],
          kind: 'file'
        })
      } catch {
        toast.error('导出保存失败')
      }
    })
  }

  /** 打开搜索面板：首次打开或文档字节变化后重新提取全文 */
  const handleOpenSearch = async () => {
    if (!active) return
    const store = useSearchStore.getState()
    store.setOpen(true)
    if (store.pages.length === 0) {
      store.setLoading(true)
      try {
        store.setPages(await extractAllText(active.id))
      } finally {
        store.setLoading(false)
      }
    }
  }

  /** 关闭确认对话框：仅在真正保存成功后关闭文档，取消保存则留在对话框 */
  const handleCloseChoice = async (choice: CloseChoice) => {
    if (!pendingCloseId) return
    if (choice === 'cancel') {
      cancelClose()
      return
    }
    if (choice === 'discard') {
      closeDocument(pendingCloseId)
      return
    }
    const saved = choice === 'save'
      ? await saveDocument(pendingCloseId)
      : await saveDocumentAs(pendingCloseId)
    if (saved) closeDocument(pendingCloseId)
  }

  /** 单页分割线菜单动作：先切到切分视图再操作，确保用户看得见结果 */
  const handleLineAction = (action: 'add' | 'remove' | 'clear') => {
    if (!active) return
    if (!splitMode) handleSetMode('split')
    if (action === 'add') addLine()
    else if (action === 'remove') removeLine()
    else clearLines()
  }

  useEffect(() => {
    return window.paperknife.onMenuAction((action, payload) => {
      switch (action) {
        case 'new':
          createDocument()
          break
        case 'open':
          window.paperknife.openPdfs().then((files) => openFiles(files))
          break
        case 'open-recent':
          if (payload) {
            window.paperknife.readPdfFile(payload).then((file) => {
              if (file) openFiles([file])
              else toast.error('最近文件已不存在或无法读取')
            })
          }
          break
        case 'clear-recent':
          window.paperknife.clearRecentFiles().then(() => toast.success('已清空最近文件'))
          break
        case 'save':
          if (active) saveDocument(active.id)
          break
        case 'save-as':
          if (active) saveDocumentAs(active.id)
          break
        case 'print':
          if (active) printDocument(active.id)
          break
        case 'close':
          if (active) requestClose(active.id)
          break
        case 'duplicate-page':
          if (active) duplicatePageAt(active.id, safePage)
          break
        case 'insert-page':
          if (active) insertPage(active.id, safePage + 1)
          break
        case 'delete-page':
          if (active) removePageAt(active.id, safePage)
          break
        case 'read-mode':
          handleSetMode('read')
          break
        case 'split-mode':
          handleSetMode('split')
          break
        case 'zoom-in':
          viewerRef.current?.zoomIn()
          break
        case 'zoom-out':
          viewerRef.current?.zoomOut()
          break
        case 'fit-width':
          viewerRef.current?.fitWidth()
          break
        case 'fit-page':
          viewerRef.current?.fitPage()
          break
        case 'go-first':
          handleSelectPage(0)
          break
        case 'go-prev':
          handleSelectPage(Math.max(0, safePage - 1))
          break
        case 'go-next':
          handleSelectPage(Math.min((active?.pageCount ?? 1) - 1, safePage + 1))
          break
        case 'go-last':
          handleSelectPage((active?.pageCount ?? 1) - 1)
          break
        case 'split-add-line':
          handleLineAction('add')
          break
        case 'split-remove-line':
          handleLineAction('remove')
          break
        case 'split-clear-lines':
          handleLineAction('clear')
          break
        case 'split-replace':
          handleSetMode('split')
          handleReplaceSplit()
          break
        case 'split-export':
          handleSetMode('split')
          handleExportSplit()
          break
        case 'split-by-pages':
          if (active) setSplitByPagesOpen(true)
          break
        case 'extract-pages':
          if (active) setExtractOpen(true)
          break
        case 'rotate-cw':
          if (active) rotatePages(active.id, [safePage], 90)
          break
        case 'rotate-ccw':
          if (active) rotatePages(active.id, [safePage], -90)
          break
        case 'rotate-all-cw':
          if (active) rotatePages(active.id, Array.from({ length: active.pageCount }, (_, i) => i), 90)
          break
        case 'crop-page':
          if (active) setCropOpen(true)
          break
        case 'merge-pdf':
          if (active) mergeExternalPdfs(active.id, safePage + 1)
          break
        case 'watermark':
          if (active) setWatermarkOpen(true)
          break
        case 'page-numbers':
          if (active) setPageNumberOpen(true)
          break
        case 'document-properties':
          if (active) setPropertiesOpen(true)
          break
        case 'search':
          handleOpenSearch()
          break
        case 'copy-page-text':
          if (active) copyPageText(active.id, safePage)
          break
        case 'n-up':
          if (active) setNUpOpen(true)
          break
        case 'about':
          setAboutOpen(true)
          break
        case 'tutorial':
          setTutorialOpen(true)
          break
      }
    })
  }, [active, safePage, splitMode, openFiles, createDocument, saveDocument, saveDocumentAs, printDocument, closeDocument, requestClose, appendPage, insertPage, duplicatePageAt, removePageAt, exportSplit, replacePageWithSplit, splitByPages, rotatePages, mergeExternalPdfs, extractAllText, copyPageText])

  return (
    <TooltipProvider delayDuration={300}>
      <div className="relative flex h-full flex-col overflow-hidden">
        <Toolbar
          splitMode={splitMode}
          onToggleSplit={handleSetMode}
          onRotate={() => {
            if (active) rotatePages(active.id, [safePage], 90)
          }}
          onCrop={() => setCropOpen(true)}
          onMerge={() => {
            if (active) mergeExternalPdfs(active.id, safePage + 1)
          }}
          onWatermark={() => setWatermarkOpen(true)}
          onExtract={() => setExtractOpen(true)}
          onSearch={handleOpenSearch}
        />
        <DocumentTabs />
        <div className="flex min-h-0 flex-1">
          <Sidebar
            selectedPage={safePage}
            onSelectPage={handleSelectPage}
            onCropPage={(index) => {
              setSelectedPage(index)
              setCropOpen(true)
            }}
          />
          <main className="flex min-h-0 min-w-0 flex-1 flex-col">
            {active ? (
              splitMode ? (
                <SplitWorkspace
                  docId={active.id}
                  pageIndex={safePage}
                  pageCount={active.pageCount}
                  onSelectPage={(index) => {
                    setSelectedPage(index)
                    clearLines()
                  }}
                />
              ) : (
                <PdfViewer
                  ref={viewerRef}
                  bytes={active.bytes}
                  pageCount={active.pageCount}
                  onPageChange={handlePageChange}
                  jumpTo={jumpTo}
                />
              )
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-[#e8e8ed] text-center">
                <div className="text-lg font-semibold text-foreground/80">Paperknife</div>
                <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
                  打开 PDF 后即可连续滚动阅读；切到「切分」模式可在单页上画水平线切成多页
                </p>
              </div>
            )}
          </main>
        </div>
        <StatusBar pageIndex={safePage} />
        <BusyOverlay />
        <SplitByPagesDialog
          open={splitByPagesOpen}
          onOpenChange={setSplitByPagesOpen}
          pageCount={active?.pageCount ?? 0}
          onConfirm={(groupSize) => {
            if (active) splitByPages(active.id, groupSize)
          }}
        />
        <CropDialog
          open={cropOpen}
          onOpenChange={setCropOpen}
          currentPage={safePage}
          onConfirm={(margins, scope) => {
            if (active) cropPages(active.id, scope === 'current' ? [safePage] : allPageIndices, margins)
          }}
        />
        <WatermarkDialog
          open={watermarkOpen}
          onOpenChange={setWatermarkOpen}
          currentPage={safePage}
          onConfirm={(options, scope) => {
            if (active) applyWatermark(active.id, scope === 'current' ? [safePage] : allPageIndices, options)
          }}
        />
        <ExtractPagesDialog
          open={extractOpen}
          onOpenChange={setExtractOpen}
          pageCount={active?.pageCount ?? 0}
          onConfirm={(indices) => {
            if (active) extractPages(active.id, indices, active.name.replace(/\.pdf$/i, '') + '-选页.pdf')
          }}
        />
        <PageNumberDialog
          open={pageNumberOpen}
          onOpenChange={setPageNumberOpen}
          currentPage={safePage}
          onConfirm={(options, scope) => {
            if (active) applyPageNumbers(active.id, scope === 'current' ? [safePage] : allPageIndices, options)
          }}
        />
        <DocumentPropertiesDialog
          open={propertiesOpen}
          onOpenChange={setPropertiesOpen}
          meta={meta}
          onLoad={() => {
            if (active) getMeta(active.id).then(setMeta)
          }}
          onConfirm={(value) => {
            if (active) updateMeta(active.id, value)
          }}
        />
        <NUpDialog
          open={nUpOpen}
          onOpenChange={setNUpOpen}
          pageCount={active?.pageCount ?? 0}
          onConfirm={(columns, rows) => {
            if (active) nUpToPdf(active.id, allPageIndices, columns, rows, active.name.replace(/\.pdf$/i, '') + '-拼版.pdf')
          }}
        />
        <SearchPanel onJump={(index) => {
          setSelectedPage(index)
          setJumpTo(index)
          viewerRef.current?.scrollToPage(index)
        }} />
        <CloseConfirmDialog
          open={!!pendingCloseId}
          name={documents.find((d) => d.id === pendingCloseId)?.name ?? ''}
          onChoose={handleCloseChoice}
        />
        <AboutDialog open={aboutOpen} onOpenChange={setAboutOpen} />
        <TutorialDialog open={tutorialOpen} onOpenChange={setTutorialOpen} />
        <SaveResultDialog />
        <Toaster position="top-center" richColors closeButton />
      </div>
    </TooltipProvider>
  )
}
