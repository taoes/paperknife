import { useEffect, useState } from 'react'
import { Grid2X2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

const LAYOUTS = [
  { cols: 2, rows: 1, label: '2 页（横排）' },
  { cols: 1, rows: 2, label: '2 页（竖排）' },
  { cols: 2, rows: 2, label: '4 页' },
  { cols: 3, rows: 2, label: '6 页' },
  { cols: 2, rows: 3, label: '6 页（竖）' },
  { cols: 3, rows: 3, label: '9 页' }
] as const

export function NUpDialog({
  open,
  onOpenChange,
  pageCount,
  onConfirm
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  pageCount: number
  onConfirm: (columns: number, rows: number) => void
}) {
  const [layout, setLayout] = useState(2)

  useEffect(() => {
    if (open) setLayout(2)
  }, [open])

  const selected = LAYOUTS[layout]

  const handleConfirm = () => {
    onConfirm(selected.cols, selected.rows)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-n-up-dialog>
        <div className="mb-3 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <Grid2X2 className="h-4 w-4 text-primary" />
          </span>
          <DialogTitle className="text-[15px] font-semibold">N-up 拼版</DialogTitle>
        </div>
        <DialogDescription className="text-[12px] leading-relaxed text-muted-foreground">
          把每 N 页缩小拼到一张纸上，输出为新 PDF。页面按原顺序从左到右、从上到下排列。
        </DialogDescription>

        <p className="mt-5 text-[11.5px] font-medium">每张纸的页数</p>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          {LAYOUTS.map((item, index) => (
            <button
              key={`${item.cols}x${item.rows}`}
              type="button"
              onClick={() => setLayout(index)}
              className={cn(
                'flex items-center justify-between rounded-lg border px-3 py-2 text-[11.5px] transition-colors',
                layout === index
                  ? 'border-primary/40 bg-primary/10 text-primary'
                  : 'border-black/10 text-muted-foreground hover:bg-black/[0.04]'
              )}
            >
              <span>{item.label}</span>
              <span className="font-mono text-[10px] opacity-70">{item.cols}×{item.rows}</span>
            </button>
          ))}
        </div>

        <p className="mt-4 text-[11.5px] text-muted-foreground">
          当前文档共 <span className="font-medium tabular-nums text-foreground">{pageCount}</span> 页，
          将输出 <span className="font-medium tabular-nums text-primary">
            {Math.ceil(pageCount / (selected.cols * selected.rows))}
          </span> 页。
        </p>

        <div className="mt-6 flex justify-end gap-2">
          <DialogClose asChild>
            <Button variant="ghost" size="sm">取消</Button>
          </DialogClose>
          <Button size="sm" onClick={handleConfirm} data-confirm-n-up>
            选择位置并拼版
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
