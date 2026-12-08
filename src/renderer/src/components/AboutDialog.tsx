import { useEffect, useState } from 'react'
import { ExternalLink, Github } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

const REPO_URL = 'https://github.com/taoes/paperknife'

/** 应用内「关于」窗口：展示图标、版本与项目主页，链接用系统浏览器打开 */
export function AboutDialog({
  open,
  onOpenChange
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [icon, setIcon] = useState<string | null>(null)
  const version = window.paperknife.appVersion

  useEffect(() => {
    if (!open) return
    let cancelled = false
    window.paperknife.getAppIcon().then((data) => {
      if (!cancelled) setIcon(data)
    })
    return () => {
      cancelled = true
    }
  }, [open])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-about-dialog className="w-[min(92vw,400px)] p-7 text-center">
        <div className="flex flex-col items-center gap-3">
          {icon ? (
            <img src={icon} alt="Paperknife 图标" className="h-20 w-20 rounded-[22%] shadow-lg" />
          ) : (
            <div className="h-20 w-20 rounded-[22%] bg-primary/10" />
          )}
          <div>
            <DialogTitle className="text-xl font-semibold tracking-tight">Paperknife</DialogTitle>
            <DialogDescription className="mt-1 text-[12px] text-muted-foreground">
              轻量级 PDF 阅读与水平切分工具
            </DialogDescription>
          </div>
          <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
            版本 {version}
          </span>
        </div>

        <p className="mt-5 text-[12px] leading-relaxed text-muted-foreground">
          像常规阅读器一样连续阅读，用水平分割线可视化切分页面，
          也支持整份文档按页码批量拆分。基于 Electron + React 构建。
        </p>

        <div className="mt-6 flex flex-col gap-2">
          <Button
            onClick={() => window.paperknife.openExternal(REPO_URL)}
            className="w-full justify-center gap-2"
          >
            <Github className="h-4 w-4" />
            项目主页（GitHub）
            <ExternalLink className="h-3.5 w-3.5 opacity-70" />
          </Button>
          <p className="break-all text-[10.5px] leading-relaxed text-muted-foreground/80">{REPO_URL}</p>
        </div>

        <p className="mt-4 text-[11px] text-muted-foreground">MIT 许可 · © Tao</p>
      </DialogContent>
    </Dialog>
  )
}
