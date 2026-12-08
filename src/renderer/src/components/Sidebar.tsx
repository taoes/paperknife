import { useCallback, useEffect, useRef, useState } from 'react'
import * as pdfjs from 'pdfjs-dist'
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FileText,
  Plus,
  Copy,
  Trash2,
  LayoutGrid,
  List,
  ArrowRight,
  Save,
  X,
  Check,
  FolderOpen,
  ClipboardCopy,
  ClipboardPaste,
  RotateCw,
  RotateCcw,
  Crop,
  Bookmark
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { PageThumbnail } from '@/components/PageThumbnail'
import { useRightDragSort } from '@/hooks/useRightDragSort'
import { useDocumentStore } from '@/store/useDocumentStore'
import { collectBookmarks, type BookmarkNode } from '@/core/textExtract'

pdfjs.GlobalWorkerOptions.workerSrc = workerSrc

type NavMode = 'thumbnails' | 'pages' | 'bookmarks'
type PageActionKey = 'append' | 'insert' | 'duplicate' | 'remove'

const pageActions = [
  { key: 'append', label: '末尾新增页', icon: Plus, tone: 'normal' },
  { key: 'insert', label: '在当前页后插入', icon: FilePlus2, tone: 'normal' },
  { key: 'duplicate', label: '复制当前页', icon: Copy, tone: 'normal' },
  { key: 'remove', label: '删除当前页', icon: Trash2, tone: 'danger' }
] as const

/** 页面功能区快捷键：仅在缩略图 / 页码列表获得焦点时生效，避免干扰全局快捷键 */
const isTypingTarget = (target: EventTarget | null) => {
  const el = target as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}

