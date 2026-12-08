import { toast } from 'sonner'
import { Plus, RotateCcw, Replace, Download, Scissors, MoveHorizontal, MoveVertical } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { SplitCanvas } from '@/components/SplitCanvas'
import { computeRanges, type SplitDirection } from '@/core/splitter'
import { useDocumentStore } from '@/store/useDocumentStore'
import { useSplitStore } from '@/store/useSplitStore'
import { useUiStore } from '@/store/useUiStore'
import { useSaveDialogStore } from '@/store/useSaveDialogStore'
import { cn } from '@/lib/utils'

export function SplitWorkspace({
  docId,
  pageIndex,
  pageCount,
  onSelectPage
}: {
  docId: string
  pageIndex: number
  pageCount: number
  onSelectPage: (index: number) => void
}) {
  const { documents, exportSplit, replacePageWithSplit } = useDocumentStore()
  const { direction, setDirection, ratios, setRatios, addLine, clearLines } = useSplitStore()
  const doc = documents.find((d) => d.id === docId)

  if (!doc) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
        请先打开或新建一个文档
      </div>
    )
  }

  const vertical = direction === 'vertical'
  const segmentCount = computeRanges(ratios).length

  const handleAddLine = () => addLine()

  /** 切换方向：状态层会清空另一方向的线，保证两种方向互斥 */
  const handleDirection = (next: SplitDirection) => {
    if (next === direction) return
    setDirection(next)
    toast.message(next === 'vertical' ? '已切换到垂直切分（竖线左右切）' : '已切换到水平切分（横线上下切）')
  }

  const handleExport = async () => {
    if (ratios.length === 0) {
      toast.error('请先添加至少一条分割线')
      return
    }
    await useUiStore.getState().runBusy('正在导出 PDF…', async () => {
      const bytes = await exportSplit(doc.id, pageIndex, ratios, direction)
      if (!bytes) return
      const path = await window.paperknife.savePdfPath(doc.name.replace(/\.pdf$/i, '') + '-切分.pdf')
      if (!path) return
      try {
        await window.paperknife.writeFile(path, bytes)
        useSaveDialogStore.getState().show({
          title: `已导出 ${segmentCount} 页`,
          paths: [path],
          kind: 'file'
        })
      } catch {
        toast.error('导出保存失败')
      }
    })
  }

  const handleReplace = async () => {
    if (ratios.length === 0) {
      toast.error('请先添加至少一条分割线')
      return
    }
    await replacePageWithSplit(doc.id, pageIndex, ratios, direction)
    clearLines()
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-black/[0.08] bg-card/60 px-4 backdrop-blur-xl">
        <Scissors className="h-4 w-4 text-primary" />
        <span className="text-[13px] font-medium">{vertical ? '垂直切分' : '水平切分'}</span>
        <span className="text-[11px] text-muted-foreground">
          第 {pageIndex + 1} / {pageCount} 页
        </span>
        <div className="ml-auto flex items-center gap-2">
          {/* 水平/垂直互斥切换 */}
          <div className="flex items-center rounded-md border border-black/[0.08] bg-background/60 p-0.5">
            <button
              type="button"
              onClick={() => handleDirection('horizontal')}
              className={cn(
                'flex items-center gap-1 rounded px-2 py-0.5 text-[11px] transition-colors',
                !vertical ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
              )}
              title="横线上下切"
            >
              <MoveHorizontal className="h-3.5 w-3.5" />
              水平
            </button>
            <button
              type="button"
              onClick={() => handleDirection('vertical')}
              className={cn(
                'flex items-center gap-1 rounded px-2 py-0.5 text-[11px] transition-colors',
                vertical ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
              )}
              title="竖线左右切"
            >
              <MoveVertical className="h-3.5 w-3.5" />
              垂直
            </button>
          </div>
          <Separator orientation="vertical" className="h-4" />
          <span className="text-[10px] text-muted-foreground/70">
            双指{vertical ? '左右' : '上下'}滑动翻页
          </span>
          <Separator orientation="vertical" className="h-4" />
          <span className="text-[11px] tabular-nums text-muted-foreground">
            {ratios.length} 条分割线 · 将切成 {segmentCount} 页
          </span>
          <Separator orientation="vertical" className="h-4" />
          <Button variant="ghost" size="sm" onClick={handleAddLine} className="gap-1">
            <Plus className="h-3.5 w-3.5" />
            加一条
          </Button>
          <Button variant="ghost" size="sm" onClick={clearLines} disabled={ratios.length === 0} className="gap-1">
            <RotateCcw className="h-3.5 w-3.5" />
            重置
          </Button>
        </div>
      </div>

      <SplitCanvas
        bytes={doc.bytes}
        pageIndex={pageIndex}
        ratios={ratios}
        onChange={setRatios}
        splitMode
        direction={direction}
        canNext={pageIndex < pageCount - 1}
        canPrev={pageIndex > 0}
        onNextPage={() => onSelectPage(pageIndex + 1)}
        onPrevPage={() => onSelectPage(pageIndex - 1)}
      />

      <div className="flex h-14 shrink-0 items-center gap-2 border-t border-black/[0.08] bg-card/70 px-4 backdrop-blur-xl">
        <span className="text-[11px] text-muted-foreground">
          在页面上点击添加{vertical ? '竖' : '横'}分割线，拖动调整，双击删除
        </span>
        <div className="ml-auto flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleReplace} disabled={ratios.length === 0} className="gap-1.5">
            <Replace className="h-3.5 w-3.5" />
            切分并替换当前页
          </Button>
          <Button size="sm" onClick={handleExport} disabled={ratios.length === 0} className="gap-1.5">
            <Download className="h-3.5 w-3.5" />
            导出为新 PDF
          </Button>
        </div>
      </div>
    </div>
  )
}
