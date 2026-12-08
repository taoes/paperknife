import { AlertTriangle, Save, SaveAll, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

export type CloseChoice = 'save' | 'save-as' | 'discard' | 'cancel'

export function CloseConfirmDialog({
  open,
  name,
  onChoose
}: {
  open: boolean
  name: string
  onChoose: (choice: CloseChoice) => void
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onChoose('cancel')}>
      <DialogContent data-close-confirm-dialog className="w-[min(92vw,440px)] p-0">
        <div className="px-6 pb-5 pt-6">
          <div className="flex items-start gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/12 ring-1 ring-inset ring-amber-500/20">
              <AlertTriangle className="h-[19px] w-[19px] text-amber-600" strokeWidth={2} />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <DialogTitle className="text-[15px] font-semibold tracking-tight">文档尚未保存</DialogTitle>
              <DialogDescription className="mt-1.5 text-[12.5px] leading-[1.6] text-muted-foreground">
                关闭后，对以下文档的更改将会丢失。
              </DialogDescription>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2 rounded-lg border border-black/[0.06] bg-black/[0.025] px-3 py-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-primary/10 text-[10px] font-bold text-primary">
              PDF
            </span>
            <span className="truncate text-[12.5px] font-medium text-foreground" title={name}>
              {name}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-black/[0.06] bg-black/[0.015] px-5 py-3.5">
          <Button variant="ghost" size="sm" onClick={() => onChoose('cancel')} data-close-cancel>
            取消
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onChoose('discard')}
            data-close-discard
            className="border-destructive/25 text-destructive hover:bg-destructive/8 hover:text-destructive"
          >
            <Trash2 className="h-3.5 w-3.5" />
            不保存
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onChoose('save-as')}
            data-close-save-as
          >
            <SaveAll className="h-3.5 w-3.5" />
            另存为
          </Button>
          <Button size="sm" onClick={() => onChoose('save')} data-close-save>
            <Save className="h-3.5 w-3.5" />
            保存并关闭
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
