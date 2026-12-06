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
      <DialogContent data-close-confirm-dialog>
        <div className="mb-3 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </span>
          <DialogTitle className="text-[15px] font-semibold">文档尚未保存</DialogTitle>
        </div>
        <DialogDescription className="text-[12px] leading-relaxed text-muted-foreground">
          「<span className="font-medium text-foreground">{name}</span>」有未保存的更改，
          关闭后这些更改将丢失。要先保存吗？
        </DialogDescription>

        <div className="mt-6 flex flex-col gap-2">
          <Button
            size="sm"
            onClick={() => onChoose('save')}
            data-close-save
            className="w-full justify-start gap-2"
          >
            <Save className="h-4 w-4" />
            保存并关闭
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onChoose('save-as')}
            data-close-save-as
            className="w-full justify-start gap-2"
          >
            <SaveAll className="h-4 w-4" />
            另存为后关闭
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onChoose('discard')}
            data-close-discard
            className="w-full justify-start gap-2 text-destructive hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" />
            不保存并关闭
          </Button>
        </div>

        <div className="mt-2 flex justify-center">
          <Button variant="link" size="sm" onClick={() => onChoose('cancel')} data-close-cancel>
            取消
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
