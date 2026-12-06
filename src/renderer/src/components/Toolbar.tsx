import { FolderOpen, FilePlus2, Save, Printer, Scissors, Download, Plus, Copy, Trash2, BookOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useDocumentStore } from '@/store/useDocumentStore'
import { cn } from '@/lib/utils'

function ToolButton({
  label,
  onClick,
  children,
  disabled,
  variant = 'ghost'
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
  disabled?: boolean
  variant?: 'ghost' | 'default'
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant={variant} size="icon" onClick={onClick} disabled={disabled} aria-label={label}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

export function Toolbar({ splitMode, onToggleSplit }: { splitMode: boolean; onToggleSplit: (mode: 'read' | 'split') => void }) {
  const { documents, activeId, openFiles, createDocument, saveDocument, printDocument, appendPage, duplicatePageAt, removePageAt } =
    useDocumentStore()
  const active = documents.find((d) => d.id === activeId)

  const handleOpen = async () => {
    const files = await window.paperknife.openPdfs()
    await openFiles(files)
  }

  const handleSave = async () => {
    if (active) await saveDocument(active.id)
  }

  const handlePrint = async () => {
    if (active) await printDocument(active.id)
  }

  const handleAppend = async () => {
    if (active) await appendPage(active.id)
  }

  const handleDuplicate = async () => {
    if (active && active.pageCount > 0) await duplicatePageAt(active.id, active.pageCount - 1)
  }

  const handleDelete = async () => {
    if (active && active.pageCount > 0) await removePageAt(active.id, active.pageCount - 1)
  }

  return (
    <div className="flex h-12 shrink-0 items-center gap-1 border-b border-black/[0.08] bg-card/70 px-3 backdrop-blur-xl">
      <ToolButton label="打开 PDF" onClick={handleOpen}>
        <FolderOpen className="h-[17px] w-[17px]" />
      </ToolButton>
      <ToolButton label="新建空文档" onClick={createDocument}>
        <FilePlus2 className="h-[17px] w-[17px]" />
      </ToolButton>
      <ToolButton label="保存" onClick={handleSave} disabled={!active}>
        <Save className="h-[17px] w-[17px]" />
      </ToolButton>
      <ToolButton label="打印" onClick={handlePrint} disabled={!active}>
        <Printer className="h-[17px] w-[17px]" />
      </ToolButton>
      <Separator orientation="vertical" className="mx-1.5 h-5" />
      <ToolButton label="新增空白页" onClick={handleAppend} disabled={!active}>
        <Plus className="h-[17px] w-[17px]" />
      </ToolButton>
      <ToolButton label="复制末页" onClick={handleDuplicate} disabled={!active}>
        <Copy className="h-[17px] w-[17px]" />
      </ToolButton>
      <ToolButton label="删除末页" onClick={handleDelete} disabled={!active || (active?.pageCount ?? 0) <= 1}>
        <Trash2 className="h-[17px] w-[17px]" />
      </ToolButton>
      <Separator orientation="vertical" className="mx-1.5 h-5" />
      <div className="flex items-center rounded-lg bg-black/[0.05] p-0.5">
        <button
          type="button"
          onClick={() => onToggleSplit('read')}
          disabled={!active}
          className={cn(
            'flex items-center gap-1 rounded-md px-2.5 py-1 text-[12px] font-medium transition-all',
            !splitMode ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          <BookOpen className="h-3.5 w-3.5" />
          阅读
        </button>
        <button
          type="button"
          onClick={() => onToggleSplit('split')}
          disabled={!active}
          className={cn(
            'flex items-center gap-1 rounded-md px-2.5 py-1 text-[12px] font-medium transition-all',
            splitMode ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          <Scissors className="h-3.5 w-3.5" />
          切分
        </button>
      </div>
      <div className="ml-auto flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Download className="h-3.5 w-3.5" />
        水平切分 PDF
      </div>
    </div>
  )
}
