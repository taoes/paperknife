import { useEffect, useState } from 'react'
import { FileStack } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

export function SplitByPagesDialog({
  open,
  onOpenChange,
  pageCount,
  onConfirm
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  pageCount: number
  onConfirm: (groupSize: number) => void
}) {
  const [value, setValue] = useState('2')

  useEffect(() => {
    if (open) setValue('2')
  }, [open])

  const groupSize = Math.max(1, Math.floor(Number(value) || 0))
  const parts = Math.ceil(pageCount / groupSize)

  const handleConfirm = () => {
    if (!Number.isFinite(Number(value)) || groupSize < 1) return
    onConfirm(groupSize)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-split-by-pages-dialog>
        <div className="mb-3 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <FileStack className="h-4 w-4 text-primary" />
          </span>
          <DialogTitle className="text-[15px] font-semibold">按页码分割整个文档</DialogTitle>
        </div>
        <DialogDescription className="text-[12px] leading-relaxed text-muted-foreground">
          设置每个 PDF 包含的页数，整份文档会按顺序拆成多个文件，保存到你选择的文件夹。
        </DialogDescription>

        <div className="mt-5 flex items-center justify-between rounded-lg bg-black/[0.03] px-3 py-2.5">
          <label htmlFor="split-group-size" className="text-[12px] font-medium">
            每份页数
          </label>
          <Input
            id="split-group-size"
            data-group-size-input
            type="number"
            min={1}
            max={Math.max(1, pageCount)}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleConfirm()
            }}
            className="w-20 text-right"
          />
        </div>

        <p className="mt-3 text-[11.5px] text-muted-foreground">
          当前文档共 <span className="font-medium tabular-nums text-foreground">{pageCount}</span> 页，
          将拆成 <span className="font-medium tabular-nums text-primary">{parts}</span> 个 PDF
          {parts > 1 && groupSize > 1 && pageCount % groupSize !== 0
            ? `（最后一份 ${pageCount % groupSize} 页）`
            : ''}
        </p>

        <div className="mt-6 flex justify-end gap-2">
          <DialogClose asChild>
            <Button variant="ghost" size="sm">取消</Button>
          </DialogClose>
          <Button size="sm" onClick={handleConfirm} data-confirm-split>
            选择文件夹并分割
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