export function Sidebar({
  selectedPage,
  onSelectPage,
  onCropPage
}: {
  selectedPage: number
  onSelectPage: (index: number) => void
  onCropPage: (index: number) => void
}) {
  const {
    documents,
    activeId,
    setActive,
    createDocument,
    requestClose,
    appendPage,
    insertPage,
    duplicatePageAt,
    pageClipboard,
    copyPageToClipboard,
    pastePageFromClipboard,
    removePageAt,
    reorderPages,
    saveDocument,
    saveDocumentAs,
    rotatePages,
    copyPageText
  } = useDocumentStore()
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [navMode, setNavMode] = useState<NavMode>('thumbnails')
  const [pageInput, setPageInput] = useState('')
  const [pdf, setPdf] = useState<pdfjs.PDFDocumentProxy | null>(null)
  const [bookmarks, setBookmarks] = useState<BookmarkNode[]>([])
  const [bookmarksLoading, setBookmarksLoading] = useState(false)
  const pageAreaRef = useRef<HTMLDivElement>(null)
  const activeDoc = documents.find((d) => d.id === activeId)

  // 右键拖动排序：仅对当前展开的文档生效；被拖动页若正选中，跟随到新位置
  const handleReorder = useCallback(
    (from: number, to: number) => {
      if (!activeDoc) return
      reorderPages(activeDoc.id, from, to)
      if (selectedPage === from) onSelectPage(to)
    },
    [activeDoc, onSelectPage, reorderPages, selectedPage]
  )
  const draft = useRightDragSort(handleReorder)

  const platform = window.paperknife.platform
  const revealLabel =
    platform === 'darwin'
      ? '在 Finder 中显示'
      : platform === 'win32'
        ? '在资源管理器中显示'
        : '在文件管理器中显示'
  const copyPathLabel = platform === 'win32' ? '复制完整路径' : '复制路径'

  // 仅在缩略图模式下加载当前文档，文档字节变化（编辑后）自动重载
  useEffect(() => {
    if (navMode !== 'thumbnails' || !activeDoc) {
      setPdf(null)
      return
    }
    let cancelled = false
    let task: pdfjs.PDFDocumentLoadingTask | null = null
    try {
      task = pdfjs.getDocument({ data: new Uint8Array(activeDoc.bytes) })
      task.promise
        .then((doc) => {
          if (!cancelled) setPdf(doc)
        })
        .catch(() => {
          if (!cancelled) setPdf(null)
        })
    } catch {
      setPdf(null)
    }
    return () => {
      cancelled = true
      task?.destroy()
    }
  }, [navMode, activeDoc?.id, activeDoc?.bytes])

  // 书签模式：读取当前文档大纲并解析页码；文档字节变化时自动重载
  useEffect(() => {
    if (navMode !== 'bookmarks' || !activeDoc) {
      setBookmarks([])
      return
    }
    let cancelled = false
    setBookmarksLoading(true)
    collectBookmarks(activeDoc.bytes)
      .then((nodes) => {
        if (!cancelled) setBookmarks(nodes)
      })
      .catch(() => {
        if (!cancelled) setBookmarks([])
      })
      .finally(() => {
        if (!cancelled) setBookmarksLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [navMode, activeDoc?.id, activeDoc?.bytes])

  // 切换文档时默认展开；用户手动折叠当前文档不会被强制展开
  useEffect(() => {
    if (!activeId) return
    setExpanded((prev) => (prev.has(activeId) ? prev : new Set(prev).add(activeId)))
  }, [activeId])

  const toggle = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handlePageAction = (key: PageActionKey | string, docId: string, index: number) => {
    if (key === 'append') appendPage(docId)
    else if (key === 'insert') insertPage(docId, index + 1)
    else if (key === 'duplicate') duplicatePageAt(docId, index)
    else if (key === 'remove') removePageAt(docId, index)
    else if (key === 'rotate-cw') rotatePages(docId, [index], 90)
    else if (key === 'rotate-ccw') rotatePages(docId, [index], -90)
    else if (key === 'crop') onCropPage(index)
  }

  /**
   * 页面功能区快捷键（焦点在缩略图 / 页码列表时生效）：
   *   Ctrl/Cmd+C 复制页到剪贴板 · Ctrl/Cmd+V 贴到选中页之后
   *   Delete/Backspace 删除 · Insert 后插空白页 · ↑/↓ 上下选页
   * 只处理未被主进程菜单注册为 accelerator 的组合：
   * 复制当前页（Ctrl/Cmd+D）、保存等仍由全局菜单统一处理，避免重复触发。
   */
  const handlePageAreaKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!activeDoc || isTypingTarget(event.target)) return
    const mod = event.metaKey || event.ctrlKey
    const key = event.key
    const lower = key.toLowerCase()
    const docId = activeDoc.id

    if (mod && lower === 'c') {
      event.preventDefault()
      event.stopPropagation()
      copyPageToClipboard(docId, selectedPage)
    } else if (mod && lower === 'v') {
      event.preventDefault()
      event.stopPropagation()
      if (pageClipboard) pastePageFromClipboard(docId, selectedPage + 1)
    } else if (key === 'Delete' || key === 'Backspace') {
      event.preventDefault()
      event.stopPropagation()
      if (activeDoc.pageCount > 1) removePageAt(docId, selectedPage)
    } else if (key === 'Insert') {
      event.preventDefault()
      event.stopPropagation()
      insertPage(docId, selectedPage + 1)
    } else if (key === 'ArrowUp') {
      event.preventDefault()
      onSelectPage(Math.max(0, selectedPage - 1))
    } else if (key === 'ArrowDown') {
      event.preventDefault()
      onSelectPage(Math.min(activeDoc.pageCount - 1, selectedPage + 1))
    }
  }

  const handleJump = (event: React.FormEvent) => {
    event.preventDefault()
    if (!activeDoc) return
    const page = Number(pageInput)
    if (!pageInput || !Number.isInteger(page) || page < 1 || page > activeDoc.pageCount) {
      toast.error(`页码需在 1–${activeDoc.pageCount} 之间`)
      return
    }
    onSelectPage(page - 1)
    setPageInput('')
  }

  /** 页面项右键菜单内容：针对指定页操作，而非笼统的"当前页" */
  const renderPageMenu = (docId: string, index: number, pageCount: number) => (
    <ContextMenuContent data-page-context-menu={index + 1}>
      <ContextMenuLabel>第 {index + 1} 页</ContextMenuLabel>
      <ContextMenuItem onSelect={() => onSelectPage(index)}>
        <Check className="h-3.5 w-3.5" />
        定位到此页
        <ContextMenuShortcut>单击</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem onSelect={() => handlePageAction('duplicate', docId, index)}>
        <Copy className="h-3.5 w-3.5" />
        复制到此页之后
        <ContextMenuShortcut>⌘D</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem onSelect={() => copyPageToClipboard(docId, index)}>
        <ClipboardCopy className="h-3.5 w-3.5" />
        复制到剪切板
        <ContextMenuShortcut>Ctrl+C</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem onSelect={() => copyPageText(docId, index)}>
        <ClipboardCopy className="h-3.5 w-3.5" />
        复制本页文字
      </ContextMenuItem>
      <ContextMenuItem
        disabled={!pageClipboard}
        onSelect={() => pastePageFromClipboard(docId, index + 1)}
      >
        <ClipboardPaste className="h-3.5 w-3.5" />
        贴到此页之后
        <ContextMenuShortcut>Ctrl+V</ContextMenuShortcut>
        {pageClipboard && (
          <ContextMenuShortcut className="max-w-[96px] truncate">
            {pageClipboard.sourceName} · 第 {pageClipboard.pageIndex + 1} 页
          </ContextMenuShortcut>
        )}
      </ContextMenuItem>
      <ContextMenuItem onSelect={() => handlePageAction('insert', docId, index)}>
        <FilePlus2 className="h-3.5 w-3.5" />
        在此页后插入空白页
      </ContextMenuItem>
      <ContextMenuItem onSelect={() => handlePageAction('append', docId, index)}>
        <Plus className="h-3.5 w-3.5" />
        在末尾新增空白页
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem onSelect={() => handlePageAction('rotate-cw', docId, index)}>
        <RotateCw className="h-3.5 w-3.5" />
        顺时针旋转 90°
      </ContextMenuItem>
      <ContextMenuItem onSelect={() => handlePageAction('rotate-ccw', docId, index)}>
        <RotateCcw className="h-3.5 w-3.5" />
        逆时针旋转 90°
      </ContextMenuItem>
      <ContextMenuItem onSelect={() => handlePageAction('crop', docId, index)}>
        <Crop className="h-3.5 w-3.5" />
        裁剪此页…
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem
        destructive
        disabled={pageCount <= 1}
        onSelect={() => handlePageAction('remove', docId, index)}
      >
        <Trash2 className="h-3.5 w-3.5" />
        删除此页
        {pageCount <= 1 && <ContextMenuShortcut>至少保留一页</ContextMenuShortcut>}
      </ContextMenuItem>
    </ContextMenuContent>
  )

  /** 递归渲染书签树 */
  const renderBookmarks = (nodes: BookmarkNode[], depth = 0): React.ReactNode =>
    nodes.map((node, index) => (
      <div key={`${depth}-${index}-${node.title}`}>
        <button
          type="button"
          disabled={node.pageIndex === null}
          onClick={() => {
            if (node.pageIndex !== null) onSelectPage(node.pageIndex)
          }}
          className={cn(
            'flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left text-[11.5px] leading-snug transition-colors',
            node.pageIndex === null
              ? 'cursor-default text-muted-foreground/60'
              : 'text-muted-foreground hover:bg-black/[0.05] hover:text-foreground'
          )}
          style={{ paddingLeft: 6 + depth * 12 }}
        >
          <Bookmark className="h-3 w-3 shrink-0 opacity-60" />
          <span className="min-w-0 flex-1 truncate">{node.title}</span>
          {node.pageIndex !== null && (
            <span className="shrink-0 text-[10px] tabular-nums opacity-60">{node.pageIndex + 1}</span>
          )}
        </button>
        {node.children.length > 0 && renderBookmarks(node.children, depth + 1)}
      </div>
    ))

  /** 文档项右键菜单内容 */
  const renderDocMenu = (docId: string, name: string, isActive: boolean, path?: string) => (
    <ContextMenuContent data-doc-context-menu>
      <ContextMenuLabel className="max-w-[180px] truncate">{name}</ContextMenuLabel>
      <ContextMenuItem onSelect={() => setActive(docId)} disabled={isActive}>
        <Check className="h-3.5 w-3.5" />
        设为当前文档
      </ContextMenuItem>
      <ContextMenuItem onSelect={() => saveDocument(docId)} disabled={!isActive}>
        <Save className="h-3.5 w-3.5" />
        保存
        <ContextMenuShortcut>⌘S</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem onSelect={() => saveDocumentAs(docId)}>
        <FolderOpen className="h-3.5 w-3.5" />
        另存为…
      </ContextMenuItem>
      <ContextMenuItem onSelect={createDocument}>
        <FilePlus2 className="h-3.5 w-3.5" />
        新建空文档
      </ContextMenuItem>
      <ContextMenuItem
        disabled={!pageClipboard}
        onSelect={() => pastePageFromClipboard(docId, (documents.find((d) => d.id === docId)?.pageCount ?? 0))}
      >
        <ClipboardPaste className="h-3.5 w-3.5" />
        从剪切板粘贴
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem
        disabled={!path}
        onSelect={() => {
          if (path) window.paperknife.showItemInFolder(path)
        }}
      >
        <FolderOpen className="h-3.5 w-3.5" />
        {revealLabel}
        {!path && <ContextMenuShortcut>未保存到本地</ContextMenuShortcut>}
      </ContextMenuItem>
      <ContextMenuItem
        disabled={!path}
        onSelect={() => {
          if (!path) return
          window.paperknife.copyPath(path)
          toast.success('路径已复制')
        }}
      >
        <ClipboardCopy className="h-3.5 w-3.5" />
        {copyPathLabel}
        {path && (
          <ContextMenuShortcut className="max-w-[110px] truncate">{path}</ContextMenuShortcut>
        )}
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem destructive onSelect={() => requestClose(docId)}>
        <X className="h-3.5 w-3.5" />
        关闭文档
      </ContextMenuItem>
    </ContextMenuContent>
  )

  return (
    <aside className="mac-sidebar flex w-[248px] shrink-0 flex-col border-r border-black/[0.1]">
      <div className="flex items-center justify-between px-3 pb-1.5 pt-3">
        <span className="px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">文档</span>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={createDocument}
              className="rounded p-1 text-muted-foreground transition-colors hover:bg-black/[0.06] hover:text-foreground"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">新建空文档</TooltipContent>
        </Tooltip>
      </div>

      {/* 导航模式切换：默认缩略图 */}
      <div className="mx-2 mb-1.5 flex items-center rounded-lg bg-black/[0.05] p-0.5" data-nav-mode={navMode}>
        {(
          [
            { key: 'thumbnails', label: '缩略图', icon: LayoutGrid },
            { key: 'pages', label: '页面', icon: List },
            { key: 'bookmarks', label: '书签', icon: Bookmark }
          ] as const
        ).map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setNavMode(key)}
            disabled={!activeDoc}
            className={cn(
              'flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium transition-all',
              navMode === key
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
              !activeDoc && 'opacity-50'
            )}
          >
            <Icon className="h-3 w-3" />
            {label}
          </button>
        ))}
      </div>

      <ScrollArea className="flex-1">
        <div className="space-y-0.5 px-2 pb-3">
          {documents.length === 0 && (
            <p className="px-2 py-6 text-center text-xs leading-relaxed text-muted-foreground">
              还没有文档
              <br />
              点击工具栏「打开」或「新建」
            </p>
          )}
          {documents.map((doc) => {
            const isActive = doc.id === activeId
            const isExpanded = expanded.has(doc.id)
            return (
              <div key={doc.id}>
                <ContextMenu>
                  <ContextMenuTrigger asChild>
                    <div
                      onClick={() => {
                        if (doc.id === activeId) {
                          toggle(doc.id)
                        } else {
                          setActive(doc.id)
                          setExpanded((prev) => new Set(prev).add(doc.id))
                        }
                      }}
                      data-doc-item={doc.name}
                      className={cn(
                        'flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-1.5 text-[12px] transition-colors',
                        isActive ? 'bg-primary/12 text-foreground font-medium' : 'hover:bg-black/[0.05]'
                      )}
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-3 w-3 shrink-0 opacity-60" />
                      ) : (
                        <ChevronRight className="h-3 w-3 shrink-0 opacity-60" />
                      )}
                      <FileText className="h-3.5 w-3.5 shrink-0 opacity-70" />
                      <span className="min-w-0 flex-1 truncate">{doc.name}</span>
                      <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">{doc.pageCount}</span>
                    </div>
                  </ContextMenuTrigger>
                  {renderDocMenu(doc.id, doc.name, isActive, doc.path)}
                </ContextMenu>

                {isExpanded && isActive && (
                  <div
                    ref={pageAreaRef}
                    tabIndex={0}
                    data-page-area
                    aria-label="页面列表，支持快捷键：Ctrl+C 复制、Ctrl+V 粘贴、Delete 删除、上下键选页"
                    onKeyDown={handlePageAreaKeyDown}
                    className="ml-4 border-l border-black/[0.08] pl-1.5 outline-none focus-visible:ring-1 focus-visible:ring-primary/40"
                  >
                    {navMode === 'thumbnails' ? (
                      pdf ? (
                        <div className="space-y-0.5 pb-1" data-thumbnails>
                          {Array.from({ length: doc.pageCount }, (_, index) => (
                            <ContextMenu
                              key={index}
                              open={draft.isMenuOpen(index)}
                              onOpenChange={(open) => draft.handleMenuOpenChange(index, open)}
                            >
                              <ContextMenuTrigger asChild>
                                <div
                                  data-thumb-item={index + 1}
                                  data-sort-index={index}
                                  onPointerDown={(event) => draft.onPointerDown(event, index)}
                                  onContextMenu={draft.interceptContextMenu}
                                  className={cn(
                                    'relative rounded-md',
                                    draft.dragging && draft.dragFrom === index && 'opacity-40',
                                    draft.dragging && draft.dropIndex === index && 'bg-primary/10'
                                  )}
                                >
                                  {draft.dragging && draft.dropIndex === index && draft.dragFrom !== index && (
                                    <span className="pointer-events-none absolute -top-1 left-0 right-0 z-10 h-0.5 rounded-full bg-primary" />
                                  )}
                                  <PageThumbnail
                                    pdf={pdf}
                                    pageNumber={index + 1}
                                    active={selectedPage === index}
                                    onClick={() => {
                                      pageAreaRef.current?.focus()
                                      onSelectPage(index)
                                    }}
                                  />
                                </div>
                              </ContextMenuTrigger>
                              {renderPageMenu(doc.id, index, doc.pageCount)}
                            </ContextMenu>
                          ))}
                        </div>
                      ) : (
                        <div className="py-6 text-center text-[11px] text-muted-foreground">正在加载缩略图…</div>
                      )
                    ) : navMode === 'bookmarks' ? (
                      <div className="pb-1" data-bookmark-list>
                        {bookmarksLoading ? (
                          <div className="py-6 text-center text-[11px] text-muted-foreground">正在读取书签…</div>
                        ) : bookmarks.length === 0 ? (
                          <div className="py-6 text-center text-[11px] leading-relaxed text-muted-foreground">
                            该文档没有书签
                            <br />
                            <span className="opacity-70">（PDF 内置大纲）</span>
                          </div>
                        ) : (
                          renderBookmarks(bookmarks)
                        )}
                      </div>
                    ) : (
                      <div className="pb-1" data-page-list>
                        {Array.from({ length: doc.pageCount }, (_, index) => (
                          <ContextMenu
                            key={index}
                            open={draft.isMenuOpen(index)}
                            onOpenChange={(open) => draft.handleMenuOpenChange(index, open)}
                          >
                            <ContextMenuTrigger asChild>
                              <div
                                onClick={() => {
                                  pageAreaRef.current?.focus()
                                  onSelectPage(index)
                                }}
                                data-page-item={index + 1}
                                data-sort-index={index}
                                onPointerDown={(event) => draft.onPointerDown(event, index)}
                                onContextMenu={draft.interceptContextMenu}
                                className={cn(
                                  'relative flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 text-[11.5px] transition-all',
                                  selectedPage === index
                                    ? 'bg-primary/[0.10] font-medium text-foreground ring-1 ring-inset ring-primary/30'
                                    : 'text-muted-foreground hover:bg-black/[0.05]',
                                  draft.dragging && draft.dragFrom === index && 'opacity-40',
                                  draft.dragging && draft.dropIndex === index && 'bg-primary/10'
                                )}
                              >
                                {selectedPage === index && !draft.dragging && (
                                  <span className="pointer-events-none absolute -left-px top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-primary" />
                                )}
                                {draft.dragging && draft.dropIndex === index && draft.dragFrom !== index && (
                                  <span className="pointer-events-none absolute -top-px left-0 right-0 z-10 h-0.5 rounded-full bg-primary" />
                                )}
                                <span
                                  className={cn(
                                    'flex h-[17px] min-w-[19px] shrink-0 items-center justify-center rounded px-0.5 text-[10.5px] tabular-nums',
                                    selectedPage === index
                                      ? 'bg-primary font-semibold text-primary-foreground'
                                      : 'opacity-60'
                                  )}
                                >
                                  {index + 1}
                                </span>
                                <span className="truncate">第 {index + 1} 页</span>
                              </div>
                            </ContextMenuTrigger>
                            {renderPageMenu(doc.id, index, doc.pageCount)}
                          </ContextMenu>
                        ))}
                      </div>
                    )}
                    <div className="mt-1 flex items-center gap-0.5 pb-1">
                      {pageActions.map(({ key, label, icon: Icon, tone }) => (
                        <Tooltip key={key}>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              onClick={() => handlePageAction(key, doc.id, selectedPage)}
                              className={cn(
                                'rounded p-1 text-muted-foreground hover:bg-black/[0.06] hover:text-foreground',
                                tone === 'danger' && 'hover:bg-destructive/10 hover:text-destructive'
                              )}
                            >
                              <Icon className="h-3.5 w-3.5" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent side="right">{label}</TooltipContent>
                        </Tooltip>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </ScrollArea>

      {/* 底部页码跳转 */}
      <form
        onSubmit={handleJump}
        className="flex shrink-0 items-center gap-1.5 border-t border-black/[0.08] px-2.5 py-2"
        data-jump-bar
      >
        <span className="shrink-0 text-[10.5px] text-muted-foreground">跳转</span>
        <Input
          value={pageInput}
          onChange={(event) => setPageInput(event.target.value.replace(/[^\d]/g, ''))}
          placeholder={String(Math.min(selectedPage + 1, activeDoc?.pageCount ?? 1))}
          inputMode="numeric"
          aria-label="跳转页码"
          disabled={!activeDoc}
          className="h-6 w-12 text-center"
        />
        <span className="shrink-0 text-[10.5px] tabular-nums text-muted-foreground">
          / {activeDoc?.pageCount ?? 0}
        </span>
        <button
          type="submit"
          aria-label="跳转到指定页"
          title="跳转到指定页"
          disabled={!activeDoc}
          className="ml-auto rounded p-1 text-muted-foreground transition-colors hover:bg-black/[0.06] hover:text-foreground disabled:opacity-40"
        >
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </form>
    </aside>
  )
}
