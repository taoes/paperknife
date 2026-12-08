import { CheckCircle2, ExternalLink, FolderOpen, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useSaveDialogStore } from '@/store/useSaveDialogStore'

/** 从完整路径取文件名 */
function baseName(path: string): string {
  const parts = path.split(/[\\/]/)
  return parts[parts.length - 1] || path
}

export function SaveResultDialog() {
  const { result, hide } = useSaveDialogStore()
  const open = !!result

  const handleOpenFolder = async () => {
    if (!result) return
    const target = result.paths[0]
    if (!target) return
    try {
      if (result.kind === 'folder') {
        // 目录本身：直接打开进入；showItemInFolder 只会选中它，体验不符
        await window.paperknife.openPath(target)
      } else {
        // 单个文件：在 Finder / 资源管理器里定位
        await window.paperknife.showItemInFolder(target)
      }
    } catch {
      toast.error('打开文件夹失败')
    }
  }

  const handleOpenFile = async () => {
    if (!result || result.kind !== 'file') return
    const target = result.paths[0]
    if (!target) return
    const ok = await window.paperknife.openPath(target)
    if (!ok) toast.error('打开文件失败，可能文件已被移动或删除')
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) hide()
      }}
    >
      <DialogContent data-save-result-dialog className="w-[min(92vw,460px)] p-0">
        <div className="px-6 pb-5 pt-6">
          <div className="flex items-start gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/12 ring-1 ring-inset ring-emerald-500/20">
              <CheckCircle2 className="h-[19px] w-[19px] text-emerald-600" strokeWidth={2} />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <DialogTitle className="text-[15px] font-semibold tracking-tight">
                {result?.title ?? '已完成'}
              </DialogTitle>
              <DialogDescription className="mt-1.5 text-[12.5px] leading-[1.6] text-muted-foreground">
                {result?.kind === 'folder'
                  ? '文件已保存到以下文件夹。'
                  : result && result.paths.length > 1
                    ? `共 ${result.paths.length} 个文件已保存。`
                    : '文件已保存，可直接在系统中打开。'}
              </DialogDescription>
            </div>
          </div>

          {result && (
            <div className="mt-4 space-y-1.5">
              {result.paths.slice(0, 3).map((path) => (
                <div
                  key={path}
                  className="flex items-center gap-2 rounded-lg border border-black/[0.06] bg-black/[0.025] px-3 py-2"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-primary/10 text-[10px] font-bold text-primary">
                    {result.kind === 'folder' ? '.dir' : 'PDF'}
                  </span>
                  <span className="truncate text-[12.5px] font-medium text-foreground" title={path}>
                    {baseName(path)}
                  </span>
                </div>
              ))}
              {result.paths.length > 3 && (
                <div className="px-3 text-[11px] text-muted-foreground">
                  还有 {result.paths.length - 3} 个文件…
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-black/[0.06] bg-black/[0.015] px-5 py-3.5">
          <Button variant="ghost" size="sm" onClick={hide} data-save-result-done>
            <X className="h-3.5 w-3.5" />
            完成
          </Button>
          <Button variant="outline" size="sm" onClick={handleOpenFolder} data-save-result-folder>
            <FolderOpen className="h-3.5 w-3.5" />
            {result?.kind === 'folder' ? '打开文件夹' : '打开所在文件夹'}
          </Button>
          {result?.kind === 'file' && (
            <Button size="sm" onClick={handleOpenFile} data-save-result-open>
              <ExternalLink className="h-3.5 w-3.5" />
              打开文件
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
