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
import { CloseConfirmDialog, type CloseChoice } from '@/components/CloseConfirmDialog'
import { AboutDialog } from '@/components/AboutDialog'
import { TutorialDialog } from '@/components/TutorialDialog'
import { useDocumentStore } from '@/store/useDocumentStore'
import { useSplitStore } from '@/store/useSplitStore'
import { useUiStore } from '@/store/useUiStore'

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
    splitByPages
  } = useDocumentStore()
  const { addLine, removeLine, clearLines } = useSplitStore()
  const [splitMode, setSplitMode] = useState(false)
  const [selectedPage, setSelectedPage] = useState(0)
  const [jumpTo, setJumpTo] = useState<number | null>(null)
  const [splitByPagesOpen, setSplitByPagesOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [tutorialOpen, setTutorialOpen] = useState(false)
  const viewerRef = useRef<PdfViewerHandle>(null)
  const active = documents.find((d) => d.id === activeId)

  useEffect(() => {
    setSelectedPage(0)
    setJumpTo(null)
    clearLines()
  }, [activeId])

  const safePage = Math.min(selectedPage, Math.max(0, (active?.pageCount ?? 1) - 1))

  const handleSelectPage = (index: number) => {
    setSelectedPage(index)
    setJumpTo(index)
    clearLines()
    viewerRef.current?.scrollToPage(index)
  }

  const handleSetMode = (mode: 'read' | 'split') => {
    setSplitMode(mode === 'split')
    setJumpTo(null)
  }

  const handleReplaceSplit = async () => {
    if (!active) return
    const current = useSplitStore.getState().ratios
    if (current.length === 0) {
      toast.error('请先添加至少一条分割线')
      return
    }
    await replacePageWithSplit(active.id, safePage, current)
    clearLines()
  }

  const handleExportSplit = async () => {
    if (!active) return
    const current = useSplitStore.getState().ratios
    if (current.length === 0) {
      toast.error('请先添加至少一条分割线')
      return
    }
    await useUiStore.getState().runBusy('正在导出 PDF…', async () => {
      const bytes = await exportSplit(active.id, safePage, current)
      if (!bytes) return
      const path = await window.paperknife.savePdfPath(active.name.replace(/\.pdf$/i, '') + '-切分.pdf')
      if (!path) return
      try {
        await window.paperknife.writeFile(path, bytes)
        toast.success('已导出切分结果到新文件')
      } catch {
        toast.error('导出保存失败')
      }
    })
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
    return window.paperknife.onMenuAction((action) => {
      switch (action) {
        case 'new':
          createDocument()
          break
        case 'open':
          window.paperknife.openPdfs().then((files) => openFiles(files))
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
        case 'about':
          setAboutOpen(true)
          break
        case 'tutorial':
          setTutorialOpen(true)
          break
      }
    })
  }, [active, safePage, splitMode, openFiles, createDocument, saveDocument, saveDocumentAs, printDocument, closeDocument, requestClose, appendPage, insertPage, duplicatePageAt, removePageAt, exportSplit, replacePageWithSplit, splitByPages])

  return (
    <TooltipProvider delayDuration={300}>
      <div className="relative flex h-full flex-col overflow-hidden">
        <Toolbar splitMode={splitMode} onToggleSplit={handleSetMode} />
        <DocumentTabs />
        <div className="flex min-h-0 flex-1">
          <Sidebar selectedPage={safePage} onSelectPage={handleSelectPage} />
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
                  onPageChange={setSelectedPage}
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
        <CloseConfirmDialog
          open={!!pendingCloseId}
          name={documents.find((d) => d.id === pendingCloseId)?.name ?? ''}
          onChoose={handleCloseChoice}
        />
        <AboutDialog open={aboutOpen} onOpenChange={setAboutOpen} />
        <TutorialDialog open={tutorialOpen} onOpenChange={setTutorialOpen} />
        <Toaster position="top-center" richColors closeButton />
      </div>
    </TooltipProvider>
  )
}
