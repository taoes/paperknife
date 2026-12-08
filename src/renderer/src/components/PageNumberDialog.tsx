import { useEffect, useState } from 'react'
import { Hash } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { PageNumberOptions, PageNumberPosition } from '@/core/documentTools'
import { cn } from '@/lib/utils'

const POSITIONS: Array<{ key: PageNumberPosition; label: string }> = [
  { key: 'top-left', label: '左上' },
  { key: 'top-center', label: '中上' },
  { key: 'top-right', label: '右上' },
  { key: 'bottom-left', label: '左下' },
  { key: 'bottom-center', label: '中下' },
  { key: 'bottom-right', label: '右下' }
]

export function PageNumberDialog({
  open,
  onOpenChange,
  currentPage,
  onConfirm
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentPage: number
  onConfirm: (options: PageNumberOptions, scope: 'current' | 'all') => void
}) {
  const [start, setStart] = useState(1)
  const [prefix, setPrefix] = useState('')
  const [suffix, setSuffix] = useState('')
  const [position, setPosition] = useState<PageNumberPosition>('bottom-center')
  const [fontSize, setFontSize] = useState(12)
  const [margin, setMargin] = useState(28)
  const [scope, setScope] = useState<'current' | 'all'>('all')

  useEffect(() => {
    if (open) {
      setStart(1)
      setPrefix('')
      setSuffix('')
      setPosition('bottom-center')
      setFontSize(12)
      setMargin(28)
      setScope('all')
    }
  }, [open])

  const handleConfirm = () => {
    onConfirm(
      {
        start: Number.isFinite(Number(start)) ? Number(start) : 1,
        prefix,
        suffix,
        position,
        fontSize: Math.max(6, Math.min(120, Number(fontSize) || 12)),
        margin: Math.max(0, Math.min(200, Number(margin) || 0)),
        color: '#333333'
      },
      scope
    )
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-page-number-dialog className="w-[min(92vw,440px)]">
        <div className="mb-3 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <Hash className="h-4 w-4 text-primary" />
          </span>
          <DialogTitle className="text-[15px] font-semibold">添加页码</DialogTitle>
        </div>
        <DialogDescription className="text-[12px] leading-relaxed text-muted-foreground">
          在页面六角位置叠加连续页码，支持前后缀（如 “- 1 -”）。旋转过的页面会自动按视觉方向摆放。
        </DialogDescription>

        <div className="mt-5 grid grid-cols-3 gap-2">
          <div className="col-span-1">
            <label htmlFor="pn-start" className="text-[11.5px] font-medium">起始页码</label>
            <Input
              id="pn-start"
              type="number"
              value={start}
              onChange={(e) => setStart(Number(e.target.value))}
              className="mt-1"
            />
          </div>
          <div className="col-span-1">
            <label htmlFor="pn-prefix" className="text-[11.5px] font-medium">前缀</label>
            <Input
              id="pn-prefix"
              value={prefix}
              onChange={(e) => setPrefix(e.target.value)}
              placeholder="如 - "
              className="mt-1"
            />
          </div>
          <div className="col-span-1">
            <label htmlFor="pn-suffix" className="text-[11.5px] font-medium">后缀</label>
            <Input
              id="pn-suffix"
              value={suffix}
              onChange={(e) => setSuffix(e.target.value)}
              placeholder="如 页"
              className="mt-1"
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="flex items-center justify-between rounded-lg bg-black/[0.03] px-3 py-2">
            <label htmlFor="pn-size" className="text-[11.5px] font-medium">字号</label>
            <Input
              id="pn-size"
              type="number"
              min={6}
              max={120}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value) || 0)}
              className="w-16 text-right"
            />
          </div>
          <div className="flex items-center justify-between rounded-lg bg-black/[0.03] px-3 py-2">
            <label htmlFor="pn-margin" className="text-[11.5px] font-medium">页边距</label>
            <div className="flex items-center gap-1">
              <Input
                id="pn-margin"
                type="number"
                min={0}
                max={200}
                value={margin}
                onChange={(e) => setMargin(Number(e.target.value) || 0)}
                className="w-14 text-right"
              />
              <span className="text-[11px] text-muted-foreground">pt</span>
            </div>
          </div>
        </div>

        <p className="mt-4 text-[11.5px] font-medium">位置</p>
        <div className="mt-1.5 grid grid-cols-6 gap-1">
          {POSITIONS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setPosition(item.key)}
              className={cn(
                'rounded-md border px-1 py-1.5 text-[11px] transition-colors',
                position === item.key
                  ? 'border-primary/40 bg-primary/10 text-primary'
                  : 'border-black/10 text-muted-foreground hover:bg-black/[0.04]'
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <p className="mt-4 text-[11.5px] font-medium">应用范围</p>
        <div className="mt-1.5 flex items-center rounded-lg bg-black/[0.05] p-0.5">
          {(
            [
              { key: 'current', label: `仅当前页（第 ${currentPage + 1} 页）` },
              { key: 'all', label: '全部页面' }
            ] as const
          ).map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => setScope(option.key)}
              className={cn(
                'flex-1 rounded-md px-2 py-1.5 text-[11.5px] font-medium transition-all',
                scope === option.key
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <DialogClose asChild>
            <Button variant="ghost" size="sm">取消</Button>
          </DialogClose>
          <Button size="sm" onClick={handleConfirm} data-confirm-page-number>
            添加页码
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
