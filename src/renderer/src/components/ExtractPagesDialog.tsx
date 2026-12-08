import { useEffect, useMemo, useState } from 'react'
import { FileOutput } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { formatPageIndices, parsePageSpec } from '@/core/editor'
import { cn } from '@/lib/utils'

/** 自定义选取页面生成新 PDF：页码语法与打印对话框一致，支持 1-3,5,8-10 */
export function ExtractPagesDialog({
  open,
  onOpenChange,
  pageCount,
  onConfirm
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  pageCount: number
  onConfirm: (indices: number[]) => void
}) {
  const [spec, setSpec] = useState('')

  useEffect(() => {
    if (open) setSpec('')
  }, [open])

  const result = useMemo(
    () => parsePageSpec(spec, pageCount),
    [spec, pageCount]
  )

  const handleConfirm = () => {
    if (result.indices.length === 0) return
    onConfirm(result.indices)
    onOpenChange(false)
  }

  const presets = [
    { label: '全部', value: 'all' },
    {
      label: '奇数页',
      value: Array.from({ length: pageCount }, (_, i) => i + 1)
        .filter((p) => p % 2 === 1)
        .join(',')
    },
    {
      label: '偶数页',
      value: Array.from({ length: pageCount }, (_, i) => i + 1)
        .filter((p) => p % 2 === 0)
        .join(',')
    }
  ]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-extract-pages-dialog className="w-[min(92vw,480px)]">
        <div className="mb-3 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <FileOutput className="h-4 w-4 text-primary" />
          </span>
          <DialogTitle className="text-[15px] font-semibold">自定义选取页面生成新 PDF</DialogTitle>
        </div>
        <DialogDescription className="text-[12px] leading-relaxed text-muted-foreground">
          按打印对话框的写法输入页码，用逗号分隔。选中的页会按原顺序导出成一个新 PDF 文件。
        </DialogDescription>

        <div className="mt-5">
          <label htmlFor="page-spec" className="text-[11.5px] font-medium">页码范围</label>
          <Input
            id="page-spec"
            value={spec}
            onChange={(e) => setSpec(e.target.value)}
            placeholder={`例如 1-3,5,8-${pageCount}`}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleConfirm()
            }}
            className="mt-1.5 font-mono text-[12px]"
          />
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
            支持 <span className="font-mono">1-3</span> 连续范围、<span className="font-mono">5</span> 单页、
            <span className="font-mono">8-</span> 到末尾、<span className="font-mono">-3</span> 从首页、<span className="font-mono">all</span> 全部。
          </p>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {presets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => setSpec(preset.value)}
              className={cn(
                'rounded-md border border-black/10 bg-black/[0.03] px-2 py-1 text-[11px] transition-colors hover:bg-black/[0.06]',
                spec === preset.value && 'border-primary/40 bg-primary/10 text-primary'
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div
          className={cn(
            'mt-4 rounded-lg border px-3 py-2.5 text-[11.5px] leading-relaxed',
            result.indices.length > 0
              ? 'border-primary/20 bg-primary/[0.06]'
              : 'border-black/[0.08] bg-black/[0.02] text-muted-foreground'
          )}
        >
          {result.indices.length > 0 ? (
            <>
              将导出 <span className="font-semibold tabular-nums text-primary">{result.indices.length}</span> / {pageCount} 页：
              <span className="mt-1 block break-all font-mono text-[11px]">
                {formatPageIndices(result.indices)}
              </span>
            </>
          ) : (
            '输入页码后这里会显示实际导出的页'
          )}
          {result.invalid.length > 0 && (
            <p className="mt-1 text-[11px] text-destructive">
              无法识别：{result.invalid.join('、')}
            </p>
          )}
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <DialogClose asChild>
            <Button variant="ghost" size="sm">取消</Button>
          </DialogClose>
          <Button
            size="sm"
            onClick={handleConfirm}
            disabled={result.indices.length === 0}
            data-confirm-extract
          >
            选择位置并生成
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
