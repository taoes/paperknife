import { useEffect, useState } from 'react'
import { Crop } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { CropMargins } from '@/core/editor'
import { cn } from '@/lib/utils'

const FIELDS: Array<{ key: keyof CropMargins; label: string }> = [
  { key: 'top', label: '上' },
  { key: 'bottom', label: '下' },
  { key: 'left', label: '左' },
  { key: 'right', label: '右' }
]

export function CropDialog({
  open,
  onOpenChange,
  currentPage,
  onConfirm
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentPage: number
  onConfirm: (margins: CropMargins, scope: 'current' | 'all') => void
}) {
  const [values, setValues] = useState<CropMargins>({ top: 0, bottom: 0, left: 0, right: 0 })
  const [scope, setScope] = useState<'current' | 'all'>('current')

  useEffect(() => {
    if (open) {
      setValues({ top: 0, bottom: 0, left: 0, right: 0 })
      setScope('current')
    }
  }, [open])

  const hasValue = Object.values(values).some((value) => value > 0)

  const handleConfirm = () => {
    if (!hasValue) return
    onConfirm(values, scope)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-crop-dialog>
        <div className="mb-3 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <Crop className="h-4 w-4 text-primary" />
          </span>
          <DialogTitle className="text-[15px] font-semibold">裁剪页面</DialogTitle>
        </div>
        <DialogDescription className="text-[12px] leading-relaxed text-muted-foreground">
          从页面四边裁掉指定宽度（单位 pt，1pt ≈ 1/72 英寸）。裁剪只缩小可见范围，底层内容仍完整保留。
        </DialogDescription>

        <div className="mt-5 space-y-2">
          {FIELDS.map(({ key, label }) => (
            <div key={key} className="flex items-center justify-between rounded-lg bg-black/[0.03] px-3 py-2">
              <label htmlFor={`crop-${key}`} className="text-[12px] font-medium">
                {label}边距
              </label>
              <div className="flex items-center gap-1.5">
                <Input
                  id={`crop-${key}`}
                  type="number"
                  min={0}
                  max={2000}
                  step={1}
                  value={values[key]}
                  onChange={(e) => setValues((prev) => ({ ...prev, [key]: Math.max(0, Number(e.target.value) || 0) }))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleConfirm()
                  }}
                  className="w-20 text-right"
                />
                <span className="w-5 text-[11px] text-muted-foreground">pt</span>
              </div>
            </div>
          ))}
        </div>

        <p className="mt-3 text-[11.5px] text-muted-foreground">应用范围</p>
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
          <Button size="sm" onClick={handleConfirm} disabled={!hasValue} data-confirm-crop>
            裁剪
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
