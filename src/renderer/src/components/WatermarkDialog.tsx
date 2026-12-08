import { useEffect, useState } from 'react'
import { Droplet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { WatermarkOptions } from '@/core/editor'
import { cn } from '@/lib/utils'

const COLORS = [
  { value: '#808080', label: '灰' },
  { value: '#333333', label: '黑' },
  { value: '#C0392B', label: '红' },
  { value: '#2E7CF6', label: '蓝' },
  { value: '#B8860B', label: '金' }
] as const

export function WatermarkDialog({
  open,
  onOpenChange,
  currentPage,
  onConfirm
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentPage: number
  onConfirm: (options: WatermarkOptions, scope: 'current' | 'all') => void
}) {
  const [text, setText] = useState('内部资料')
  const [fontSize, setFontSize] = useState(60)
  const [opacity, setOpacity] = useState(0.15)
  const [angle, setAngle] = useState(-30)
  const [color, setColor] = useState<string>('#808080')
  const [tile, setTile] = useState(false)
  const [scope, setScope] = useState<'current' | 'all'>('current')

  useEffect(() => {
    if (open) {
      setText('内部资料')
      setFontSize(60)
      setOpacity(0.15)
      setAngle(-30)
      setColor('#808080')
      setTile(false)
      setScope('current')
    }
  }, [open])

  const handleConfirm = () => {
    if (!text.trim()) return
    onConfirm(
      {
        text: text.trim(),
        fontSize: Math.max(8, Math.min(300, Number(fontSize) || 60)),
        opacity,
        angle: Number(angle) || 0,
        color,
        tile
      },
      scope
    )
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-watermark-dialog className="w-[min(92vw,460px)]">
        <div className="mb-3 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <Droplet className="h-4 w-4 text-primary" />
          </span>
          <DialogTitle className="text-[15px] font-semibold">添加文字水印</DialogTitle>
        </div>
        <DialogDescription className="text-[12px] leading-relaxed text-muted-foreground">
          水印以半透明文字叠加在页面上，支持中文。水印会写入 PDF 本身，保存后依然可见。
        </DialogDescription>

        <div className="mt-5 space-y-2.5">
          <div>
            <label htmlFor="watermark-text" className="text-[11.5px] font-medium">水印文字</label>
            <Input
              id="watermark-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="例如：内部资料（支持换行）"
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleConfirm()
              }}
              className="mt-1"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-center justify-between rounded-lg bg-black/[0.03] px-3 py-2">
              <label htmlFor="watermark-size" className="text-[11.5px] font-medium">字号</label>
              <Input
                id="watermark-size"
                type="number"
                min={8}
                max={300}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value) || 0)}
                className="w-16 text-right"
              />
            </div>
            <div className="flex items-center justify-between rounded-lg bg-black/[0.03] px-3 py-2">
              <label htmlFor="watermark-angle" className="text-[11.5px] font-medium">角度</label>
              <div className="flex items-center gap-1">
                <Input
                  id="watermark-angle"
                  type="number"
                  min={-180}
                  max={180}
                  value={angle}
                  onChange={(e) => setAngle(Number(e.target.value) || 0)}
                  className="w-14 text-right"
                />
                <span className="text-[11px] text-muted-foreground">°</span>
              </div>
            </div>
          </div>

          <div className="rounded-lg bg-black/[0.03] px-3 py-2.5">
            <div className="flex items-center justify-between">
              <label htmlFor="watermark-opacity" className="text-[11.5px] font-medium">透明度</label>
              <span className="text-[11px] tabular-nums text-muted-foreground">{Math.round(opacity * 100)}%</span>
            </div>
            <input
              id="watermark-opacity"
              type="range"
              min={2}
              max={100}
              value={Math.round(opacity * 100)}
              onChange={(e) => setOpacity(Number(e.target.value) / 100)}
              className="mt-2 w-full accent-primary"
            />
          </div>

          <div className="flex items-center justify-between rounded-lg bg-black/[0.03] px-3 py-2.5">
            <span className="text-[11.5px] font-medium">颜色</span>
            <div className="flex items-center gap-1.5">
              {COLORS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  title={item.label}
                  aria-label={`水印颜色：${item.label}`}
                  onClick={() => setColor(item.value)}
                  className={cn(
                    'h-5 w-5 rounded-full border-2 transition-transform',
                    color === item.value ? 'scale-110 border-primary' : 'border-transparent'
                  )}
                  style={{ backgroundColor: item.value }}
                />
              ))}
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-lg bg-black/[0.03] px-3 py-2.5 text-[11.5px] font-medium">
            <input
              type="checkbox"
              checked={tile}
              onChange={(e) => setTile(e.target.checked)}
              className="h-3.5 w-3.5 accent-primary"
            />
            平铺整页（不勾选则在页面中央放一枚）
          </label>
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
          <Button size="sm" onClick={handleConfirm} disabled={!text.trim()} data-confirm-watermark>
            添加水印
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
